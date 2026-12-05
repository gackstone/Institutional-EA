-- READ-ONLY PREFLIGHT. Safe to run before applying any SQL.
-- This inspects object presence, columns, indexes, constraints, RLS, policies,
-- triggers and the Supabase migration-history table when present.

SELECT current_database() AS database_name, current_user AS sql_editor_role,
       current_setting('server_version') AS postgres_version;

SELECT x.object_name, to_regclass('public.' || x.object_name) IS NOT NULL AS exists
FROM (VALUES
  ('users'), ('wallets'), ('wallet_payment_methods'), ('financial_transactions'),
  ('wallet_deposits'), ('wallet_withdrawals'), ('financial_ledger_entries'),
  ('financial_audit_logs'), ('demo_accounts'), ('demo_positions'),
  ('historical_data_imports')
) AS x(object_name)
ORDER BY x.object_name;

SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('users', 'wallets', 'wallet_payment_methods', 'financial_transactions',
    'wallet_deposits', 'wallet_withdrawals', 'financial_ledger_entries',
    'financial_audit_logs', 'demo_accounts', 'demo_positions', 'historical_data_imports')
ORDER BY table_name, ordinal_position;

SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('wallets', 'wallet_payment_methods', 'financial_transactions',
    'wallet_deposits', 'wallet_withdrawals', 'financial_ledger_entries',
    'financial_audit_logs', 'demo_accounts', 'demo_positions', 'historical_data_imports')
ORDER BY tablename, indexname;

SELECT t.relname AS table_name, con.conname AS constraint_name,
       con.contype AS constraint_type, pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class t ON t.oid = con.conrelid
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public'
  AND t.relname IN ('wallets', 'wallet_payment_methods', 'financial_transactions',
    'wallet_deposits', 'wallet_withdrawals', 'financial_ledger_entries',
    'financial_audit_logs', 'demo_accounts', 'demo_positions', 'historical_data_imports')
ORDER BY t.relname, con.conname;

SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('wallets', 'wallet_payment_methods', 'financial_transactions',
    'wallet_deposits', 'wallet_withdrawals', 'financial_ledger_entries',
    'financial_audit_logs', 'demo_accounts', 'demo_positions', 'historical_data_imports')
ORDER BY c.relname;

SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('wallets', 'wallet_payment_methods', 'financial_transactions',
    'wallet_deposits', 'wallet_withdrawals', 'financial_ledger_entries',
    'financial_audit_logs', 'demo_accounts', 'demo_positions', 'historical_data_imports')
ORDER BY tablename, policyname;

SELECT n.nspname AS schema_name, c.relname AS table_name, t.tgname AS trigger_name,
       pg_get_triggerdef(t.oid) AS definition
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal AND n.nspname = 'public'
  AND c.relname IN ('wallets', 'financial_transactions', 'financial_ledger_entries', 'demo_accounts')
ORDER BY c.relname, t.tgname;

SELECT n.nspname AS schema_name, p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS arguments
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname ILIKE '%financial%'
ORDER BY p.proname;

DO $$
DECLARE migration_applied boolean;
BEGIN
  IF to_regclass('supabase_migrations.schema_migrations') IS NULL THEN
    RAISE NOTICE 'Supabase migration history table not visible to this SQL Editor role; verify the migration in Dashboard > Database > Migrations.';
  ELSIF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'supabase_migrations' AND table_name = 'schema_migrations' AND column_name = 'version'
  ) THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version::text = $1)'
      INTO migration_applied USING '20261205000001';
    RAISE NOTICE 'Migration 20261205000001_wallet_financial_and_demo.sql recorded as applied: %', migration_applied;
  ELSE
    RAISE NOTICE 'Migration history exists but has no version column; verify version 20261205000001 in Dashboard > Database > Migrations.';
  END IF;
END $$;
