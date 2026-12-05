import { randomInt } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { getDatabaseAsync } from '../db/db';
import { parseAmountMinor, validateCurrency, WalletError } from './wallet.service';

const accountNumber = () => `AFX-D${Date.now().toString(36).toUpperCase()}${randomInt(1000, 9999)}`;

export class DemoAccountService {
  static async list(userId: string) {
    const db = await getDatabaseAsync();
    return db.query<any>(`SELECT a.*, COUNT(p.id) AS trade_count,
        COALESCE(SUM(CASE WHEN p.status = 'OPEN' THEN 1 ELSE 0 END), 0) AS open_positions
      FROM demo_accounts a LEFT JOIN demo_positions p ON p.account_id = a.id
      WHERE a.user_id = ? GROUP BY a.id ORDER BY a.created_at DESC`, [userId]);
  }

  static async getById(userId: string, accountId: string) {
    const db = await getDatabaseAsync();
    const account = await db.get<any>(`SELECT a.*,
        COUNT(p.id) AS trade_count,
        COALESCE(SUM(CASE WHEN p.status = 'OPEN' THEN 1 ELSE 0 END), 0) AS open_positions
      FROM demo_accounts a LEFT JOIN demo_positions p ON p.account_id = a.id
      WHERE a.id = ? AND a.user_id = ? GROUP BY a.id`, [accountId, userId]);
    if (!account) throw new WalletError('Demo account was not found.', 404, 'DEMO_ACCOUNT_NOT_FOUND');
    return account;
  }

  static async create(userId: string, input: { name: string; currency: string; startingBalance: unknown; leverage: number; accountType: string; description?: string }) {
    const name = input.name.trim().slice(0, 64);
    if (!name) throw new WalletError('Enter a name for the demo account.');
    const currency = validateCurrency(input.currency);
    const amount = parseAmountMinor(input.startingBalance);
    const leverage = Math.floor(Number(input.leverage));
    if (!Number.isInteger(leverage) || leverage < 1 || leverage > 1000) throw new WalletError('Leverage must be between 1:1 and 1000:1.');
    const accountType = String(input.accountType || 'STANDARD').toUpperCase();
    if (!['STANDARD', 'SCALPING', 'SWING', 'STRATEGY_TESTING'].includes(accountType)) throw new WalletError('Select a supported demo account type.');
    const db = await getDatabaseAsync();
    const id = uuidv4();
    const number = accountNumber();
    await db.transaction(async tx => {
      const count = Number((await tx.get<any>("SELECT COUNT(*) AS count FROM demo_accounts WHERE user_id = ? AND status = 'ACTIVE'", [userId]))?.count || 0);
      if (count >= 10) throw new WalletError('You can have up to 10 active demo accounts.', 409, 'DEMO_ACCOUNT_LIMIT');
      await tx.run(`INSERT INTO demo_accounts (id, account_number, user_id, name, account_type, currency, starting_balance_minor, balance_minor, equity_minor, leverage, description)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, number, userId, name, accountType, currency, amount, amount, amount, leverage, (input.description || '').trim().slice(0, 500) || null]);
      await tx.run(`INSERT INTO notifications (id, user_id, title, message, type, category, priority, is_read, link, created_at)
        VALUES (?, ?, 'Demo account created', ?, 'SYSTEM', 'TRADING', 'NORMAL', 0, '/dashboard', CURRENT_TIMESTAMP)`, [uuidv4(), userId, `${name} (${number}) was created with virtual funds.`]);
    });
    return { id, accountNumber: number, name, currency, balance: (amount / 100).toFixed(2), leverage };
  }

  static async rename(userId: string, accountId: string, name: string) {
    const label = name.trim().slice(0, 64);
    if (!label) throw new WalletError('Enter a name for the demo account.');
    const db = await getDatabaseAsync();
    const result = await db.run("UPDATE demo_accounts SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND status = 'ACTIVE'", [label, accountId, userId]);
    if (result.changes !== 1) throw new WalletError('Active demo account was not found.', 404, 'DEMO_ACCOUNT_NOT_FOUND');
  }

  static async reset(userId: string, accountId: string) {
    const db = await getDatabaseAsync();
    return db.transaction(async tx => {
      const account = await tx.get<any>("SELECT * FROM demo_accounts WHERE id = ? AND user_id = ? AND status = 'ACTIVE'", [accountId, userId]);
      if (!account) throw new WalletError('Active demo account was not found.', 404, 'DEMO_ACCOUNT_NOT_FOUND');
      await tx.run("DELETE FROM demo_positions WHERE account_id = ?", [accountId]);
      await tx.run("UPDATE demo_accounts SET balance_minor = starting_balance_minor, equity_minor = starting_balance_minor, updated_at = CURRENT_TIMESTAMP, last_activity_at = CURRENT_TIMESTAMP WHERE id = ?", [accountId]);
      return { balance: (Number(account.starting_balance_minor) / 100).toFixed(2), currency: account.currency };
    });
  }

  static async close(userId: string, accountId: string) {
    const db = await getDatabaseAsync();
    const account = await db.get<any>("SELECT id FROM demo_accounts WHERE id = ? AND user_id = ? AND status = 'ACTIVE'", [accountId, userId]);
    if (!account) throw new WalletError('Active demo account was not found.', 404, 'DEMO_ACCOUNT_NOT_FOUND');
    const open = Number((await db.get<any>("SELECT COUNT(*) AS count FROM demo_positions WHERE account_id = ? AND status = 'OPEN'", [accountId]))?.count || 0);
    if (open) throw new WalletError('Close all open simulated positions before closing this demo account.', 409, 'OPEN_DEMO_POSITIONS');
    await db.run("UPDATE demo_accounts SET status = 'CLOSED', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?", [accountId, userId]);
  }
}
