# Test and Build Results

**Run date:** 2026-12-05  
**Repository baseline:** `5fb7c19`

## Passing checks

| Command/check | Result |
| --- | --- |
| `npm run test:all` | Passed. 54 desktop tests, 29 shared-package tests, 19 mobile tests, and 3 protected-download policy tests; 105 total. |
| `npm test --prefix apps/arcadefx/backend` | Passed: 15 suites, 177 tests. |
| `npm run build --workspace=companion` | Passed (TypeScript and Vite production build). Existing large-chunk advisory remains. |
| `npm run build:web` and `npm run typecheck --workspace=@institutional-ea/web` | Passed. |
| `npm run build --prefix apps/arcadefx/frontend` | Passed. Existing large-chunk advisory remains. |
| `npm run typecheck --workspace=@institutional-ea/mobile` and mobile hardcoded-value guard | Passed. |
| Focused Python risk regressions (five test files) | Passed: 60 tests. |
| Python `py_compile` for `src/risk/position_sizing.py` | Passed. |
| ArcadeFX backend TypeScript build step | Passed before the bundler step failed. |
| Secret scan | Passed: 455 files scanned, no secrets detected. |
| `npm audit --offline --audit-level=moderate` | Reported 0 vulnerabilities; offline metadata limits the result. |
| Python `pip check` | Passed: no broken installed requirements. |
| `git diff --check` | Passed before report creation. |

## Failing or blocked checks

| Command/check | Result |
| --- | --- |
| Full Python suite: `.venv/Scripts/python.exe -m pytest -q --ignore=tests/test_signed_updates.py --basetemp=.pytest-audit-20261205-1010` | **714 passed, 67 failed, 1 skipped.** Failures span trade lifecycle, account sizing, execution, companion, architecture and integration tests. They were not all individually triaged. |
| `tests/test_20_trade_validation_suite.py` | Fails because its EURUSD/GBPUSD scenarios conflict with the active XAUUSD/BTCUSD allowlist; the production rejection is expected and retained. |
| `tests/test_signed_updates.py` | Excluded because `cryptography` is missing from the local venv; the dependency is declared in `requirements.txt`. Initial collection failed with `ModuleNotFoundError`. |
| ArcadeFX API bundler (`npm run build --prefix apps/arcadefx/backend`) | Fails at esbuild with “Access is denied” resolving the backend entry point beyond the allowed workspace. TypeScript completed first. The new cleanup behavior was verified by checking that `buildInfo.ts` remained byte-identical after failure. |

The repository-wide Python run is not a passing release gate. Test-generated tracked report files were restored after execution. The run used simulation and mocks; no live broker order was sent.


## ArcadeFX account dashboard redesign (2026-12-05)

| Command/check | Result |
| --- | --- |
| `npm run build` in `apps/arcadefx/frontend` | Passed: environment preflight, TypeScript, and Vite production bundle completed without reported errors. |
| Dashboard contract verification (`node frontend/scripts/test-dashboard-enhancements.mjs` from `apps/arcadefx`) | Passed: 10 checks covering live account data, currency-safe totals, masked account identifiers, account selection, MT5 linking, safe funding messaging, and preserved insights route. |
| `git diff --check` | Passed before report creation. |

Dashboard and route changes were validated by the frontend production build. Broker provisioning, funding, and funding transaction-history workflows remain unavailable because no corresponding broker APIs are configured; see `ACCOUNT_MANAGEMENT_IMPLEMENTATION.md` and `FINANCIAL_TRANSACTIONS_AUDIT.md`. No production deployment or financial transaction was performed.

## Broker-style platform architecture review (2026-12-05)

| Check | Result |
| --- | --- |
| Repository architecture inspection | Completed for account schema/sync, bridge pairing, subscriptions/entitlements, EA device authorization, transaction invoices, and database migrations. |
| Automated tests | Not run; this phase produced architecture and migration documentation only. |
| Production deployment | Not performed. |

The inspected code has no broker account-provisioning, demo-account, broker funding, withdrawal, or transfer API. Existing crypto payments apply to ArcadeFX subscriptions only. See `ARCADEFx_BROKER_PLATFORM_ARCHITECTURE.md` and companion reports for phased migration, external dependencies, and rollout gates.

## Personal Area layout preparation (2026-12-05)

| Command/check | Result |
| --- | --- |
| `npm run build` in `apps/arcadefx/frontend` | Passed: build preflight, TypeScript, and Vite production build completed without reported errors. |
| `node frontend/scripts/test-dashboard-enhancements.mjs` from `apps/arcadefx` | Passed: 13 checks for account categories, navigation, disabled provider workflows, currency-safe external summaries, and preserved insights. |
| `git diff --check` | Passed before report updates. |

Provider-dependent account creation and real-money forms remain disabled. No API, database, financial, or production deployment change was made.
