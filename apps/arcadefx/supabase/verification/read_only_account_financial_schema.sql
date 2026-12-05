-- Read-only production schema check for the ArcadeFX account and wallet migration.
-- Run in the Supabase SQL Editor for the intended production project after confirming
-- the project reference. This script reads catalog metadata and aggregate counts only.
-- It does not read balances, user identifiers, or mutate database state.

SELECT current_database() AS database_name, current_schema() AS session_schema;

WITH required(table_name) AS (
  VALUES ('wallets'), ('wallet_payment_methods'), ('financial_transactions'),
         ('wallet_deposits'), ('wallet_withdrawals'), ('financial_ledger_entries'),
         ('financial_audit_logs'), ('demo_accounts'), ('demo_positions'),
         ('historical_data_imports')
)
SELECT r.table_name,
       to_regclass(format('public.%I', r.table_name)) IS NOT NULL AS exists_in_public,
       COALESCE(c.relrowsecurity, false) AS row_level_security_enabled,
       COALESCE(c.relforcerowsecurity, false) AS row_level_security_forced
FROM required r
LEFT JOIN pg_class c ON c.oid = to_regclass(format('public.%I', r.table_name))
ORDER BY r.table_name;

SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('wallets', 'wallet_payment_methods', 'financial_transactions',
    'wallet_deposits', 'wallet_withdrawals', 'financial_ledger_entries',
    'financial_audit_logs', 'demo_accounts', 'demo_positions', 'historical_data_imports')
ORDER BY table_name, ordinal_position;

SELECT tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('wallets', 'wallet_payment_methods', 'financial_transactions',
    'wallet_deposits', 'wallet_withdrawals', 'financial_ledger_entries',
    'financial_audit_logs', 'demo_accounts', 'demo_positions', 'historical_data_imports')
ORDER BY tablename, policyname;

SELECT schemaname, tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('wallets', 'wallet_payment_methods', 'financial_transactions',
    'wallet_deposits', 'wallet_withdrawals', 'financial_ledger_entries',
    'financial_audit_logs', 'demo_accounts', 'demo_positions', 'historical_data_imports')
ORDER BY tablename, indexname;

SELECT ns.nspname AS schema_name, p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS arguments,
       pg_get_function_result(p.oid) AS result_type
FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
WHERE ns.nspname = 'public'
  AND p.proname IN ('reject_financial_ledger_mutation');

SELECT conrelid::regclass AS table_name, conname AS constraint_name,
       contype AS constraint_type, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid IN (SELECT to_regclass(format('public.%I', table_name))
                   FROM (VALUES ('wallets'), ('financial_transactions'), ('wallet_deposits'),
                         ('wallet_withdrawals'), ('financial_ledger_entries'), ('demo_accounts'),
                         ('demo_positions')) AS required(table_name)
                   WHERE to_regclass(format('public.%I', table_name)) IS NOT NULL)
ORDER BY table_name, constraint_name;

SELECT n.nspname AS schema_name, c.relname AS table_name, t.tgname AS trigger_name,
       p.proname AS function_name
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE NOT t.tgisinternal AND n.nspname = 'public'
  AND c.relname IN ('financial_ledger_entries')
ORDER BY c.relname, t.tgname;
