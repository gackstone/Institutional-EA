# ArcadeFX Supabase financial setup

This guide prepares the existing ArcadeFX wallet migration for a manual Supabase SQL Editor review. It does not connect to, inspect, or modify the live project. The SQL files below are derived from `apps/arcadefx/supabase/migrations/20261205000001_wallet_financial_and_demo.sql` at commit `c5a044a`.

## SQL execution order

1. Run [`01_financial_preflight.sql`](apps/arcadefx/supabase/manual-setup/01_financial_preflight.sql). It is read-only. Check whether `20261205000001` is recorded in Supabase migration history and compare existing columns, indexes, constraints, RLS, and policies.
2. If the migration is not recorded and the preflight shows no conflicting or partial wallet objects, run [`02_financial_wallet_migration.sql`](apps/arcadefx/supabase/manual-setup/02_financial_wallet_migration.sql). It creates the tables and indexes with `IF NOT EXISTS` and inserts only missing zero-balance USD/KES wallets. It does not edit existing wallet balances.
3. Run [`03_financial_rls_security.sql`](apps/arcadefx/supabase/manual-setup/03_financial_rls_security.sql) to enable RLS and install the own-record read policies and append-only ledger trigger.
4. Run [`04_financial_integrity_checks.sql`](apps/arcadefx/supabase/manual-setup/04_financial_integrity_checks.sql). It reports inconsistencies and makes no changes.
5. Run [`05_financial_verification.sql`](apps/arcadefx/supabase/manual-setup/05_financial_verification.sql) and review its result sets.
6. Keep [`06_financial_rollback.sql`](apps/arcadefx/supabase/manual-setup/06_financial_rollback.sql) for incident response. It intentionally does not delete or reverse records.

If Supabase already records the migration as applied, do not run schema setup 02 again as a substitute for migration repair. Compare 01 and 05 first; use 03 only if the installed RLS policies or trigger need restoration. If tables exist with incomplete or different columns, stop and prepare a reviewed forward migration instead of relying on `IF NOT EXISTS`.

The existing migration combines schema, zero-wallet backfill, RLS, and ledger-trigger changes. Manual files 02 and 03 split that SQL at the RLS boundary for review; they are not a second schema design. File 02 also safely converts the older app-bootstrap `INTEGER is_active` column to the migration's `BOOLEAN` type when preflight detects that legacy shape, preserving its 0/1 values. The original migration remains canonical.

## Server configuration

Set these only in the backend deployment's server-side environment or secret manager. Never set them as `VITE_*` variables, in the browser, or in SQL.

- `FINANCIAL_OPERATIONS_ENABLED=false` until the database setup and controlled verification are complete.
- `WALLET_PAYOUT_ENCRYPTION_KEY` must be at least 32 characters. The backend hashes the UTF-8 string with SHA-256 and uses the resulting 32-byte key with AES-256-GCM. Stored values use `v1:<base64 IV>:<base64 auth tag>:<base64 ciphertext>`.

Generate a high-entropy value in a trusted local shell or secret manager (for example, `openssl rand -base64 48`) and store it directly in the deployment secret manager. Do not send it here or commit it. Keep it stable: changing it makes existing encrypted payout destinations unreadable. No existing payout ciphertext is migrated or re-encrypted by these SQL files.

The backend checks the key length when it encrypts or decrypts payout details. A missing key causes withdrawal submission and payout-detail decryption to fail with a configuration error. A wrong rotated key prevents decrypting prior requests. A missing/false financial feature flag rejects all financial mutations; reads remain available. The test environment bypasses the feature flag only for automated tests.

## Activation and safe verification

The financial feature must remain disabled until a deployment operator has confirmed the migration and RLS results, configured the server-only key, and reviewed test-environment financial flows. Only then set `FINANCIAL_OPERATIONS_ENABLED=true` in the backend server environment. Do not enable automatic real payouts; payout processing in this version is recorded manually after an administrator pays through an external authorized rail.

Test with isolated test users and the test database. Configure non-production payment instructions; submit a deposit, verify it stays pending, approve/reject it as a different admin, and check that approval credits once. Request withdrawals below and above available balance, then verify reservation and release/finalization. Do not use actual money or payout details in tests.

### Current transfer constraint

The schema allows exactly one wallet per user and currency (`UNIQUE(user_id, currency)`). The service rejects cross-currency transfers. As a result, a user currently has no second same-currency wallet as a transfer destination. The API enforces the transfer accounting rules, but the UI correctly reports that no eligible wallet pair exists. Do not describe wallet transfers as operational until an approved same-owner destination-account model is added.

## Dashboard navigation

The nine navigation buttons remain real buttons with their original dashboard sections. Deposit, Withdraw, Transfers, and Transactions now open the corresponding internal wallet panel. The strip scrolls only when its content overflows, pauses on hover/focus/touch and when the document is hidden, and does not change the active dashboard section while it moves. Reduced-motion users do not receive automatic scrolling or hover motion. Verify all nine destinations at desktop/tablet/mobile widths and test keyboard focus and reduced-motion in a browser before production release.
