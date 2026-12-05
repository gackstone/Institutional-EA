-- MANUAL SETUP 03 — row-level security and immutable ledger protection
-- Derived from migrations/20261205000001_wallet_financial_and_demo.sql.
-- API writes use the authenticated server. Do not expose service-role credentials to clients.
BEGIN;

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

COMMIT;
