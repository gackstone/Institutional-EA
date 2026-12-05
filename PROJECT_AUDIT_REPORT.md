# Institutional EA Project Audit

**Audit date:** 2026-12-05  
**Baseline:** `main` at `5fb7c19cacdcd1eeba00f4a46413ff8639f74e49`  
**Scope:** repository structure, frontend/backend build paths, authentication and download protections, Python trading/risk core, companion and mobile test suites, dependency checks, and deployment configuration.

## Assessment

The repository is a broad monorepo rather than one application. Its main components are the Python trading and risk engine with MQL5 bridge; ArcadeFX API and PWA; account/download web app; Electron/React desktop companion; read-only Expo mobile companion; shared TypeScript contracts; and Supabase functions and migrations.

**Production readiness: not ready to certify.** A critical position-sizing guard bypass was confirmed and repaired. Targeted safety tests pass after the repair, and the JavaScript application suites and most application builds pass. The repository-wide Python suite still has 67 failures, a signed-update test could not be collected because the local virtual environment lacks the declared `cryptography` dependency, and the ArcadeFX API bundle step is blocked by workspace filesystem access. These results leave material behavior unverified.

## Confirmed issues and repairs

| Severity | Finding | Root cause | Status |
| --- | --- | --- | --- |
| Critical | Broker minimum lot could exceed the account risk ceiling and still be approved. | `PositionSizingEngine` explicitly exempted a minimum-lot override from the R9 ceiling check. | Fixed in `src/risk/position_sizing.py`; rejects minimum lots whose estimated stop-loss and costs exceed the ceiling. |
| High | Minimum volume could violate the broker's volume step. | The fallback selected `min_lot` directly, even when `min_lot` was not a valid multiple of `lot_step`. | Fixed in `src/risk/position_sizing.py`; minimum executable volume is aligned to the step and then rechecked against risk. |
| Medium | ArcadeFX API builds left generated build identity in tracked source, including on build failure. | `build-api-bundle.js` rewrote `backend/src/buildInfo.ts` before invoking esbuild without restoring it. | Fixed in `apps/arcadefx/scripts/build-api-bundle.js`; original source bytes are restored in a `finally` block. The environment still blocks esbuild from resolving the entry point. |
| Low | Protected-download policy test failed on Windows despite correct endpoint behavior. | Its assertion required LF line endings while the checked-out TypeScript file uses CRLF. | Fixed in `scripts/tests/protected-download-policy.test.mjs`; both newline styles are accepted. |

## Remaining confirmed blockers

- `tests/test_20_trade_validation_suite.py` is incompatible with the configured XAUUSD/BTCUSD-only universe. Its scenarios still submit EURUSD and GBPUSD and the regression fails when the intended allowlist blocks them. The same test writes generated validation reports. Production allowlist behavior was preserved; the harness needs a separate, evidence-based update.
- The final Python run reported 714 passed, 67 failed, and 1 skipped with `tests/test_signed_updates.py` excluded because `cryptography` is unavailable in the environment. Failures span trading, companion, execution, risk, and integration tests; they require individual triage before these components can be certified.
- ArcadeFX API TypeScript compilation completed, but esbuild reported access denied while resolving `backend/src/app.ts` beyond the allowed workspace. The build-script cleanup path was verified despite that failure.
- No MetaEditor compiler, broker demo session, production database credentials, or deployment verification was available. No real order or production deployment was performed.

## Repository hygiene

The secret scan covered 455 files and reported no secrets. `.env` remained excluded from inspection and staging. Generated build and test outputs were restored or ignored; no simulated trading report from the audit run is included as a claimed execution result.

