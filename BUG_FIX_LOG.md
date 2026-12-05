# Bug Fix Log

**Audit baseline:** `main` at `5fb7c19` (2026-12-05)

## Fixed

1. **Minimum-lot risk override bypassed R9.** When calculated volume was below the broker minimum, the sizer selected the minimum and excluded it from the hard risk check. The sizer now rejects the order when minimum-lot stop risk plus estimated spread and commission exceeds the account ceiling. Rejection details include the cap, estimated monetary risk, margin, and minimum balance. Regression validation: 60 tests across position sizing, adaptive account architecture, cent accounts, risk reconciliation, and advanced market-structure sizing passed.
2. **Minimum lots could violate broker volume increments.** The fallback used `min_lot` without aligning it to `lot_step`. It now computes the smallest step-aligned executable size and subjects that size to the same risk guard. The cent-account volume-step regression passes.
3. **ArcadeFX API build modified tracked metadata.** The build script overwrote `backend/src/buildInfo.ts` with transient build data and did not restore it on failure. It now saves and restores the original bytes in `finally`. A before/after SHA-256 check confirmed the tracked file stayed unchanged when the bundler failed in this environment.
4. **Download test was line-ending dependent.** The signed-link expiry assertion now accepts either LF or CRLF. All three protected-download policy tests pass.

## Unresolved test findings

- The 20-trade validation harness still uses EURUSD/GBPUSD/ USDJPY scenarios despite the current two-symbol allowlist. Its integrated validation test fails safely at the allowlist. Do not bypass the production guard to make the stale fixture pass.
- The final Python run had 67 failures across multiple areas. See [TEST_RESULTS.md](TEST_RESULTS.md) for the command and scope. These have not been represented as fixed.
- The API bundle build remains blocked by the execution environment's filesystem access error after TypeScript compilation.
- Signature-verification tests need the declared `cryptography` package installed in the local virtual environment.

