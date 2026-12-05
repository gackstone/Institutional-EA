# Deposit, Withdrawal, and Transfer Report

**Date:** 2026-12-05 · **Status:** Current capability audit

## Findings

The available crypto billing service creates and verifies USDT TRC20 invoices whose confirmed outcome activates an ArcadeFX subscription. It is not a client-funds rail and is not connected to MT5 account balance crediting. No broker deposit, withdrawal, internal transfer, or funding-history API was found. Balance data is read from MT5 sync, not mutated by frontend requests.

## Safety disposition

Do not repurpose subscription payment routes or invoices for trading-account deposits. Do not accept or persist a funding request until a real payment/disbursement provider and broker funding endpoint are specified. Current dashboard funding controls explain that users must use the broker’s secure channel; they do not simulate an operation.

## Required before implementation

Broker and payment provider docs/sandbox, fund-flow and settlement model, supported currencies/fees/limits, KYC/AML ownership, idempotent transfer/debit/credit references, signed event verification, reconciliation process, exception/refund handling, and legal sign-off. Implement an append-only transaction ledger and provider-authoritative balance refresh only after these are supplied.

The dashboard now contains preview layouts for deposit, withdrawal, transfer, and transaction history. Controls remain disabled and create no request, ledger row, payment, or balance change until those prerequisites are implemented.
