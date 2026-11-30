# Android companion synchronization deployment and verification

## What this change requires

The update is backward compatible: existing pairing, account scoping, read-only GET/SSE enforcement, Android secure token storage, and the current Supabase telemetry row remain in place. Pending orders use the already-existing `orders_json` field. No database migration is required.

## Build and release sequence

1. Update the Windows Companion package from the repository revision. Confirm the local Control Service is running and that `/api/mobile-sync/cloud-bundle` returns a complete snapshot including `orders` and `positions`.
2. Pair the Android app using the existing pairing flow. In cloud mode, confirm the Windows publisher heartbeat advances and the snapshot's sequence number increases. In LAN mode, confirm the authenticated read-only `/api/mobile/v1/orders` endpoint and `/api/mobile/v1/events` stream are reachable.
3. Build and install the Android package from `apps/mobile` using the project's normal Expo/EAS release process. Confirm Overview positions and the Trade screen pending-order section refresh after a snapshot.
4. On a demo account, compare Windows and Android using the same account and snapshot time: balance/equity/currency, every position ticket and volume, every pending order ticket/type/volume/price, and the total closed-trade count. Open/modify/close a demo position and verify current-state changes and closed-history appearance.
5. Disconnect Android briefly and reconnect; verify cached data is marked stale until a current snapshot arrives. Confirm attempts to use trade controls remain blocked by the existing server/client read-only rules.

## Operational notes

- First MT5 synchronization imports all history available from the broker terminal; the initial import may take longer on accounts with extensive history. Subsequent imports overlap the last day and rely on idempotent deal-ticket upserts.
- The cloud route remains snapshot-based. Changes become visible on the existing publisher/polling cadence; no Supabase Edge Function or schema deployment is needed for the additive `orders` field because the deployed function already reads and writes `orders_json`.
- Validate the production Edge Function and RLS policies with the deployment's existing checks before release. This workspace run could not inspect a live Supabase deployment or paired mobile device.
