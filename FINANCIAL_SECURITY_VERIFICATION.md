# Financial security verification

## Confirmed from repository code

- Amounts enter the API as decimal strings and are converted to integer minor units; balances are stored as `BIGINT` in PostgreSQL.
- Currency, positive amounts, wallet ownership, wallet status, method eligibility, per-method limits, sufficient available funds, and idempotency are checked server-side.
- Financial mutations run within database transactions. Withdrawals reserve balance before administrator processing; paid state requires an external payout reference.
- Deposit approval checks role through the authenticated admin middleware, prevents self-approval, and conditionally updates only unresolved requests.
- The ledger writes balancing debit/credit entries and is protected against update/delete by PostgreSQL migration trigger and SQLite local triggers.
- Payout data is protected with AES-256-GCM. The required key is only read by backend route code and is not supplied by the frontend.
- Supabase policies grant users own-record reads for wallets/transactions/deposits/withdrawals/ledger/demo data; direct client financial writes have no policies. Demo account mutations go through the authenticated API so clients cannot set virtual balances directly.
- No service-role key reference was found in the frontend application source. Server-side project code uses service-role credentials only in backend/server paths; keep production keys exclusively in server environment storage.

## Limits and operator checks

- The live Supabase RLS state and deployment environment were not accessible, so they remain unverified until scripts 01 and 05 are reviewed in SQL Editor.
- This API uses the backend database connection for writes; keep its credentials private and require the existing verified auth/admin middleware on routes.
- The ledger is balanced and append-only, but cached wallet balances are not calculated from ledger rows on every read. Run integrity query 04 and investigate any mismatch before activation.
- There is currently one wallet per currency per user, so there is no supported same-currency transfer pair. Cross-currency transfers are rejected.
- Keep financial operations disabled until DB and secret-manager verification is complete. No payment provider, broker transfer, or automated payout is integrated.
