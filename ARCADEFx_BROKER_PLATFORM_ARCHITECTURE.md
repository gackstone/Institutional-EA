# ArcadeFX Broker Platform Architecture and Plan

**Assessment stage:** Architecture discovery and migration planning only  
**Date:** 2026-12-05  
**Application state:** Existing MT5 account-linking and trading analytics product

## Executive finding

The repository does not currently implement a brokerage. It connects a user's already-existing MT5 terminal, synchronizes account snapshots and trades, provides analytics and local/agent bot controls, and sells ArcadeFX subscriptions. No broker-issued trading-account provisioning, custody, broker deposit/withdrawal, or internal broker transfer integration was found. The application must not claim the requested broker-platform capabilities until the actual broker, permitted operating model, contracts, sandbox, and APIs are identified.

## Current architecture found

- **Web client:** `apps/arcadefx/frontend`, React/TypeScript, authenticated account context and protected dashboard, bridge, bot, performance, and journal routes.
- **Account API/data:** `apps/arcadefx/backend/src/routes/accounts.routes.ts` reads accounts scoped to the authenticated user. `SyncService.getOrCreateAccount` inserts/updates `trading_accounts` after an authorized MT5 sync. The account unique key is `(user_id, account_number, server_name)`.
- **Account semantics:** schema has account number, broker/server names, currency, leverage, balance/equity/margin, hedging/netting type, active flag, sync time. It has no authoritative real/demo environment, provisioning status, or broker-issued account type catalog. Do not infer real/demo from bot mode, marketing name, server string, or balance.
- **Pairing and EA:** `bridge_pairing_sessions`, `bridge_devices`, `bot_instances`, `device_tokens`, subscriptions and entitlements support pairing, agent authentication and EA service gating. Bot instances reference existing trading account rows. Preserve these records and device workflows.
- **Payments:** `cryptoPayment.routes.ts` and `TronPaymentService` issue and verify USDT TRC20 invoices for ArcadeFX subscription activation. This is not a trading-account funding integration. Provider adapter interfaces/scaffolding do not establish that broker funding methods are enabled.
- **Database:** both SQLite-compatible schema sources and Supabase migrations exist. Account definitions appear in `apps/arcadefx/backend/src/db/schema.ts`, `apps/arcadefx/backend/src/db/schema.sql`, and Supabase migrations. Any future change must update the canonical deployed path and all supported schema paths with forward and rollback migrations.
- **Security posture:** documented zero broker-password handling, user-scoped account queries, tokenized pairing, local EA controls, and compliance review prerequisites. Broker custody/password collection would conflict with the current security model and must not be added casually.

## Target architecture

1. Keep ArcadeFX identity, subscriptions, analytics, and EA service as platform capabilities independent of broker account ownership.
2. Add a broker integration boundary only after the actual broker relationship and supported API are supplied. It must expose provider-confirmed account provisioning, status, environment classification, funding, withdrawal, transfer and reconciliation operations; unsupported operations stay unavailable.
3. Store provider-issued account IDs and provider status separately from ArcadeFX internal IDs. Add a trusted environment field (`REAL`, `DEMO`, or `UNKNOWN`) only when sourced from the broker; preserve unknown legacy rows without guessing.
4. Add an append-only, idempotent transaction/ledger model only with broker/payment-provider transaction references and server-side state transitions. Subscription invoices remain a separate product/payment domain.
5. Keep EA authorizations and entitlements separate from basic account ownership. Link EA instances to accounts with explicit authorization, compatibility checks and reversible migrations while preserving local hard risk limits.
6. Build dashboard categories and totals from trusted account environment/status; never aggregate demo money into real-money totals or add unlike currencies.

## Phased implementation and migration plan

### Phase 0 — External operating model and integration discovery

Obtain the actual brokerage/liquidity-provider legal entity, jurisdictional coverage, account model, contracts, API documentation, sandbox and credentials via the approved secret channel. Confirm customer verification/KYC, sanctions and risk ownership, custody and payment/disbursement responsibilities with qualified counsel/compliance. Identify supported real/demo products, currencies, leverage, limits, fees and status events. No production account or funding endpoint is enabled during this phase.

### Phase 1 — Data inventory and canonical ownership

Map SQLite and PostgreSQL/Supabase schema deployments, current migrations, account creation/upsert paths, sync identity matching, pairings, subscriptions, entitlements, invoices, EA tokens, and retention rules. Back up production and establish per-user/account counts and duplicate detection before migrations. Resolve which backend/schema artifact is deployed from the build/deploy path before changing any data contract.

### Phase 2 — Additive provider/domain layer

Add a broker adapter interface plus a real sandbox-backed implementation. Add additive account environment/provisioning fields and transaction records with provider references, ownership, idempotency key, audit trail, and constrained status transitions. Migrate existing linked accounts as `UNKNOWN` unless authoritative provider data can classify them. Do not alter historic balances or fabricate provider identifiers.

### Phase 3 — Provisioning and account access

Implement demo provisioning first in the broker sandbox, then real-account provisioning only after compliance and operational approval. Enforce eligibility, account limits, currency/configuration allowlists, duplicate prevention, server-side ownership, provider verification, and reconciliation. Preserve MT5 linking as a legacy/external-account route and maintain a non-destructive rollback to that route.

### Phase 4 — Financial transaction domain

Implement deposits/withdrawals/transfers only for broker and payment rails proven in sandbox. Use server-validated amounts, account ownership, fees/limits, idempotency, durable state transitions, signed webhooks or provider status queries, ledger reconciliation, audit logs and recovery jobs. Demo accounts must be excluded. Never update balances directly; refresh from the provider after confirmed settlement. Keep subscription invoices isolated.

### Phase 5 — EA disentanglement and user migration

Separate account ownership from EA entitlement checks while preserving existing subscriptions, bot instances, device tokens, trading history, and pairings. Backfill only verified identity links; preserve unmatched rows and surface manual review rather than deleting or merging them. Run compatibility tests and shadow reads before switching the UI. Keep a rollback release and reversible migration scripts.

### Phase 6 — UX, verification and controlled release

Expose real/demo account tabs only from provider-confirmed environment values. Ship feature-flagged routes only after API integration, security review, migration rehearsals, sandbox end-to-end tests, data reconciliation and legal sign-off. Keep new real-money operations disabled until explicit release authorization; verify monitoring, incident ownership and rollback before production.

## Required inputs before broker implementation

1. Name of the contracted broker/provider and operating legal entity; confirm whether ArcadeFX is a broker, introducing broker, agent, or software vendor.
2. Official API docs and sandbox for account creation, demo reset (if offered), account status, deposits, withdrawals, transfers and transaction history.
3. Supported jurisdictions, product types, currencies, account options, limits, fees, KYC/AML responsibilities, custody/fund-flow diagram, and legal/compliance sign-off.
4. Provider webhook/query verification requirements and test credentials delivered through the approved secret-management channel (never pasted into Git or this report).
5. Payment/disbursement provider contracts and sandbox covering the actual source/destination of client funds.

## Acceptance gates

- No demo/real balances mixed; no unknown account is guessed into a category.
- Every provisioned account and transaction is provider-confirmed and auditable.
- Existing user identities, EA pairings, subscriptions, payment history and trade records remain accessible after migration.
- Every mutation is authenticated, owner-scoped, idempotent, reconciled, and covered by sandbox tests.
- Regulatory and operational approvals are documented before any real-money production capability is enabled.

## Current task disposition

The initial architecture assessment and safe migration plan were completed before the layout work. The following UI-preparation phase restructures the dashboard only: it adds separate real/demo/external account areas and draft funding/transaction/platform/EA sections. Provider-dependent account provisioning and money movement remain disabled pending the external inputs above; a generic mock would violate the no-fabrication rule. No database schema, user account, subscription, payment, or production configuration was changed, and nothing was deployed.
