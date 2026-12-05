/** Additive schema for internal financial records. All money is stored in minor units. */
export const FINANCIAL_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS wallets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  balance_minor BIGINT NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
  reserved_minor BIGINT NOT NULL DEFAULT 0 CHECK (reserved_minor >= 0 AND reserved_minor <= balance_minor),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN', 'CLOSED')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, currency)
);
CREATE INDEX IF NOT EXISTS idx_wallets_user ON wallets(user_id, currency);

CREATE TABLE IF NOT EXISTS wallet_payment_methods (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  instructions TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  kind TEXT NOT NULL DEFAULT 'DEPOSIT' CHECK (kind IN ('DEPOSIT', 'WITHDRAWAL', 'BOTH')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  min_amount_minor BIGINT NOT NULL DEFAULT 0,
  max_amount_minor BIGINT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS financial_transactions (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('DEPOSIT', 'WITHDRAWAL', 'TRANSFER')),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING', 'PAID', 'REJECTED', 'CANCELLED', 'FAILED', 'COMPLETED')),
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  source_wallet_id TEXT REFERENCES wallets(id) ON DELETE RESTRICT,
  destination_wallet_id TEXT REFERENCES wallets(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_user ON financial_transactions(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_status ON financial_transactions(status, created_at);

CREATE TABLE IF NOT EXISTS wallet_deposits (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL UNIQUE REFERENCES financial_transactions(id) ON DELETE RESTRICT,
  payment_method_id TEXT NOT NULL REFERENCES wallet_payment_methods(id) ON DELETE RESTRICT,
  sender_name TEXT NOT NULL,
  payment_reference TEXT NOT NULL,
  payment_date TEXT NOT NULL,
  admin_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  admin_note TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(payment_method_id, payment_reference)
);
CREATE INDEX IF NOT EXISTS idx_wallet_deposits_review ON wallet_deposits(created_at);

CREATE TABLE IF NOT EXISTS wallet_withdrawals (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL UNIQUE REFERENCES financial_transactions(id) ON DELETE RESTRICT,
  payment_method_id TEXT NOT NULL REFERENCES wallet_payment_methods(id) ON DELETE RESTRICT,
  payout_details TEXT NOT NULL,
  payout_reference TEXT UNIQUE,
  admin_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  admin_note TEXT,
  reviewed_at TEXT,
  processed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_wallet_withdrawals_review ON wallet_withdrawals(created_at);

CREATE TABLE IF NOT EXISTS financial_ledger_entries (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  wallet_id TEXT REFERENCES wallets(id) ON DELETE RESTRICT,
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  side TEXT NOT NULL CHECK (side IN ('DEBIT', 'CREDIT')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  account_code TEXT NOT NULL,
  memo TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_financial_ledger_reference ON financial_ledger_entries(reference);
CREATE INDEX IF NOT EXISTS idx_financial_ledger_user ON financial_ledger_entries(user_id, created_at);

CREATE TABLE IF NOT EXISTS financial_audit_logs (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  affected_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  transaction_id TEXT REFERENCES financial_transactions(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  previous_state TEXT,
  new_state TEXT,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_financial_audit_created ON financial_audit_logs(created_at);

CREATE TABLE IF NOT EXISTS demo_accounts (
  id TEXT PRIMARY KEY,
  account_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL DEFAULT 'STANDARD' CHECK (account_type IN ('STANDARD', 'SCALPING', 'SWING', 'STRATEGY_TESTING')),
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  starting_balance_minor BIGINT NOT NULL CHECK (starting_balance_minor > 0),
  balance_minor BIGINT NOT NULL CHECK (balance_minor >= 0),
  equity_minor BIGINT NOT NULL CHECK (equity_minor >= 0),
  leverage INTEGER NOT NULL CHECK (leverage BETWEEN 1 AND 1000),
  description TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CLOSED')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_activity_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_demo_accounts_user ON demo_accounts(user_id, created_at);

CREATE TABLE IF NOT EXISTS demo_positions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES demo_accounts(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('BUY', 'SELL')),
  volume_lots NUMERIC NOT NULL CHECK (volume_lots > 0),
  entry_price NUMERIC NOT NULL CHECK (entry_price > 0),
  stop_loss NUMERIC,
  take_profit NUMERIC,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  opened_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at TEXT,
  exit_price NUMERIC,
  realized_pnl_minor BIGINT,
  costs_minor BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_demo_positions_account ON demo_positions(account_id, status, opened_at);

CREATE TABLE IF NOT EXISTS historical_data_imports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  source_label TEXT NOT NULL,
  row_count INTEGER NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('IMPORTED', 'FAILED')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_historical_import_user ON historical_data_imports(user_id, created_at);
`;
