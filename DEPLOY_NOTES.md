# ArcadeFX production deployment notes

## Required to restore authenticated API requests

The production `/api/health` check previously observed for this repository reported the API database as unreachable and non-persistent. The shared auth flow verifies a Supabase access token and then syncs the user record into the application database. That sync fails when the production PostgreSQL connection is unavailable, which is returned as HTTP 503 to preserve a valid Supabase session.

In the Vercel project serving `www.arcadefx.live`, open **Settings → Environment Variables** and verify that the **Production** environment has one of these server-only variables:

- `DATABASE_URL`, or
- `SUPABASE_DB_URL`

Set it to the persistent PostgreSQL connection string for the same Supabase project that issued the users' access tokens and where the existing ArcadeFX schema was installed. Use the provider's recommended pooler/direct connection configuration and TLS requirement. Do not paste the value into source control, build logs, browser settings, or this file. Do not reset the database or rerun migrations for this setting change.

Also confirm `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`) target that same project. The live health endpoint had reported Supabase Auth configured, so these values were not proven to be the cause of the current database-sync 503. `SUPABASE_SERVICE_ROLE_KEY` was reported absent; configure it from the same project only if server-side administrative Supabase features require it. It is separate from the Postgres connection required by the session-to-app-user sync.

Save the Production variables and trigger a new Vercel deployment from `main`. Verify `https://www.arcadefx.live/api/health` reports the deployed Git SHA, `databaseConnection: "healthy"`, `databasePersistent: true`, and `realQueryVerified: true`. Then check one authenticated dashboard request. A 401 means the presented token is missing, invalid, or expired; a 503 after healthy database checks should be correlated with the request ID in server logs and Supabase Auth availability.

## Routing and deployment verification

The frontend's default API base is same-origin `/api/v1`; Vercel's `/api/(.*)` rewrite dispatches to the Express serverless handler. After deploying, check `/api/health` and the configured project’s latest deployment SHA. No environment values should be committed.
