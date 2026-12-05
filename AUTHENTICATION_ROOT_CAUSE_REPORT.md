# Authentication Root Cause Report

## Current registration route finding

The current portal router did not map `/register` to the existing signup page. It mapped `/auth/sign-up` and sent every unmatched path to the landing page. Vercel's SPA rewrite already serves `index.html` for direct paths, so this was an application route mapping defect rather than a missing Vercel rewrite. `/register` now renders the same `SignUpPage` as `/auth/sign-up`, preserving its existing validation, Supabase signup, verification, and `next` handling.

The live browser tab could not be inspected through the available browser debugging connection, and Vercel deployment settings/logs were not available from this repository. Therefore the reported blank/flickering rendering itself, live bundle errors, and current production environment values remain unverified. The route defect explains why the requested registration interface was not selected by this app version; it does not establish a live runtime exception.

## Previously corrected Vite configuration finding

The web frontend reads build-time settings from Vite. An earlier client implementation accessed settings by a runtime variable name (`import.meta.env[key]`). Vite's production replacement is designed around statically named properties such as `import.meta.env.VITE_SUPABASE_URL`; dynamic lookup can survive the build without the intended values and make the app report that Supabase is not configured. The current client uses statically named properties. The production build completes and embeds the configured local production URL, public key, and site URL.

The web configuration also validates that the URL belongs to the Institutional EA Supabase project and that the key is a public publishable/anon key. Missing settings and invalid settings produce a specific diagnostic. `VITE_PUBLIC_SITE_URL` is optional now; absent it, callbacks use the current browser origin.

The repository does not include Vercel's account-level project settings or deployment environment. Therefore I cannot confirm whether the live deployment currently uses the right project, branch, root directory, or environment values, nor claim that live sign-up/login succeeded. The local ignored `apps/web/.env.production` contains all three public Vite settings and a production build embeds them; values are intentionally omitted here. Check the Vercel project configuration below to establish its live deployment state.

## Authentication architecture comparison

| Area | Windows desktop | Web PWA |
|---|---|---|
| Registration and login | Electron cloud auth manager calls Supabase GoTrue `/auth/v1/signup` and `/auth/v1/token?grant_type=password`. | `supabaseAuth` calls the same Supabase GoTrue endpoints. |
| Identity provider | Supabase, configured into the desktop build through public config. | Supabase, from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. |
| Account identity | Supabase user UUID; profile, subscription, payment and device data are fetched with that UUID. | Supabase user UUID; profile, subscription, payment and device data are fetched with that UUID. |
| Session | Desktop session is stored encrypted by the companion and refreshed through Supabase. System-browser login can return the session over a validated loopback/custom-protocol callback. | Session is stored in local or session storage according to “remember me”; the app refreshes near-expiry sessions through Supabase. |
| Verification and recovery | Signup and recovery emails redirect to the configured web portal; desktop also supports resend verification. | Signup/resend use the auth callback. Recovery now has a callback and a password update screen. |

The code indicates both applications are intended to share accounts, not use local-only Windows accounts. They share user records when the packaged Windows public config and Vercel build point to the same Supabase project. Existing data is keyed by Supabase user IDs; no migration or user duplication was performed.

## Code changes

- `apps/web/vite.config.ts`: pin Vite `envDir` to the web app directory so monorepo-root invocation still loads the web app's environment files.
- `apps/web/src/lib/supabaseClient.ts`: report missing required settings together; make the site URL optional with current-origin fallback; add authenticated password update support.
- `apps/web/src/pages/AuthPages.tsx` and `apps/web/src/App.tsx`: route recovery links to a password reset form and update passwords through Supabase Auth.
- No service-role key is used in browser code. No payment, trading, subscription, user, or database records were changed.

## Production environment variable names

Set these as **Production** environment variables in the Vercel project that deploys the PWA:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Optional:

- `VITE_PUBLIC_SITE_URL` — set to `https://portal.arcadefx.live` if email callbacks should always return to the portal. If omitted, callbacks use the active host.

Only the public publishable/anon key belongs in a Vite variable. Never set `SUPABASE_SERVICE_ROLE_KEY`, database passwords, or JWT signing secrets as `VITE_*` values.

## Vercel settings to verify

- Git repository: `gackstone/Institutional-EA` (the configured `origin`).
- Production branch: `main`.
- Root Directory: `apps/web` (the repository contains the Vercel config and app package there).
- Framework: Vite.
- Build command: `npm run build`.
- Output directory: `dist`.
- The three public settings above must be assigned to the Production environment and trigger a fresh deployment after changes.

This repository cannot reveal the Vercel project name/ID, actual Root Directory, configured variables, or deployment history. Confirm those in the Vercel dashboard. No secrets were read into this report.

## Supabase settings to verify

Set the Supabase Auth Site URL to `https://portal.arcadefx.live`, and allow these redirect patterns:

- `https://arcadefx.live/**`
- `https://www.arcadefx.live/**`
- `https://portal.arcadefx.live/**`

The app callback path is `/auth/callback`; password recovery then routes to `/auth/reset-password`. Ensure all three domains serve the same PWA build and preserve the callback path and URL fragment. The Windows system-browser flow additionally needs the documented localhost loopback redirect to remain allowed if that flow is enabled.

The Supabase dashboard was not available from this checkout, so its live Site URL and redirect allowlist remain unverified.

## Verification performed

- `npm run build:web` — passed (TypeScript check and Vite production build).
- `npm test --workspace=companion` — passed (54 tests, including desktop Supabase session encryption and auth security checks).
- Checked the generated bundle against the local production settings without displaying their values — all three were embedded.
- Reviewed signup, password login, email callback, session refresh/storage, logout, subscription fetch, and Windows auth calls in source.
- Did not create users, send email, exercise real credentials, run production-domain browser flows, or inspect the Vercel/Supabase dashboards. Live registration, confirmation, login, password reset, cross-domain redirects, protected-route behavior, and subscription entitlements still require production-account/browser verification.

## Deployment

Push the code to `origin` on `main` to trigger the production deployment, then confirm the Vercel deployment uses the settings above. Complete the Supabase redirect configuration and run a controlled end-to-end auth check with a test account. A successful build alone does not establish successful production authentication.
