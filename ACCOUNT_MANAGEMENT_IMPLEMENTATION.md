# Account Management Implementation

**Date:** 2026-12-05

## Current account lifecycle

ArcadeFX stores MT5 account bindings in `trading_accounts`. An authenticated account-list request returns records scoped to the current user. The MT5 sync service creates or updates those bindings when a companion sync arrives. That flow links an existing terminal account; it is not broker-side account provisioning.

The dashboard shows returned account records and synchronized account fields. It supports selecting an account, opening its details, hiding or revealing the account number, refreshing the list, and navigating to the existing MT5 bridge to link another account. Trading opens the existing bot page with the selected account selected.

## Account creation limitation

There is no broker provisioning API, broker credentials/configuration contract, or backend workflow that can open a real or demo trading account. The “Link an account” workflow routes users to the MT5 bridge and clearly states that an account must already exist with their broker. No local placeholder account is created.

## Data and safety

- No schema migration or API contract change was made.
- Dashboard balances are grouped by currency to avoid adding unlike currencies.
- “Linked” reflects the account record's active flag. Last-sync text comes from `last_synced_at`; it is not represented as a live connection indicator.
- Account details are read from the authenticated account context/API.
- The bridge management screen remains the place to manage MT5 connections.

## Missing capability for automated provisioning

The broker or trading-server operator must provide a supported account-provisioning API, credentials and authorization model, eligibility rules, and a secure server-side integration. The API must return the broker-created account identity and configuration before ArcadeFX can display successful account creation.
