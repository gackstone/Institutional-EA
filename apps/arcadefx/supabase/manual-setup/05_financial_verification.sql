-- READ-ONLY final verification. Run after setup scripts 02 and 03.

WITH required(name) AS (VALUES
 ('wallets'), ('wallet_payment_methods'), ('financial_transactions'), ('wallet_deposits'),
 ('wallet_withdrawals'), ('financial_ledger_entries'), ('financial_audit_logs'),
 ('demo_accounts'), ('demo_positions'), ('historical_data_imports')
)
SELECT name AS object_name, to_regclass('public.' || name) IS NOT NULL AS exists
FROM required ORDER BY name;

SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('wallets', 'wallet_payment_methods', 'financial_transactions',
    'wallet_deposits', 'wallet_withdrawals', 'financial_ledger_entries',
    'financial_audit_logs', 'demo_accounts', 'demo_positions', 'historical_data_imports')
ORDER BY c.relname;

SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('wallets', 'wallet_payment_methods',
  'financial_transactions', 'wallet_deposits', 'wallet_withdrawals',
  'financial_ledger_entries', 'financial_audit_logs', 'demo_accounts',
  'demo_positions', 'historical_data_imports')
ORDER BY tablename, policyname;

WITH required_policy(tablename, policyname) AS (VALUES
 ('wallets', 'wallets_select_own'),
 ('financial_transactions', 'financial_transactions_select_own'),
 ('wallet_deposits', 'wallet_deposits_select_own'),
 ('wallet_withdrawals', 'wallet_withdrawals_select_own'),
 ('financial_ledger_entries', 'financial_ledger_select_own'),
 ('wallet_payment_methods', 'wallet_payment_methods_select_active'),
 ('demo_accounts', 'demo_accounts_select_own'),
 ('demo_positions', 'demo_positions_select_own'),
 ('historical_data_imports', 'historical_data_imports_select_own')
)
SELECT r.tablename, r.policyname,
       EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public'
         AND p.tablename = r.tablename AND p.policyname = r.policyname) AS exists
FROM required_policy r ORDER BY r.tablename;

SELECT currency, count(*) AS wallets,
       count(*) FILTER (WHERE balance_minor = 0 AND reserved_minor = 0) AS zero_balance_wallets
FROM public.wallets GROUP BY currency ORDER BY currency;

SELECT kind, status, currency, count(*) AS request_count, sum(amount_minor) AS amount_minor
FROM public.financial_transactions GROUP BY kind, status, currency ORDER BY kind, status, currency;

SELECT status, count(*) AS demo_accounts,
       count(*) FILTER (WHERE id IN (SELECT source_wallet_id FROM public.financial_transactions)
                          OR id IN (SELECT destination_wallet_id FROM public.financial_transactions)) AS wallet_linked_demo_accounts
FROM public.demo_accounts GROUP BY status ORDER BY status;

-- Expected key objects should include the append-only ledger trigger and these indexes.
SELECT indexname, tablename FROM pg_indexes
WHERE schemaname = 'public' AND indexname IN (
 'idx_wallets_user', 'idx_financial_transactions_user', 'idx_financial_transactions_status',
 'idx_wallet_deposits_review', 'idx_wallet_withdrawals_review',
 'idx_financial_ledger_reference', 'idx_financial_ledger_user', 'idx_demo_accounts_user'
) ORDER BY indexname;

SELECT EXISTS (
  SELECT 1 FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'financial_ledger_entries'
    AND t.tgname = 'financial_ledger_no_update' AND NOT t.tgisinternal
) AS immutable_ledger_trigger_exists;
