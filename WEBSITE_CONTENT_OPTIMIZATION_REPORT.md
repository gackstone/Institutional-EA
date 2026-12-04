# Website Content Optimization Report

## Audit scope

Inspected the PWA route map, navigation, page components, visible labels, messages, form instructions, and landing-page content panels.

Routes and surfaces reviewed:

- / — home, platform/features, architecture, six documentation tabs, download and platform availability cards.
- /pricing — monthly and annual plan selection, payment methods, invoice workflow, and payment notes.
- /docs — setup and architecture guide.
- /auth and /auth/sign-in — sign-in, including the desktop sign-in return path.
- /auth/sign-up — registration and required terms acceptance.
- /auth/forgot-password, /auth/verify-email, /auth/reset-password, /auth/callback — recovery, verification, and callback states.
- /account and /account/subscription — subscription summary, invoice/payment form, payment history, and Windows devices.
- /admin — protected payment, subscription, device, and audit tabs. Source copy was reviewed; an administrator account was not available to open the protected view.
- /legal/terms, /legal/privacy, /legal/risk-disclosure, and /contact.
- Shared header, mobile menu, and footer.

The site does not expose separate web pages for trading controls, open positions, or trade history. Those functions belong to the Windows companion; the Android companion is described as read-only.

## Pages and components modified

- apps/web/src/pages/LandingPage.tsx
- apps/web/src/pages/PricingPage.tsx
- apps/web/src/pages/LegalAndDocsPages.tsx
- apps/web/src/pages/AuthPages.tsx
- apps/web/src/pages/AccountSubscriptionPage.tsx
- apps/web/src/pages/AdminDashboardPage.tsx
- apps/web/src/components/SiteLayout.tsx

Routes, payment/authentication providers, prices, API calls, business logic, subscription behavior, database schemas, and trading controls were not changed.

## Main content improvements

- Replaced implementation-heavy marketing copy and repeated feature claims with short explanations of MT5 connection, automated trading, risk controls, activity monitoring, account sync, and the Windows/Android roles.
- Shortened the architecture panel and its mock status labels while keeping the local MT5/engine path and cloud account purpose clear.
- Simplified the home-page documentation tabs and quick setup. Retained the demo-mode recommendation and the daily-loss metric limitation.
- Made pricing and payment steps easier to scan. Kept monthly and annual plan prices, supported USDT TRC20 payment, manual verification, invoice-first guidance, and irreversible-transfer warnings.
- Simplified sign-in, registration, verification, recovery, account, payment, and support wording.
- Tightened legal and privacy language while retaining the key service scope, price and duration, payment conditions, data categories, trading risks, and user responsibilities.
- Shortened admin headings and status text. Kept the full on-chain verification checklist and required review notes because they are necessary for safe payment approval.
- Aligned the shared header/footer terminology with “Institutional EA, powered by Arcade FX.”

## Information intentionally retained

- MT5 and Windows setup requirements, bridge setup, and local/cloud separation.
- Demo-mode guidance and the warning that configured risk does not guarantee fills or limit losses.
- The limitation that the daily-loss display does not itself stop new trades.
- Monthly ($50 USD / 30 days) and annual ($300 USD / 365 days) plan details.
- USDT on TRON (TRC20), invoice amount/address, transaction ID submission, manual review, and irreversible-transfer warnings.
- Admin checks for transaction status, network, token, recipient, amount, duplicate TXID, and invoice/account match.
- The 72-hour offline entitlement cache detail and the read-only Android limitation.

## Verification

- npm run build:web — passed (TypeScript check and Vite production build).
- git diff --check — passed before final report creation.
- Checked the route switch and responsive Tailwind breakpoints in the components.
- Tried the production URL with the available page reader; the URL was inaccessible. The browser automation initialization timed out, so I could not inspect rendered pages at desktop or mobile sizes, click through links, or test authenticated payment/admin interactions.

## Outstanding checks

- Review the deployed site at desktop and mobile sizes after the Vercel deployment.
- Click through each public route, navigation anchor, plan selection, and auth link in a browser.
- Use an authorized test account to verify account, payment, device, and admin states. No access controls were bypassed.

No live-site or visual-test success is claimed.
