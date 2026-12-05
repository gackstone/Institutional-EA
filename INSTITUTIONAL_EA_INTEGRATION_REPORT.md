# Institutional EA Integration Report

**Date:** 2026-12-05 · **Status:** Current capability audit

## Existing system

The repository contains pairing sessions, bridge devices, bot instances, hashed agent token infrastructure, subscription plans, subscriptions, entitlements, local agent controls, and MT5 sync/trade history. Bot instances can reference `trading_accounts`; entitlements control bot service access. These are working product capabilities and must be preserved.

## Target separation

Basic broker account ownership should not require an EA subscription. EA activation should remain a separate entitlement and account-compatibility decision. A future broker account identifier must map to the existing account identity without invalidating device tokens, bot instances, trading history, or existing user subscriptions.

## Missing integration

No broker account-provisioning API or provider-authorized EA authorization API was identified. Do not automatically enable live trading or let a dashboard account-creation action alter local execution risk limits. Keep existing local confirmation and risk ceilings authoritative.
