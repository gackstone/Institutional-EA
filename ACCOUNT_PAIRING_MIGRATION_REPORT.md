# Account Pairing Migration Report

**Date:** 2026-12-05 · **Status:** Assessment and migration plan; no migration run

## Current flow

MT5 bridge pairing authorizes a desktop device through a short-lived pairing session and device token. An authenticated bridge sync uses that device authorization to associate incoming terminal snapshots with a user. `SyncService.getOrCreateAccount` upserts on `(user_id, account_number, server_name)`. EA bot instances, entitlements and trading history reference existing account rows.

## Compatibility decision

Retain bridge pairing as an optional external-account connection and as the existing EA execution/sync path. Do not remove pairing tables, pairing endpoints, device tokens, bot instance links, account rows, or historical records. Do not require registration again.

## Safe migration sequence

1. Back up each deployed database and establish account, user, EA instance, subscription, token and trade counts.
2. Detect duplicates using provider identity when available; do not merge solely by account number because server/provider context matters.
3. Add new account fields/tables additively and retain legacy IDs/foreign keys.
4. Assign legacy accounts `UNKNOWN` environment unless authoritative broker metadata can classify them.
5. Shadow-read old and new associations, compare per-user results and test sync/EA authorization.
6. Switch views behind a feature flag, retain bridge route and rollback release.
7. Remove legacy pairing only after a separate verified deprecation and customer migration process.

## Rollback

Disable the new feature flag and return users to the bridge/account listing flow. Roll back additive UI/API code; retain migrated columns and records until their removal is proven safe. Never restore an old database snapshot over newer trades, payments or user data.

No schema migration or data mutation was performed in this assessment.
