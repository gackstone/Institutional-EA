-- READ-ONLY financial integrity diagnostics. Run after setup 02 and 03.
-- These queries report anomalies; they do not repair or mutate financial data.

SELECT 'wallet_negative_or_overreserved' AS check_name, count(*) AS issue_count
FROM public.wallets
WHERE balance_minor < 0 OR reserved_minor < 0 OR reserved_minor > balance_minor;

SELECT 'invalid_wallet_currency' AS check_name, count(*) AS issue_count
FROM public.wallets WHERE currency NOT IN ('KES', 'USD');

SELECT 'invalid_transaction_amount_or_currency' AS check_name, count(*) AS issue_count
FROM public.financial_transactions
WHERE amount_minor <= 0 OR currency NOT IN ('KES', 'USD');

SELECT 'duplicate_transaction_references' AS check_name, reference, count(*) AS row_count
FROM public.financial_transactions GROUP BY reference HAVING count(*) > 1;

SELECT 'duplicate_user_idempotency_keys' AS check_name, user_id, idempotency_key, count(*) AS row_count
FROM public.financial_transactions GROUP BY user_id, idempotency_key HAVING count(*) > 1;

SELECT 'unbalanced_ledger_references' AS check_name, reference, currency,
       sum(CASE WHEN side = 'DEBIT' THEN amount_minor ELSE -amount_minor END) AS net_minor,
       count(*) AS entry_count
FROM public.financial_ledger_entries
GROUP BY reference, currency
HAVING sum(CASE WHEN side = 'DEBIT' THEN amount_minor ELSE -amount_minor END) <> 0;

SELECT 'transfers_without_balanced_wallet_entries' AS check_name, t.reference, t.id AS transaction_id,
       count(l.id) AS wallet_ledger_entries,
       count(DISTINCT l.wallet_id) AS distinct_wallets,
       sum(CASE WHEN l.side = 'DEBIT' THEN l.amount_minor ELSE 0 END) AS debits_minor,
       sum(CASE WHEN l.side = 'CREDIT' THEN l.amount_minor ELSE 0 END) AS credits_minor
FROM public.financial_transactions t
LEFT JOIN public.financial_ledger_entries l ON l.reference = t.reference AND l.account_code = 'USER_WALLET'
WHERE t.kind = 'TRANSFER' AND t.status = 'COMPLETED'
GROUP BY t.reference, t.id, t.amount_minor
HAVING count(l.id) <> 2 OR count(DISTINCT l.wallet_id) <> 2
   OR sum(CASE WHEN l.side = 'DEBIT' THEN l.amount_minor ELSE 0 END) <> t.amount_minor
   OR sum(CASE WHEN l.side = 'CREDIT' THEN l.amount_minor ELSE 0 END) <> t.amount_minor;

SELECT 'withdrawal_reservation_mismatch' AS check_name, t.reference, t.user_id,
       t.amount_minor, t.status, w.reserved_minor
FROM public.financial_transactions t
JOIN public.wallet_withdrawals d ON d.transaction_id = t.id
LEFT JOIN public.wallets w ON w.id = t.source_wallet_id AND w.user_id = t.user_id
WHERE t.kind = 'WITHDRAWAL'
  AND t.status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING')
  AND (w.id IS NULL OR w.reserved_minor < t.amount_minor);

SELECT 'cached_wallet_balance_differs_from_ledger' AS check_name, w.id AS wallet_id,
       w.user_id, w.currency, w.balance_minor AS cached_balance_minor,
       coalesce(sum(CASE WHEN l.side = 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END), 0) AS ledger_balance_minor
FROM public.wallets w
LEFT JOIN public.financial_ledger_entries l
  ON l.wallet_id = w.id AND l.account_code = 'USER_WALLET' AND l.currency = w.currency
GROUP BY w.id, w.user_id, w.currency, w.balance_minor
HAVING w.balance_minor <> coalesce(sum(CASE WHEN l.side = 'CREDIT' THEN l.amount_minor ELSE -l.amount_minor END), 0);

SELECT 'ledger_wallet_owner_or_currency_mismatch' AS check_name, l.id AS ledger_entry_id,
       l.reference, l.user_id, l.wallet_id, l.currency
FROM public.financial_ledger_entries l
JOIN public.wallets w ON w.id = l.wallet_id
WHERE l.user_id <> w.user_id OR l.currency <> w.currency;

SELECT 'financial_transaction_wallet_owner_or_currency_mismatch' AS check_name,
       t.id AS transaction_id, t.reference, t.user_id, t.currency,
       w.id AS linked_wallet_id, w.user_id AS wallet_owner_id, w.currency AS wallet_currency
FROM public.financial_transactions t
JOIN public.wallets w ON w.id IN (t.source_wallet_id, t.destination_wallet_id)
WHERE t.user_id <> w.user_id OR t.currency <> w.currency;

SELECT 'withdrawal_reserved_total_mismatch' AS check_name, w.id AS wallet_id, w.user_id,
       w.currency, w.reserved_minor,
       coalesce(sum(t.amount_minor), 0) AS open_withdrawal_minor
FROM public.wallets w
LEFT JOIN public.financial_transactions t
  ON t.source_wallet_id = w.id AND t.kind = 'WITHDRAWAL'
 AND t.status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING')
GROUP BY w.id, w.user_id, w.currency, w.reserved_minor
HAVING w.reserved_minor <> coalesce(sum(t.amount_minor), 0);

SELECT 'demo_wallet_currency_separation' AS check_name, count(*) AS linked_demo_wallet_rows
FROM public.demo_accounts d
JOIN public.wallets w ON w.user_id = d.user_id AND w.id::text = d.id::text;
