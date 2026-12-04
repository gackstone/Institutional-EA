# ArcadeFX — AI Engineering & Automated Vercel Deployment Protocol

This document defines the mandatory development lifecycle, engineering standards, and deployment workflows for all AI coding agents working on the ArcadeFX codebase.

---

## 1. Project Overview & Environments
- **Project Directory**: `C:\Users\Gackstone_Baraka\Downloads\arcadefx`
- **Production URL**: `https://arcadefx.live`
- **Platform Stack**:
  - **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, Lucide Icons, Framer Motion
  - **API / Serverless**: Node.js/TypeScript Express backend bundled into Vercel Serverless Function (`api/index.js`)
  - **Storage / Database**: Supabase PostgreSQL & local SQLite fallback, Vercel Blob storage for desktop installers
  - **Bridge & Bot Subsystem**: Python Trading Engine, MQL5 Socket Bridge (Port 5555), IPC Switchboard (Port 5556)
- **Vercel Project ID**: `prj_RBUG7CPg3axjDIwCEYWhBbb05JdG` (`arcadefx` on team `team_81CHLUekjHdanepwwPTL3WKh`)

---

## 2. Mandatory 7-Stage Development Lifecycle
Every task modification must strictly follow this sequential 7-stage workflow before considering the work complete:

```
[STAGE 1: TASK IMPLEMENTATION]
            ↓
[STAGE 2: CODE REVIEW]
            ↓
[STAGE 3: VALIDATION]
            ↓
[STAGE 4: PRODUCTION BUILD]
            ↓
[STAGE 5: VERCEL DEPLOYMENT]
            ↓
[STAGE 6: PRODUCTION VERIFICATION]
            ↓
[STAGE 7: DEPLOYMENT REPORT]
```

### Stage 1: Task Implementation
- Adhere strictly to the ArcadeFX design system (dark/light theme tokens, typography, rounded corners, spacing).
- Never break or delete existing underlying services (Risk Guardian backend, MT5 Bridge server, Python Trading Engine, Telegram integration).
- Never introduce fabricated or placeholder data; always query real backend APIs and database tables.

### Stage 2: Code Review
- Perform an automated or manual diff review of all modified files.
- Ensure no hardcoded secrets, API keys, or database credentials are committed.
- Verify TypeScript types, import paths, and error handling boundaries.

### Stage 3: Validation
- Run test suites and static analysis:
  ```powershell
  npm run test:backend
  ```
- Ensure zero regression on API contracts and component props.

### Stage 4: Production Build
- Execute the full automated production build:
  ```powershell
  npm run build
  ```
- This sequentially executes:
  1. `scripts/build-api-bundle.js` (Compiles API bundle to `api/index.js`)
  2. `backend build` (Compiles TypeScript backend to `backend/dist`)
  3. `frontend build` (Vite compiles React application to `frontend/dist`)
- **Requirement**: Must terminate with exit code `0`. Any compile error or type error must be resolved immediately before proceeding to deployment.

### Stage 5: Vercel Production Deployment
- Deploy the production build to Vercel via CLI:
  ```powershell
  npx vercel --prod --yes
  ```
- If running in an automated pipeline or headless environment with `VERCEL_TOKEN`:
  ```powershell
  $env:VERCEL_TOKEN="<token>"
  npx vercel --prod --yes
  ```
- If authentication is required, report the exact status and guide the operator to run `vercel login` or configure `VERCEL_TOKEN`.

### Stage 6: Production Verification
- Verify the deployed production endpoints against `https://arcadefx.live`:
  1. Main Application: `GET https://arcadefx.live` (Expect HTTP 200)
  2. Health Check: `GET https://arcadefx.live/health` or `/api/health`
  3. MT5 Releases API: `GET https://arcadefx.live/api/downloads/mt5-companion`
  4. Verify critical routes: `/dashboard`, `/bridge`, `/bot`
- Validate that headers and SSL certificates resolve correctly.

### Stage 7: Deployment Report
- Output a comprehensive deployment summary to the user:
  - Commit / changes applied
  - Build status and artifacts produced
  - Vercel production deployment URL
  - Verification test results
  - Next steps or operator action items

---

## 3. Subsystem Architecture & Port Allocations
- **MQL5 EA Bridge**: TCP Port `5555` on `127.0.0.1`
- **Agent IPC Switchboard**: Port `5556` on `127.0.0.1`
- **Cloud API Gateway**: HTTPS/WSS Port `443`
- Do not reassign or conflict with these reserved ports.

---

## 4. Preservation Invariants
1. **Risk Guardian**: The underlying calculation engine, limit evaluators, API endpoints (`/risk/*`), and database records must remain fully functional even when navigation shortcuts change.
2. **MT5 Companion Installer**: Installers distributed via Vercel Blob (`/api/downloads/mt5-companion`) must match their verified SHA-256 hashes bit-for-bit.
3. **Authentication**: All user sessions must retain Supabase JWT / custom session token compatibility.
