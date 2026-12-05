# Institutional EA Security Audit

**Audit date:** 2026-12-05  
**Assessment:** Targeted static checks found no committed secret, but the repository is not cleared for production because a trading-risk bypass was found and the broad Python suite remains red.

## Findings

### Critical — minimum-lot risk bypass (repaired)

`src/risk/position_sizing.py` previously forced the broker minimum when calculated volume was smaller and skipped the R9 ceiling check for that case. A broker constraint could therefore turn a correctly undersized trade into an oversized risk. The minimum is now aligned to `lot_step`, and the full executable amount—including estimated spread and commission—is rejected when it exceeds the account ceiling. Targeted sizing and risk regressions pass (60/60).

### Secret exposure scan — no finding in scanned files

`npm run scan:secrets --workspace=alpha-coach` scanned 455 repository files and passed. `.env` was not read or staged. This scan is evidence about the scanned checkout only; it is not a credential rotation or remote history audit.

### Authentication, access control, and data boundaries — partial coverage passed

- The root JavaScript suite passed desktop/cloud-auth, read-only mobile, shared-contract, and protected-download policy coverage.
- Existing tests assert that the Supabase service-role key is not referenced by frontend/renderer code, mobile write operations are rejected, and Supabase row-level security is configured.
- ArcadeFX backend tests passed 177/177, including authentication, API routing, settings, payments, sync, and notification coverage.

These are automated checks, not a live authorization review against deployed Supabase policies or production accounts.

### Dependency checks — limited

- `npm audit --offline --audit-level=moderate` reported 0 vulnerabilities using locally available metadata. Offline mode cannot establish that the advisory database is current.
- Python `pip check` reported no broken installed requirements. The local environment lacks `cryptography`, which is declared in `requirements.txt`; the signed-update test was therefore excluded from the final Python run.

## Remaining security and safety risks

- The Python suite remains red (67 failures); execution and risk-control behavior must not be certified until failures are individually explained and the suite passes or is authoritatively corrected.
- No broker, live account, Supabase production credentials, or payment provider were used for this audit. No real order was placed.
- MQL5 source was not compiled because MetaEditor was unavailable.
- The ArcadeFX bundle build could not finish in this environment because esbuild could not access paths outside the permitted workspace.
- No live deployment or production data change was performed.

