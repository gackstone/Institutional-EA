# Rule: Automated Build and Vercel Deployment Lifecycle

## Purpose
Enforces the mandatory 7-stage release workflow for all software modifications on ArcadeFX.

## Rule Definitions
1. Never consider a frontend or backend task complete without running the full production build:
   ```powershell
   npm run build
   ```
2. Following a successful build, initiate automated deployment to production:
   ```powershell
   npx vercel --prod --yes
   ```
3. Always verify the live status of the deployment against `https://arcadefx.live`.
4. If authentication fails (`Logged out`), provide the exact command for the user to authenticate (`npx vercel login` or setting `VERCEL_TOKEN` in `.env.local`).
5. Never disrupt the MT5 bridge socket loopback (ports 5555 / 5556) or Risk Guardian risk management endpoints.
