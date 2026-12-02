# Direct USDT TRC20 Payment Deployment

The authenticated checkout lives in the Institutional EA web app (`apps/web`) and its existing Supabase project. The separate static landing page sends customers to `https://arcadefx.live/account/subscription`; it no longer creates orders or verifies transactions in the browser. The production deployment was inspected and this URL currently returns a Vercel 404: the `arcadefx.live` Vercel project is connected to the separate static landing-page repository, not this React app. The code is ready for deployment, but customers cannot use the portal until the app is deployed and routed under that domain (or a confirmed portal domain is configured and the CTA is updated).

## Deploy

1. Confirm the production web app serves the SPA route `/account/subscription` and that `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_PUBLIC_SITE_URL` point to the production app. These are the existing public app settings. Do not add the service role key to frontend settings.
2. Review and apply both `supabase/migrations/20261202000006_direct_trc20_invoices.sql` and `supabase/migrations/20261202000007_payment_invoice_snapshots.sql` to the Institutional EA Supabase project, in order.
3. Deploy the authenticated Edge Functions: `create-payment-invoice`, `submit-payment-invoice`, and the updated `admin-review-payment`. All require a valid Supabase user JWT; administrator review also checks the server-side profile role.
4. Configure Vercel to serve the React app's `/account/subscription` route under the public domain, or provide a confirmed portal hostname and update the CTA. The current static landing-page Vercel project cannot serve the React app route. Then deploy the web app and landing page changes and verify sign-in, refresh, and the portal link on production.
5. In Supabase, verify the fixed receiving address and the plan price/duration before accepting transfers. The application uses the existing $50 USD / 30-day plan and requests 50 USDT for the TRC20 transfer.

## Operation

The checkout needs no Binance API key, TronGrid key, PayHero credential, or blockchain API credential. A QR image already bundled with the web app encodes the fixed receiving address only; customers must confirm the displayed invoice amount and TRON (TRC20) network before sending. The browser does not verify blockchain transfers. Administrators manually inspect the transaction on TRONSCAN and record their checklist and notes before the backend can approve it.

The invoice table is readable by its owner and administrators only. Invoice creation, payment submission, and final review are server-side operations. Invoice email, amount, duration, receiving address, and USDT token contract are snapshotted from trusted account/plan data or fixed TRC20 configuration. The review RPC serializes approval, validates the submitted invoice details, activates or extends subscription access in the same transaction, and appends an audit record. Administrators must complete the on-chain checklist and record notes before approval. Existing payment and subscription rows are retained. The old direct insert policy is removed; pending legacy submissions without an invoice need administrator reconciliation before using the new review queue.

Keep the Windows installer bucket private. Existing entitlement checks still determine access; pending payments do not grant download access. PayHero and card options remain unavailable on the public pricing page.

## Rollback

Revert the web and landing-page deployment if needed. Keep the additive invoice tables and invoice/payment/audit records; do not drop them as part of a routine rollback. Re-enable legacy direct payment writes only after a separate security review.
