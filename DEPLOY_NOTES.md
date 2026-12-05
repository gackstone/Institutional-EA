# ArcadeFX production database configuration

The prior production health response reported `databasePersistent: false` and an unreachable database. Auth verification hardening does not correct a missing or mismatched database connection.

Before relying on authenticated dashboard APIs, check the ArcadeFX production deployment settings:

1. Set `DATABASE_URL` or `SUPABASE_DB_URL` to the database connection for the same Supabase project used by ArcadeFX Auth.
2. Confirm `SUPABASE_URL` and the public Auth key refer to that same project.
3. Keep service-role credentials server-side. Configure `SUPABASE_SERVICE_ROLE_KEY` only where a server feature requires privileged Supabase access.
4. Redeploy the production app and verify `/api/health` reports a reachable, persistent database and a successful database query.

Do not copy credential values into source control. No production values are included here.
