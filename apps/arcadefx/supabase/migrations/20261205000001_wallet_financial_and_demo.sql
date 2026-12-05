-- Additive ArcadeFX internal wallet, manual finance, and demo account schema.
-- All wallet values use integer minor currency units; this migration does not
-- create non-zero balances or alter existing trading account records.

CREATE TABLE IF NOT EXISTS public.wallets (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  balance_minor BIGINT NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
  reserved_minor BIGINT NOT NULL DEFAULT 0 CHECK (reserved_minor >= 0 AND reserved_minor <= balance_minor),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'FROZEN', 'CLOSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, currency)
);
CREATE INDEX IF NOT EXISTS idx_wallets_user ON public.wallets(user_id, currency);

CREATE TABLE IF NOT EXISTS public.wallet_payment_methods (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  instructions TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  kind TEXT NOT NULL DEFAULT 'DEPOSIT' CHECK (kind IN ('DEPOSIT', 'WITHDRAWAL', 'BOTH')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  min_amount_minor BIGINT NOT NULL DEFAULT 0,
  max_amount_minor BIGINT,
  created_by TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.financial_transactions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  reference TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('DEPOSIT', 'WITHDRAWAL', 'TRANSFER')),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING', 'PAID', 'REJECTED', 'CANCELLED', 'FAILED', 'COMPLETED')),
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  source_wallet_id TEXT REFERENCES public.wallets(id) ON DELETE RESTRICT,
  destination_wallet_id TEXT REFERENCES public.wallets(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_user ON public.financial_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_financial_transactions_status ON public.financial_transactions(status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.wallet_deposits (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  transaction_id TEXT NOT NULL UNIQUE REFERENCES public.financial_transactions(id) ON DELETE RESTRICT,
  payment_method_id TEXT NOT NULL REFERENCES public.wallet_payment_methods(id) ON DELETE RESTRICT,
  sender_name TEXT NOT NULL,
  payment_reference TEXT NOT NULL,
  payment_date DATE NOT NULL,
  admin_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  admin_note TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(payment_method_id, payment_reference)
);
CREATE INDEX IF NOT EXISTS idx_wallet_deposits_review ON public.wallet_deposits(created_at DESC);

CREATE TABLE IF NOT EXISTS public.wallet_withdrawals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  transaction_id TEXT NOT NULL UNIQUE REFERENCES public.financial_transactions(id) ON DELETE RESTRICT,
  payment_method_id TEXT NOT NULL REFERENCES public.wallet_payment_methods(id) ON DELETE RESTRICT,
  payout_details TEXT NOT NULL,
  payout_reference TEXT UNIQUE,
  admin_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  admin_note TEXT,
  reviewed_at TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_wallet_withdrawals_review ON public.wallet_withdrawals(created_at DESC);

CREATE TABLE IF NOT EXISTS public.financial_ledger_entries (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  reference TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  wallet_id TEXT REFERENCES public.wallets(id) ON DELETE RESTRICT,
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  side TEXT NOT NULL CHECK (side IN ('DEBIT', 'CREDIT')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  account_code TEXT NOT NULL,
  memo TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_financial_ledger_reference ON public.financial_ledger_entries(reference);
CREATE INDEX IF NOT EXISTS idx_financial_ledger_user ON public.financial_ledger_entries(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.financial_audit_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  admin_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  affected_user_id TEXT REFERENCES public.users(id) ON DELETE SET NULL,
  transaction_id TEXT REFERENCES public.financial_transactions(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  previous_state TEXT,
  new_state TEXT,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_financial_audit_created ON public.financial_audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS public.demo_accounts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  account_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL DEFAULT 'STANDARD' CHECK (account_type IN ('STANDARD', 'SCALPING', 'SWING', 'STRATEGY_TESTING')),
  currency TEXT NOT NULL CHECK (currency IN ('KES', 'USD')),
  starting_balance_minor BIGINT NOT NULL CHECK (starting_balance_minor > 0),
  balance_minor BIGINT NOT NULL CHECK (balance_minor >= 0),
  equity_minor BIGINT NOT NULL CHECK (equity_minor >= 0),
  leverage INTEGER NOT NULL CHECK (leverage BETWEEN 1 AND 1000),
  description TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CLOSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_activity_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_demo_accounts_user ON public.demo_accounts(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.demo_positions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  account_id TEXT NOT NULL REFERENCES public.demo_accounts(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('BUY', 'SELL')),
  volume_lots NUMERIC NOT NULL CHECK (volume_lots > 0),
  entry_price NUMERIC NOT NULL CHECK (entry_price > 0),
  stop_loss NUMERIC,
  take_profit NUMERIC,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  closed_at TIMESTAMPTZ,
  exit_price NUMERIC,
  realized_pnl_minor BIGINT,
  costs_minor BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_demo_positions_account ON public.demo_positions(account_id, status, opened_at DESC);

CREATE TABLE IF NOT EXISTS public.historical_data_imports (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  source_label TEXT NOT NULL,
  row_count INTEGER NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('IMPORTED', 'FAILED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_historical_import_user ON public.historical_data_imports(user_id, created_at DESC);

-- Wallet creation is additive and uses no opening balance.
INSERT INTO public.wallets (user_id, currency, balance_minor, reserved_minor, status)
SELECT u.id, c.currency, 0, 0, 'ACTIVE'
FROM public.users u
CROSS JOIN (VALUES ('USD'), ('KES')) AS c(currency)
ON CONFLICT (user_id, currency) DO NOTHING;

ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historical_data_imports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS wallets_select_own ON public.wallets;
CREATE POLICY wallets_select_own ON public.wallets FOR SELECT USING (auth.uid()::text = user_id);
DROP POLICY IF EXISTS financial_transactions_select_own ON public.financial_transactions;
CREATE POLICY financial_transactions_select_own ON public.financial_transactions FOR SELECT USING (auth.uid()::text = user_id);
DROP POLICY IF EXISTS wallet_deposits_select_own ON public.wallet_deposits;
CREATE POLICY wallet_deposits_select_own ON public.wallet_deposits FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.financial_transactions t WHERE t.id = transaction_id AND t.user_id = auth.uid()::text)
);
DROP POLICY IF EXISTS wallet_withdrawals_select_own ON public.wallet_withdrawals;
CREATE POLICY wallet_withdrawals_select_own ON public.wallet_withdrawals FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.financial_transactions t WHERE t.id = transaction_id AND t.user_id = auth.uid()::text)
);
DROP POLICY IF EXISTS financial_ledger_select_own ON public.financial_ledger_entries;
CREATE POLICY financial_ledger_select_own ON public.financial_ledger_entries FOR SELECT USING (auth.uid()::text = user_id);
DROP POLICY IF EXISTS wallet_payment_methods_select_active ON public.wallet_payment_methods;
CREATE POLICY wallet_payment_methods_select_active ON public.wallet_payment_methods FOR SELECT USING (is_active = TRUE);
DROP POLICY IF EXISTS demo_accounts_select_own ON public.demo_accounts;
CREATE POLICY demo_accounts_select_own ON public.demo_accounts FOR SELECT USING (auth.uid()::text = user_id);
-- Account mutations are routed through the authenticated API so clients cannot
-- change virtual balances, equity, leverage, or account state directly.
DROP POLICY IF EXISTS demo_accounts_insert_own ON public.demo_accounts;
DROP POLICY IF EXISTS demo_accounts_update_own ON public.demo_accounts;
DROP POLICY IF EXISTS demo_positions_select_own ON public.demo_positions;
CREATE POLICY demo_positions_select_own ON public.demo_positions FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.demo_accounts a WHERE a.id = account_id AND a.user_id = auth.uid()::text)
);
DROP POLICY IF EXISTS historical_data_imports_select_own ON public.historical_data_imports;
CREATE POLICY historical_data_imports_select_own ON public.historical_data_imports FOR SELECT USING (auth.uid()::text = user_id);

-- Financial ledger rows are append-only even for privileged database clients.
CREATE OR REPLACE FUNCTION public.reject_financial_ledger_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Financial ledger entries are immutable';
END;
$$;
DROP TRIGGER IF EXISTS financial_ledger_no_update ON public.financial_ledger_entries;
CREATE TRIGGER financial_ledger_no_update BEFORE UPDATE OR DELETE ON public.financial_ledger_entries
FOR EACH ROW EXECUTE FUNCTION public.reject_financial_ledger_mutation();
