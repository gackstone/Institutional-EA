# Financial Transactions Integration Audit

**Date:** 2026-12-05

## Findings

The reviewed ArcadeFX account API and MT5 sync path support account metadata, balances, equity, margin, and trading records. They do not expose broker-account deposits, withdrawals, internal transfers, funding transaction history, or broker transaction status reconciliation.

The crypto payment integration is for ArcadeFX subscription invoices. It is not a broker deposit service and does not credit an MT5 trading account. Reusing it as such would misrepresent funds and create financial risk.

## Dashboard behavior

Deposit, withdrawal, and transfer controls open an explanation that these actions must be completed through the broker's authenticated portal or app. The UI sends no payment request, accepts no amount, creates no transaction record, and never claims success. The dashboard labels its recent records as trading activity, not funding history.

## Required external integration before enabling funding

The broker/payment provider must supply documented funding and transfer APIs, supported account/currency eligibility, fee and limit data, authenticated authorization, idempotency keys, signed status callbacks or query/reconciliation support, and a sandbox. Backend implementation must enforce account ownership, validate amounts and currencies, persist auditable transaction states, and refresh account balances only from broker-confirmed results.

## No financial changes made

No account balance mutation, payment integration change, transaction schema, or broker request was introduced. No real-money operation was initiated.
