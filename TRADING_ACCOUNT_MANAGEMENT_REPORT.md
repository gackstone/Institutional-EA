# Trading Account Management Report

**Date:** 2026-12-05 · **Status:** Current capability audit

## Available today

Authenticated users can view their own MT5-linked accounts. Account data arrives from an authorized terminal sync and includes account number, broker/server, currency, leverage, hedging/netting type, balance/equity/margin, active flag and last sync. The current dashboard groups totals by currency, masks numbers by default, shows account details and provides a link to connect an existing MT5 terminal.

## Not available

The backend has no provider account-provisioning API, trusted real/demo field, provider product catalog, account password provisioning, or demo reset endpoint. The repository does not identify a contracted broker API or prove a broker relationship. No account-opening success can be claimed.

## Required next step

Use broker-provided product metadata and provisioning APIs through a server-side adapter. Store provider-issued IDs and environment classification, support `UNKNOWN` for legacy account records, and keep account ownership independent from EA entitlement. Do not collect broker master passwords in ArcadeFX.

## Dashboard preparation

The Personal Area now has dedicated Real, Demo, and External MT5 categories. Explicit provider environment values are required for Real/Demo classification; existing sync records remain unclassified. Account-opening controls are layout-only and do not submit provisioning requests.
