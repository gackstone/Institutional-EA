# Authentication Root Cause Report

## Observed production state

The production health endpoint reports `databaseConnection: unreachable`, `databasePersistent: false`, `databaseProvider: postgresql`, `supabaseConfigured: true`, and `supabaseServiceRoleConfigured: false`. A bearer-authenticated API request was not available for direct token-level verification, and production request logs are not accessible from this workspace.

## Root cause supported by the code and health response

Production database startup requires `DATABASE_URL` or `SUPABASE_DB_URL`; it fails closed when neither is configured and intentionally does not use ephemeral storage. Supabase token verification can succeed using the configured public Auth key, but `AuthService.verifyTokenDetailed` then synchronizes the verified identity into the application database. A failure there is classified as `DB_SYNC_FAILED`, which the shared auth middleware correctly reports as 503 to avoid signing out a valid user. The health response proves the database is currently unavailable; it does not distinguish an absent URL from a rejected URL or an unavailable database host. The exact credential/network failure needs the production environment settings or server logs.

Configure the correct persistent production Postgres connection in Vercel as `DATABASE_URL` or `SUPABASE_DB_URL`, scoped to Production, then redeploy. Do not point this variable at a different Supabase project than the project used for the SQL setup. The live health response should report persistent PostgreSQL and a successful real query before authenticated account features are considered restored. `SUPABASE_SERVICE_ROLE_KEY` is also absent in production diagnostics; configure it from the intended project if server-side admin operations require it, but it is separate from the database URL required for user sync.

## Status handling

Missing/invalid/expired credentials remain 401, role failures remain 403, known transient Supabase or database failures remain 503, and unexpected verifier exceptions now return a generic 500 with a request ID. No authentication bypass or automatic logout behavior was introduced.
