# ArcadeFX — Autonomous Agent Development & Deployment Policy

All autonomous agents (Google Antigravity, Gemini, Codex, Claude Code) operating on this repository must enforce the following lifecycle protocol.

## 1. Development Lifecycle
Every task must progress through the mandatory 7 stages:
1. `TASK IMPLEMENTATION` — Targeted, non-destructive code edits preserving backend integrations.
2. `CODE REVIEW` — Audit changes, verify type definitions and verify secret sanitization.
3. `VALIDATION` — Run relevant test suites (`npm test`, `npm run test:backend`).
4. `PRODUCTION BUILD` — Run `npm run build` ensuring exit code 0.
5. `VERCEL DEPLOYMENT` — Execute `npx vercel --prod --yes`.
6. `PRODUCTION VERIFICATION` — Perform HTTP status and checksum checks against `https://arcadefx.live`.
7. `DEPLOYMENT REPORT` — Provide a structured summary with verification results.

## 2. Protected Systems
- **MT5 Socket Bridge**: Port `5555` (TCP loopback)
- **Agent IPC Switchboard**: Port `5556` (Local IPC)
- **Risk Guardian Backend**: Keep calculations and APIs intact (`/api/v1/risk/*`).
- **Release Manifests**: Vercel Blob releases must maintain SHA-256 integrity.

## 3. Deployment CLI
- **Production Command**: `npx vercel --prod --yes`
- **Configuration**: Linked via `.vercel/project.json` (Project: `arcadefx`, Team: `team_81CHLUekjHdanepwwPTL3WKh`).
- If unauthenticated, notify operator to execute `vercel login` or set `VERCEL_TOKEN`.
