import fs from 'fs';
import path from 'path';
import { AsyncLocalStorage } from 'async_hooks';
import { FINANCIAL_SCHEMA_SQL } from './financialSchema';

class AsyncMutex {
  private tail: Promise<void> = Promise.resolve();

  async runExclusive<T>(work: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const turn = new Promise<void>(resolve => { release = resolve; });
    const previous = this.tail;
    this.tail = previous.then(() => turn);
    await previous;
    try {
      return await work();
    } finally {
      release();
    }
  }
}

export interface IDatabase {
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
  get<T = any>(sql: string, params?: any[]): Promise<T | undefined>;
  run(sql: string, params?: any[]): Promise<{ changes: number; lastInsertRowid?: number | bigint }>;
  exec(sql: string): Promise<void>;
  transaction<T>(work: (database: IDatabase) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

class SqlJsDatabaseWrapper implements IDatabase {
  private db: any;
  private filePath: string;
  private saveDebounceTimer: NodeJS.Timeout | null = null;
  private readonly mutex = new AsyncMutex();
  private readonly inTransaction = new AsyncLocalStorage<boolean>();

  constructor(db: any, filePath: string) {
    this.db = db;
    this.filePath = filePath;
  }

  private scheduleSave() {
    if (this.filePath === ':memory:') return;
    if (this.saveDebounceTimer) {
      clearTimeout(this.saveDebounceTimer);
    }
    this.saveDebounceTimer = setTimeout(() => {
      try {
        const data = this.db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(this.filePath, buffer);
      } catch (err) {
        console.error('[DB Save Error]:', err);
      }
    }, 100);
  }

  public flushSync() {
    if (this.filePath === ':memory:') return;
    try {
      const data = this.db.export();
      const buffer = Buffer.from(data);
      fs.writeFileSync(this.filePath, buffer);
    } catch (err) {
      console.error('[DB Flush Error]:', err);
    }
  }

  async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    return this.withLock(() => {
      const stmt = this.db.prepare(sql);
      const rows: T[] = [];
      if (params.length > 0) stmt.bind(params);
      while (stmt.step()) rows.push(stmt.getAsObject() as T);
      stmt.free();
      return rows;
    });
  }

  async get<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
    const rows = await this.query<T>(sql, params);
    return rows.length > 0 ? rows[0] : undefined;
  }

  async run(sql: string, params: any[] = []): Promise<{ changes: number; lastInsertRowid?: number | bigint }> {
    return this.withLock(() => {
      const stmt = this.db.prepare(sql);
      if (params.length > 0) stmt.bind(params);
      stmt.step();
      stmt.free();
      this.scheduleSave();
      return { changes: this.db.getRowsModified() };
    });
  }

  async exec(sql: string): Promise<void> {
    await this.withLock(() => {
      this.db.exec(sql);
      this.scheduleSave();
    });
  }

  async transaction<T>(work: (database: IDatabase) => Promise<T>): Promise<T> {
    return this.mutex.runExclusive(() => this.inTransaction.run(true, async () => {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        const result = await work(this);
        this.db.exec('COMMIT');
        this.scheduleSave();
        return result;
      } catch (error) {
        this.db.exec('ROLLBACK');
        throw error;
      }
    }));
  }

  private withLock<T>(work: () => T | Promise<T>): Promise<T> {
    if (this.inTransaction.getStore()) return Promise.resolve(work());
    return this.mutex.runExclusive(() => Promise.resolve(work()));
  }

  async close(): Promise<void> {
    this.flushSync();
    this.db.close();
  }
}

class PgDatabaseWrapper implements IDatabase {
  private pool: any;

  constructor(pool: any) {
    this.pool = pool;
  }

  private transformSql(sql: string): string {
    let index = 1;
    let transformed = sql.replace(/\?/g, () => `$${index++}`);
    if (/INSERT\s+OR\s+IGNORE\s+INTO/i.test(transformed)) {
      transformed = transformed.replace(/INSERT\s+OR\s+IGNORE\s+INTO/gi, 'INSERT INTO');
      if (!/ON\s+CONFLICT/i.test(transformed)) {
        transformed += ' ON CONFLICT DO NOTHING';
      }
    }
    return transformed;
  }

  async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
    const transformedSql = this.transformSql(sql);
    const res = await this.pool.query(transformedSql, params);
    return res.rows as T[];
  }

  async get<T = any>(sql: string, params: any[] = []): Promise<T | undefined> {
    const rows = await this.query<T>(sql, params);
    return rows.length > 0 ? rows[0] : undefined;
  }

  async run(sql: string, params: any[] = []): Promise<{ changes: number; lastInsertRowid?: number | bigint }> {
    const transformedSql = this.transformSql(sql);
    const res = await this.pool.query(transformedSql, params);
    return { changes: res.rowCount || 0 };
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async transaction<T>(work: (database: IDatabase) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    const transform = (sql: string) => this.transformSql(sql);
    const session: IDatabase = {
      query: async <R = any>(sql: string, params: any[] = []) => (await client.query(transform(sql), params)).rows as R[],
      get: async <R = any>(sql: string, params: any[] = []) => {
        const result = await client.query(transform(sql), params);
        return result.rows[0] as R | undefined;
      },
      run: async (sql: string, params: any[] = []) => {
        const result = await client.query(transform(sql), params);
        return { changes: result.rowCount || 0 };
      },
      exec: async (sql: string) => { await client.query(sql); },
      transaction: async () => { throw new Error('Nested database transactions are not supported.'); },
      close: async () => { throw new Error('Cannot close a transaction-scoped database session.'); }
    };

    try {
      await client.query('BEGIN');
      const result = await work(session);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { /* preserve original failure */ }
      throw error;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

import { SQL_WASM_BASE64 } from './wasm';

let dbInstance: IDatabase | null = null;
let dbInstancePromise: Promise<IDatabase> | null = null;

export async function getDatabaseAsync(): Promise<IDatabase> {
  if (dbInstance) return dbInstance;
  if (dbInstancePromise) return dbInstancePromise;

  dbInstancePromise = (async () => {
    const isProd = process.env.NODE_ENV === 'production';
    const isTest = process.env.NODE_ENV === 'test';

    // In production (or when DATABASE_URL / SUPABASE_DB_URL is configured in non-test), connect to PostgreSQL / Supabase Postgres
    const rawDatabaseUrl = (process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || '').trim();
    if (rawDatabaseUrl && !isTest) {
      try {
        const { Pool, types } = require('pg');
        if (types && typeof types.setTypeParser === 'function') {
          types.setTypeParser(1700, (val: string) => parseFloat(val));
        }
        // Strip sslmode from connectionString when explicit SSL config is supplied so pg v8.13+
        // does not override rejectUnauthorized: false on Supabase Transaction Pooler (port 6543) certs.
        const useSsl = process.env.DATABASE_SSL !== 'false';
        let sanitizedConnectionString = rawDatabaseUrl;
        if (useSsl) {
          try {
            const parsedUrl = new URL(rawDatabaseUrl);
            parsedUrl.searchParams.delete('sslmode');
            sanitizedConnectionString = parsedUrl.toString();
          } catch {
            // Keep original string if URL parsing fails
          }
        }
        const pool = new Pool({
          connectionString: sanitizedConnectionString,
          ssl: useSsl ? { rejectUnauthorized: false } : false,
          max: Number(process.env.DB_POOL_MAX || 10),
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 15000
        });
        pool.on('error', (poolErr: any) => {
          console.warn('[DB] Idle PostgreSQL pool client error (will reconnect automatically):', poolErr?.message || poolErr);
        });
        // Test connection
        await pool.query('SELECT 1');
        dbInstance = new PgDatabaseWrapper(pool);
        console.log('[DB] Connected to persistent PostgreSQL database.');
        return dbInstance;
      } catch (err: any) {
        if (isProd || process.env.VERCEL === '1') {
          console.error('[DB FATAL] Production PostgreSQL connection failed:', err);
          throw new Error(`[DB FATAL] Failed to connect to persistent PostgreSQL database: ${err.message}`);
        }
        console.warn('[DB] PostgreSQL connection failed, falling back to local SQLite engine:', err);
      }
    } else if (isProd || process.env.VERCEL === '1') {
      throw new Error('[DB FATAL] Production environment requires a valid persistent PostgreSQL/Supabase DATABASE_URL. Ephemeral in-memory fallback is disabled to preserve financial data integrity.');
    }

    // Local / Development / Test Engine: Persistent Local SQLite file (or in-memory for Jest tests)
    try {
      const initSqlJsModule = require('sql.js');
      const initSqlJs = typeof initSqlJsModule === 'function' ? initSqlJsModule : initSqlJsModule.default;
      const wasmBinary = Buffer.from(SQL_WASM_BASE64, 'base64');
      const SQL = await initSqlJs({ wasmBinary });
      
      let dbInstanceLocal: SqlJsDatabaseWrapper;
      if (isTest) {
        const db = new SQL.Database();
        dbInstanceLocal = new SqlJsDatabaseWrapper(db, ':memory:');
        console.log('[DB] Test in-memory SQLite engine initialized.');
      } else {
        const dataDir = process.env.DATA_DIR || path.join(__dirname, '../../../data');
        if (!fs.existsSync(dataDir)) {
          fs.mkdirSync(dataDir, { recursive: true });
        }
        const dbPath = process.env.DB_PATH || path.join(dataDir, 'alphacoach.sqlite');
        let db: any;
        if (fs.existsSync(dbPath)) {
          const fileBuffer = fs.readFileSync(dbPath);
          db = new SQL.Database(fileBuffer);
        } else {
          db = new SQL.Database();
        }
        dbInstanceLocal = new SqlJsDatabaseWrapper(db, dbPath);
        console.log('[DB] Local SQLite engine initialized for non-production environment.');
      }

      dbInstance = dbInstanceLocal;
      return dbInstance;
    } catch (sqliteErr) {
      console.error('[DB FATAL] SQLite engine unavailable:', sqliteErr);
      throw sqliteErr;
    }
  })();

  return dbInstancePromise;
}

export function getDatabase(): IDatabase {
  if (!dbInstance) {
    throw new Error('Database is unavailable. Please ensure database initialization has completed.');
  }
  return dbInstance;
}

export interface DatabaseDiagnostics {
  databaseProvider: 'postgresql' | 'sqlite';
  databasePersistent: boolean;
  databaseConnection: 'healthy' | 'unreachable' | 'unconfigured' | 'degraded';
  databaseLatencyMs: number;
  realQueryVerified: boolean;
  supabaseConfigured: boolean;
  supabaseServiceRoleConfigured: boolean;
  environment: 'production' | 'development' | 'test';
  productionStorageEnforced: boolean;
  error?: string;
}

export async function getDatabaseDiagnostics(): Promise<DatabaseDiagnostics> {
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
  const isTest = process.env.NODE_ENV === 'test';
  const env: 'production' | 'development' | 'test' = isTest ? 'test' : (isProd ? 'production' : 'development');

  const { getSupabaseDiagnostics } = require('../lib/supabase');
  const supaDiag = getSupabaseDiagnostics();

  const start = Date.now();
  const hasPgUrl = Boolean((process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || '').trim());
  let dbStatus: 'healthy' | 'unreachable' | 'unconfigured' | 'degraded' = 'unconfigured';
  let provider: 'postgresql' | 'sqlite' = (hasPgUrl || isProd) ? 'postgresql' : 'sqlite';
  let isPersistent = false;
  let realQuerySuccess = false;
  let errMsg: string | undefined = undefined;

  try {
    const db = await getDatabaseAsync();
    if (db) {
      // Execute a real SQL query to verify the engine and connection
      const res = await db.query('SELECT 1 as test_val');
      const latencyMs = Date.now() - start;
      if (res && res.length > 0) {
        realQuerySuccess = true;
        dbStatus = 'healthy';
        provider = hasPgUrl ? 'postgresql' : 'sqlite';
        isPersistent = Boolean(hasPgUrl || (!isTest && !isProd));
        return {
          databaseProvider: provider,
          databasePersistent: isPersistent,
          databaseConnection: dbStatus,
          databaseLatencyMs: latencyMs,
          realQueryVerified: realQuerySuccess,
          supabaseConfigured: supaDiag.supabaseConfigured,
          supabaseServiceRoleConfigured: supaDiag.supabaseServiceRoleConfigured,
          environment: env,
          productionStorageEnforced: true
        };
      }
    }
    dbStatus = 'unreachable';
  } catch (err: any) {
    dbStatus = 'unreachable';
    errMsg = err.message || 'Database connection error';
  }

  return {
    databaseProvider: provider,
    databasePersistent: isPersistent,
    databaseConnection: dbStatus,
    databaseLatencyMs: Date.now() - start,
    realQueryVerified: realQuerySuccess,
    supabaseConfigured: supaDiag.supabaseConfigured,
    supabaseServiceRoleConfigured: supaDiag.supabaseServiceRoleConfigured,
    environment: env,
    productionStorageEnforced: true,
    error: errMsg
  };
}

import { SCHEMA_SQL } from './schema';

export async function initDatabase(): Promise<IDatabase | null> {
  try {
    const db = await getDatabaseAsync();
    if (!db) return null;
    await db.exec(SCHEMA_SQL);
    await db.exec(FINANCIAL_SCHEMA_SQL);
    if (!(process.env.DATABASE_URL || process.env.SUPABASE_DB_URL) || process.env.NODE_ENV === 'test') {
      await db.exec(`CREATE TRIGGER IF NOT EXISTS financial_ledger_no_update
        BEFORE UPDATE ON financial_ledger_entries BEGIN SELECT RAISE(ABORT, 'Financial ledger entries are immutable'); END;
        CREATE TRIGGER IF NOT EXISTS financial_ledger_no_delete
        BEFORE DELETE ON financial_ledger_entries BEGIN SELECT RAISE(ABORT, 'Financial ledger entries are immutable'); END;`);
    }
    const safeMigrations = [
      'ALTER TABLE raw_orders ADD COLUMN external_id TEXT',
      'ALTER TABLE reconstructed_positions ADD COLUMN current_price REAL',
      'ALTER TABLE reconstructed_positions ADD COLUMN floating_profit REAL DEFAULT 0.0',
      'ALTER TABLE reconstructed_positions ADD COLUMN magic INTEGER DEFAULT 0',
      'ALTER TABLE reconstructed_positions ADD COLUMN comment TEXT',
      'ALTER TABLE reconstructed_positions ADD COLUMN external_id TEXT',
      'ALTER TABLE reconstructed_positions ADD COLUMN fee_total REAL DEFAULT 0.0',
      'ALTER TABLE reconstructed_positions ADD COLUMN is_hedged INTEGER DEFAULT 0',
      'CREATE TABLE IF NOT EXISTS user_settings (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, settings_json TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
      'CREATE INDEX IF NOT EXISTS idx_user_settings_user_id ON user_settings(user_id)',
      'ALTER TABLE notifications ADD COLUMN category TEXT DEFAULT \'SYSTEM\'',
      'ALTER TABLE notifications ADD COLUMN priority TEXT DEFAULT \'NORMAL\'',
      'ALTER TABLE notifications ADD COLUMN sound_type TEXT DEFAULT \'SYSTEM\'',
      'ALTER TABLE notifications ADD COLUMN delivery_status TEXT DEFAULT \'DELIVERED\'',
      'ALTER TABLE notifications ADD COLUMN target_url TEXT',
      'ALTER TABLE notifications ADD COLUMN dedup_key TEXT',
      'ALTER TABLE notifications ADD COLUMN data_json TEXT',
      'CREATE TABLE IF NOT EXISTS push_subscriptions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, device_name TEXT, browser TEXT, os TEXT, platform TEXT, user_agent TEXT, is_active INTEGER NOT NULL DEFAULT 1, last_used_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
      'CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_push_subscriptions_endpoint ON push_subscriptions(endpoint)',
      'CREATE TABLE IF NOT EXISTS user_notification_preferences (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, push_enabled INTEGER NOT NULL DEFAULT 1, sound_enabled INTEGER NOT NULL DEFAULT 1, trading_signals INTEGER NOT NULL DEFAULT 1, trade_executed INTEGER NOT NULL DEFAULT 1, take_profit_hit INTEGER NOT NULL DEFAULT 1, stop_loss_hit INTEGER NOT NULL DEFAULT 1, position_closed INTEGER NOT NULL DEFAULT 1, risk_warnings INTEGER NOT NULL DEFAULT 1, market_high_impact INTEGER NOT NULL DEFAULT 1, market_usd_releases INTEGER NOT NULL DEFAULT 1, market_gold_alerts INTEGER NOT NULL DEFAULT 1, system_connection_loss INTEGER NOT NULL DEFAULT 1, system_connection_restored INTEGER NOT NULL DEFAULT 1, system_bot_disconnect INTEGER NOT NULL DEFAULT 1, system_maintenance INTEGER NOT NULL DEFAULT 1, quiet_hours_enabled INTEGER NOT NULL DEFAULT 0, quiet_hours_start TEXT DEFAULT \'22:00\', quiet_hours_end TEXT DEFAULT \'07:00\', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
      'CREATE TABLE IF NOT EXISTS system_config (key TEXT PRIMARY KEY, value TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
      'CREATE TABLE IF NOT EXISTS crypto_payment_invoices (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, plan_code TEXT NOT NULL, interval TEXT NOT NULL DEFAULT \'month\', price_usd REAL NOT NULL, amount_usdt REAL NOT NULL, receiving_address TEXT NOT NULL, network TEXT NOT NULL DEFAULT \'TRC20\', token_contract TEXT NOT NULL DEFAULT \'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t\', tx_hash TEXT UNIQUE, status TEXT NOT NULL DEFAULT \'CREATED\', amount_received_usdt REAL DEFAULT 0.0, blockchain_block INTEGER, blockchain_timestamp TEXT, confirmed_at TEXT, expires_at TEXT NOT NULL, subscription_activated INTEGER NOT NULL DEFAULT 0, subscription_id TEXT, admin_notes TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
      'CREATE INDEX IF NOT EXISTS idx_crypto_invoices_user ON crypto_payment_invoices(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_crypto_invoices_status ON crypto_payment_invoices(status)',
      'CREATE INDEX IF NOT EXISTS idx_crypto_invoices_tx ON crypto_payment_invoices(tx_hash)',
      'CREATE TABLE IF NOT EXISTS crypto_payment_config (key TEXT PRIMARY KEY, value TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)'
    ];
    for (const sql of safeMigrations) {
      try {
        await db.exec(sql);
      } catch {
        // ignore if already exists
      }
    }
    // Create zero-balance wallets for existing users without modifying any
    // legacy account, transaction, subscription, or trade records.
    const walletUsers = await db.query<{ id: string }>('SELECT id FROM users');
    const { v4: uuidv4 } = require('uuid');
    for (const walletUser of walletUsers) {
      for (const currency of ['USD', 'KES']) {
        await db.run(
          `INSERT OR IGNORE INTO wallets (id, user_id, currency, balance_minor, reserved_minor, status)
           VALUES (?, ?, ?, 0, 0, 'ACTIVE')`,
          [uuidv4(), walletUser.id, currency]
        );
      }
    }
    await seedInitialData(db);
    return db;
  } catch (err) {
    console.warn('[DB Init Error]:', err);
    return null;
  }
}

async function seedInitialData(db: IDatabase) {
  const achievementCount = await db.get<{ count: number }>('SELECT COUNT(*) as count FROM achievements');
  if (!achievementCount || Number(achievementCount.count) === 0) {
    const initialAchievements = [
      { id: 'ach-1', code: 'FIRST_SYNC', title: 'Connected & Synced', description: 'Successfully synchronized your first MT5 trading account.', category: 'CONSISTENCY', xp: 50, icon: 'Zap' },
      { id: 'ach-2', code: 'JOURNAL_STREAK_7', title: '7-Day Discipline', description: 'Maintained a 7-day continuous trade journaling streak.', category: 'DISCIPLINE', xp: 150, icon: 'Flame' },
      { id: 'ach-3', code: 'REVIEW_25_LOSSES', title: 'Loss Master', description: 'Reviewed 25 losing trades to extract key lessons without revenge trading.', category: 'ANALYSIS', xp: 200, icon: 'ShieldCheck' },
      { id: 'ach-4', code: 'RULE_COMPLIANT_50', title: 'Risk Guardian', description: 'Completed 50 trades strictly within configured risk limits.', category: 'RISK_MANAGEMENT', xp: 250, icon: 'Award' },
      { id: 'ach-5', code: 'TRADES_100', title: 'Century Club', description: 'Analyzed over 100 reconstructed positions on Arcade Fx.', category: 'CONSISTENCY', xp: 300, icon: 'Trophy' }
    ];

    for (const ach of initialAchievements) {
      await db.run(
        `INSERT OR IGNORE INTO achievements (id, code, title, description, category, xp_reward, icon)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [ach.id, ach.code, ach.title, ach.description, ach.category, ach.xp, ach.icon]
      );
    }
  }

  const mistakeCount = await db.get<{ count: number }>('SELECT COUNT(*) as count FROM mistake_tags');
  if (!mistakeCount || Number(mistakeCount.count) === 0) {
    const initialMistakes = [
      { id: 'mst-1', name: 'FOMO Entry', category: 'PSYCHOLOGY', severity: 'HIGH', description: 'Entered out of fear of missing a sudden impulse candle without valid setup.' },
      { id: 'mst-2', name: 'Revenge Trading', category: 'PSYCHOLOGY', severity: 'HIGH', description: 'Took immediate subsequent trade to recover a prior loss.' },
      { id: 'mst-3', name: 'Moved Stop Loss', category: 'RISK', severity: 'HIGH', description: 'Widened or removed initial stop loss when trade moved against bias.' },
      { id: 'mst-4', name: 'Oversized Position', category: 'RISK', severity: 'HIGH', description: 'Violated maximum account risk limit for this execution.' },
      { id: 'mst-5', name: 'Early Exit / Cut Winner', category: 'EXECUTION', severity: 'MEDIUM', description: 'Closed profitable position prematurely due to fear before target.' },
      { id: 'mst-6', name: 'Impatience / Early Entry', category: 'EXECUTION', severity: 'MEDIUM', description: 'Jumped in before full confluence confirmation formed.' },
      { id: 'mst-7', name: 'High-Impact News Gambling', category: 'STRATEGY', severity: 'HIGH', description: 'Held or entered directly through high-volatility red-folder news release.' },
      { id: 'mst-8', name: 'Correct Setup - Valid Loss', category: 'STRATEGY', severity: 'LOW', description: 'Followed system rules completely; market delivered standard statistical loss.' }
    ];

    for (const mst of initialMistakes) {
      await db.run(
        `INSERT OR IGNORE INTO mistake_tags (id, user_id, name, category, severity, description)
         VALUES (?, 'SYSTEM', ?, ?, ?, ?)`,
        [mst.id, mst.name, mst.category, mst.severity, mst.description]
      );
    }
  }
}
