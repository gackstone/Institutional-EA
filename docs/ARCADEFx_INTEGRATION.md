# ArcadeFX Integration and Deployment

## Architecture audit

Institutional EA is a Vite/React application in `apps/web` with a custom client router and an existing Supabase Auth/payment/subscription service. Its production web build is configured independently in `apps/web/vercel.json`.

ArcadeFX is a separate React/Vite PWA with React Router, a TypeScript/Express backend bundled for Vercel serverless functions, an MT5 bridge and agent, and its own Supabase data-access assumptions. It has multiple user-facing product areas (bot management, journaling, performance, risk, charts, market intelligence, and account settings). Its Vercel configuration expects the ArcadeFX project root and must not replace the Institutional EA project configuration.

Both checked-in browser clients target Supabase project `itnxilvehaeokxvauujk`. The applications use the same Supabase Auth identity provider, but keep separate browser session storage on separate origins; this integration does not transfer auth tokens between domains. Their database contracts are not currently compatible: Institutional EA defines `profiles`, `plans`, and `subscriptions` around UUID Auth identities and its payments; ArcadeFX historical migrations define a separate `users`/`user_profiles` identity model and different `plans` and `subscriptions` columns. The only safe shared identity is `auth.users.id`; matching people by email or copying identity rows is not part of this integration.

## Integration delivered

- The complete tracked ArcadeFX application source is vendored under `apps/arcadefx`, preserving its separate frontend, API, backend, bridge, agent, SQL history, static assets, and package lockfiles.
- Local secrets, Vercel linkage metadata, ignored databases, dependency folders, generated build directories, logs, and local downloads were excluded.
- The Institutional EA desktop and mobile header CTA now says **ArcadeFX** and links to `https://portal.arcadefx.live` in a new tab. The `/downloads` route and its platform downloads remain intact.
- ArcadeFX backend CORS allows the new portal origin while preserving existing production origins. Billing return defaults and portal-specific support instructions use the portal hostname. Password recovery already derives its redirect from the current origin.
- ArcadeFX's own Vercel config remains isolated. Configure its Vercel project root as `apps/arcadefx`; the Institutional EA Vercel project must keep its current root/configuration.

## Database and identity safety

No ArcadeFX historical migration was replayed or copied into the Institutional EA migration history. Several of those migrations are not safe to apply to the shared project as written: `CREATE TABLE IF NOT EXISTS` would silently leave Institutional EA's incompatible `plans` and `subscriptions` structures in place, while ArcadeFX routes still expect its own columns; its `public.users` identity mirror and auth trigger also conflict with Institutional EA's `public.profiles` trigger and role model. A successful build cannot validate production schema state.

Before production ArcadeFX database workflows can be enabled on the shared project, inspect the live schema and migration ledger, map ArcadeFX records to `auth.users.id` without email-based account linking, and implement a reviewed additive compatibility migration plus the corresponding data-access changes. Preserve payments, subscriptions, users, RLS, and historical data. Do not run the original ArcadeFX migration chain or its `.down.sql` file against production. No new SQL migration is included because the live database schema and historical ArcadeFX records have not been provided for a safe compatibility design.

## Required external deployment settings

1. Create or select a Vercel project for ArcadeFX and set its Root Directory to `apps/arcadefx`. Keep the root `buildCommand`, `installCommand`, rewrites, and output settings in `apps/arcadefx/vercel.json`.
2. Add `portal.arcadefx.live` to that Vercel project's Domains and use the exact DNS record Vercel displays for the project. DNS ownership and Vercel project assignment were not changed from this checkout.
3. Configure the ArcadeFX Vercel environment for Production, Preview, and Development as appropriate. Start from `apps/arcadefx/frontend/.env.example` and `apps/arcadefx/backend/.env.example`. Set `VITE_PUBLIC_SITE_URL`, `FRONTEND_URL`, `PUBLIC_SITE_URL`, and `APP_DOMAIN` to `https://portal.arcadefx.live` / `portal.arcadefx.live` as indicated. Set browser Supabase values to the approved publishable/anon key only. Keep service-role keys, JWT/HMAC secrets, database URLs, Stripe/webhook/provider secrets, Vercel Blob token, admin bootstrap secret, and VAPID private keys server-side. MT5 companion release metadata resolves from a local `downloads` manifest or Vercel Blob; the local release directory is intentionally not part of this repository copy. Configure `BLOB_READ_WRITE_TOKEN` and upload the release metadata/assets before expecting the release endpoint to return a download.
4. In Supabase Auth URL Configuration, set the production Site URL to `https://portal.arcadefx.live` and allow the portal origin (including the password recovery redirect at `/reset-password`). Preserve existing Institutional EA URLs and its current primary domain. ArcadeFX currently redirects password recovery to `window.location.origin`; it does not implement a separate `/auth/callback` route.
5. Configure the backend `FRONTEND_URL` and any billing/provider callbacks to the portal origin. Keep public billing disabled unless separately approved by the existing `PUBLIC_SUBSCRIPTIONS` policy.
6. Resolve the database contract described above before enabling authenticated ArcadeFX data workflows against the shared database.

## Verification

- `npm run build:web` — passed for Institutional EA.
- `npm run test:all` — passed for Institutional EA, including the protected download policy tests.
- `apps/arcadefx/frontend`: `npm run build` — passed (TypeScript and Vite production build; PWA assets generated). Vite reports the main JavaScript chunk is about 1.57 MB minified.
- `apps/arcadefx/backend`: `node node_modules/typescript/bin/tsc --noEmit` — passed.
- `apps/arcadefx/bridge`: `python bridge/test_bridge.py` — 20 tests passed after directing test runtime files into the workspace and clearing local URL overrides. The Authenticode test now checks that status booleans match the verifier result instead of assuming the machine's Python executable is signed.
- `apps/arcadefx/agent`: `python agent/test_agent.py` — 18 tests passed.
- ArcadeFX `scripts/secret-scan.js` — scanned 448 files and reported no secrets.
- `apps/arcadefx/frontend`: the auth and docked-sidebar contract checks passed. The other sidebar contract script is stale against the current capsule sidebar and reports 11 expectation failures.
- ArcadeFX backend Jest suite — passed: 15 suites, 177 tests. The MT5 release-route tests now install a temporary fixture manifest and restore/remove it afterward, so they test route behavior without depending on a live Blob release or credentials.
- The ArcadeFX aggregate build reached a sandbox path-resolution failure in its API bundler (`esbuild` could not traverse above the writable repository root). Its frontend production build and backend TypeScript validation passed independently. Run the aggregate build from the normal CI/Vercel checkout to confirm the API bundle.

These checks validate source and local builds only. They do not verify production credentials, Supabase Auth allowlists, live database migrations, DNS, Vercel deployment, or the deployed portal.
