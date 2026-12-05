# Account Management API Repair Report

## Findings

- Live `GET https://www.arcadefx.live/api/v1/demo-accounts` and `GET /api/v1/financial/wallets` return the API's JSON `ROUTE_NOT_FOUND` response. The API is being reached; this is not a frontend-only URL typo.
- Live `/api/health` identifies the active API build as commit `34da7bbe651ab6771d2de1ae1d8c69942864909e`, built `2026-11-26T08:32:51Z`. Workspace `main` is at `9aca2ba`, and the route implementation was introduced later in `c5a044a` (2026-12-05). Production is therefore serving an older build that predates these routes.
- Current source registers `/financial` and `/demo-accounts` at `/api/v1`, `/v1`, and `/api`. Current frontend calls `/api/v1` by default. Vercel rewrites API requests to the Express handler, and the live API's own catch-all returns the 404.

## Changes

- Added an authenticated, owner-scoped `GET /api/v1/demo-accounts/:id` endpoint.
- Added a direct 500 response for unexpected authentication verifier exceptions, preserving 401/503 distinctions for known outcomes.
- Improved virtual demo account loading errors, retry behavior, and duplicate-submit button state. Failed refreshes preserve prior account data and no longer display a false empty state.
- Corrected the active PWA install control so it invokes the captured browser prompt; removed the second competing prompt from the authenticated layout.
- Added live-route regression coverage for auth, account ownership, USD/KES wallet retrieval, and demo account details.

## Deployment action required

Push of reviewed `main` will provide the newer code to the configured deployment pipeline. Confirm that the new Vercel deployment's health response reports the pushed commit and that both routes stop returning `ROUTE_NOT_FOUND`. No manual production deployment was initiated from this workspace.
