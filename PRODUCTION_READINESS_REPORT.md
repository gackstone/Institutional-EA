# Production Readiness Report

**Date:** 2026-12-05  
**Verdict: NOT READY TO CERTIFY FOR PRODUCTION**

## Evidence

- A critical position-sizing bypass was found and repaired: broker-minimum volume can no longer bypass the configured R9 risk ceiling, and the minimum executable size now respects the broker lot step. Focused regression coverage passes 60/60.
- Root JavaScript suites pass 105/105; ArcadeFX backend tests pass 177/177. Desktop, web, ArcadeFX frontend, and mobile type/lint checks pass.
- The Python suite remains materially red: 714 passed, 67 failed, 1 skipped. The signature test could not run because the local venv lacks declared `cryptography`.
- The ArcadeFX API bundle did not complete: esbuild was denied access while resolving source paths beyond the workspace boundary. The build-script source cleanup was verified.
- The 20-trade synthetic validation harness uses symbols outside the current two-symbol allowlist and fails. This should be corrected without loosening production validation; its reported outcomes must not be treated as real broker executions.
- No MetaEditor compilation, production database verification, broker demo session, external API integration check, or production deployment was performed.

## Required before release approval

1. Triage and resolve the 67 Python test failures, then run the full suite with `cryptography` installed from the approved dependency source.
2. Update the stale 20-trade validation harness to use currently permitted instruments and accurately label simulated results; retain the allowlist and risk controls.
3. Complete an ArcadeFX API bundle build in a supported build environment and confirm generated metadata does not dirty tracked source.
4. Compile the MQL5 EA and complete controlled demo-account checks for broker symbol specs, order rejection, stop-loss placement, reconnect, and position reconciliation.
5. Verify auth, RLS, payment, storage, and download behavior against approved staging services and deployment configuration.

No production deploy, live account trade, or production data mutation was performed as part of this audit.

## Dashboard layout preparation (2026-12-05)

The authenticated dashboard has separate Real, Demo, and unclassified External MT5 areas plus layout sections for opening accounts, deposits, withdrawals, transfers, transaction history, platform access, and Institutional EA. Provider-dependent forms are disabled. This UI preparation is not a broker integration and does not change the production-readiness verdict above.


## Broker-style platform transformation review (2026-12-05)

The repository review found no supported broker account-provisioning or broker funding APIs. Do not treat the existing subscription crypto invoice integration as trading-account funding. Real/demo classification, provider identity, legal operating model, sandbox and settlement APIs remain unverified. The architecture and migration plan is in `ARCADEFx_BROKER_PLATFORM_ARCHITECTURE.md`.

No application/database change or production deployment was made in this planning stage. Before enabling these capabilities, obtain the broker and payment-provider integration materials, target jurisdiction and written compliance approvals, then run the additive migration and sandbox acceptance gates described in the architecture plan.
