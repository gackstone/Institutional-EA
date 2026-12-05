# Wallet activation report

## Repository findings

- The repository remote is `https://github.com/gackstone/Institutional-EA.git`; the codebase is on `main` and contains commit `c5a044a`.
- The canonical pending schema migration is `apps/arcadefx/supabase/migrations/20261205000001_wallet_financial_and_demo.sql`.
- It defines zero-balance USD/KES wallets, payment methods, financial transactions, deposits, withdrawals, double-entry ledger rows, admin audit logs, virtual demo account and position tables, and historical import metadata.
- It enables RLS with own-record read policies and installs a PostgreSQL trigger that rejects ledger updates and deletes.
- A prior application bootstrap used an integer `is_active` flag for payment methods while the Supabase migration uses PostgreSQL `BOOLEAN`. Manual setup 02 detects and converts an existing integer flag while preserving its 0/1 meaning. It is not an automatic startup migration.
- The live Supabase migration state could not be inspected from this workspace. Setup status is therefore unverified; use the read-only preflight first.

## Existing backend behavior

- New and pre-existing users receive separate zero-balance USD and KES wallet records.
- Deposits remain pending until an authorized administrator approves or rejects them; approval credits once and writes a balancing ledger pair.
- Withdrawals reserve available funds atomically. Paid withdrawals require an external payout reference. Rejected/failed payouts release reservations.
- Financial mutations use idempotency keys and database transactions; the local SQLite backend serializes transactions and has immutable-ledger triggers.
- Admin actions write financial audit records. Admin routes use the existing verified `ADMIN` role middleware.
- Payout destinations are encrypted at rest using AES-256-GCM. Wallet mutations are gated by `FINANCIAL_OPERATIONS_ENABLED` and payout storage requires a server-only key.
- Different currencies are not converted. The current one-wallet-per-currency constraint means no user can currently make a same-currency wallet-to-wallet transfer; real broker accounts are not fundable through this feature.

## Activation status

Operations are **not activated**. The feature flag remains false in `.env.example`. No SQL was executed against Supabase and no server secrets were set. Enable only after reviewing the manual setup outputs, configuring a stable payout key in the backend secret manager, and accepting the current transfer limitation.

The following requested items are not present in this implementation: payment-evidence upload, deposit cancellation, a usable same-currency wallet transfer destination model, and an authoritative balance derived from the ledger (the wallet balance is a transactionally updated cached balance with ledger reconciliation checks).
