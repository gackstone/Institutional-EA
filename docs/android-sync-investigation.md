# Android companion sync investigation

## Data flow

- MT5 account, positions, symbols and candles enter `MT5SyncService` in `companion/service/mt5/sync_service.py`. It publishes snapshots on the local event bus and records balance/equity snapshots through the repository during sync.
- The Windows UI obtains its data through the authenticated desktop control API and SSE in `companion/service/api/server.py` (notably `/api/status`, `/api/mt5/snapshot`, `/api/trades/history`, `/api/market/candles`, `/api/analytics/equity`, and `/api/events`). Chart drawings come from the chart drawings service.
- Android has two distinct routes in `apps/mobile/src/services/MobileSyncClient.ts`: LAN pairing calls the read-only `/api/mobile/v1/*` API and SSE hosted by `companion/service/mobile/sync_server.py`; cloud pairing calls Supabase `mobile-sync` GET, receiving a relay snapshot last published by Windows Companion. The cloud route is not the Windows localhost API or its SSE stream. Windows publishes cloud telemetry through `supabase/functions/mobile-sync/index.ts`.
- The app root `apps/mobile/src/App.tsx` fetches account/status/stats/positions/history/equity and selected chart candles/drawings. LAN snapshot SSE updates core account data; cloud mode refetches the cloud bundle after SSE events. The app also fetches on foreground and on explicit refresh.

## Hardcoded values, fixtures and cache

- No production screen seeds the reported balance, equity, profit or trade count. `apps/mobile/src/App.tsx` starts telemetry state as null/empty. The large recorded telemetry fixture is in `apps/mobile/src/__tests__/mobileDataLayer.test.ts`, not imported by the app.
- `MobileSyncClient.ts` has fallback universe symbol labels (XAUUSD, USDJPY, BTCUSD with null prices) for a missing server symbol list and version labels for older cloud payloads. These are presentation/compatibility defaults, not account data.
- `OfflineCache.ts` persists a telemetry snapshot in AsyncStorage. App startup restores it and marks it as cache; the overview can show cached values during reconnection. Cache scope uses device ID, masked account (when known) and schema version, but startup validates only the stored device ID/schema because the current account is not known until a fresh request.
- Cloud client caches a successful bundle in memory for 3.5 seconds. LAN/server readings are generated from the local MT5 sync service.

## Connection and authentication

- Android does not discover a companion automatically. Pairing credentials saved in secure storage select either a LAN host/port and per-device read-only token, or a cloud URL and cloud device token. The cloud route uses the paired companion device ID in the backend lookup; LAN uses the explicitly paired LAN endpoint. The two tokens are separate from the desktop session token.
- LAN mobile sync is opt-in and read-only. Its bind host is configured by desktop service and the phone must be able to reach that host/port on the same network. Cloud pairing relies on Windows Companion publishing telemetry to Supabase.
- The repository cannot identify which host/account the user's installed Android app is paired to, whether that paired Windows instance is still publishing, or which Supabase snapshot it currently returns. Those runtime facts are needed to distinguish a wrong pairing from a stale cloud publisher.

## Payload differences and observed symptoms

- Windows desktop endpoints return raw engine/MT5 shapes; mobile v1 normalizes them to typed status/account/stats/position/trade/candle/drawing/equity payloads. Cloud GET returns the same mobile bundle schema from the latest telemetry row. Mobile positions include `sl` and `tp`, but the server maps missing/zero values to null; the UI correctly displays those as a dash. This indicates the source position or cloud snapshot lacks a positive SL/TP, rather than a mobile display constant.
- Bot status is derived from the engine state and MT5 status. Cloud status can be old if the publisher stops; the cloud response `updatedAt` is the relay publish time, while heartbeat in status comes from MT5 sync. A stale cloud relay can therefore show an older stopped state/account.
- Equity history reads persisted `balance_snapshots` (up to 500 rows). An empty range means the Windows service has not stored points in that range/database, and the Android curve has no data to draw. LAN and cloud both depend on these stored rows.
- Mobile chart history and drawings are requested for the selected symbol/timeframe. LAN SSE currently sends a full status/account/positions/symbols snapshot, not continuous candle/drawing events. Cloud carries chart bundles from Windows publishing; it is not Windows' chart SSE feed. Android's selected symbol/timeframe trigger separate read-only requests.
- Cloud trades are sourced from the Windows telemetry bundle, which filters to closed deals. LAN trade history is sourced from the local repository and also filters closed trades. A separate/old cloud publisher or account can explain the reported historical totals.

## Root-cause assessment

1. The specific mismatched numbers cannot be conclusively attributed from source alone because they depend on the Android device's saved pairing and the live cloud publisher state. Cloud mode is a relay keyed by user and companion device, so an incorrect pairing or stale publisher can provide an internally consistent but different account snapshot.
2. The app can display restored cached telemetry while it reconnects. It marks that state as cached, but those values can still be mistaken for live if the connection banner is overlooked.
3. The Android cloud route is not a direct consumer of the Windows REST/SSE endpoints; it depends on Windows cloud publishing cadence and relay freshness. That is a material difference from the desktop's local live feed.
4. SL/TP dashes correspond to zero/missing stop values from the published position, and empty equity/chart states correspond to absent stored equity points or unavailable candle/drawing data. The mobile client does not invent these values.

## Fields

The Windows UI's local API schema differs structurally from the mobile sync schema. Mobile status/account/stats/positions/trades/symbols/candles/drawings/equity fields are supplied by both LAN and cloud paths; the mobile client normalizes older cloud fields. Android additionally consumes mobile-only `readOnlyEnforced`, `accountMasked`, `canonicalSymbol`, `ownership`, `drawingsByKey`, and `equityPoints`; Windows desktop uses raw `engine` and `mt5` snapshots and its own chart services. The desktop local `/api/events` stream and mobile `/api/mobile/v1/events` stream are separate endpoints and payload envelopes.

## Runtime information still needed

To prove which live cause produced the exact numbers in the report, inspect a redacted Android pairing mode/companion name/device ID, the associated cloud snapshot's companion name and `updatedAt`/sequence number (or LAN host and status), and whether the Windows app's cloud publisher is running. Never share pairing tokens, account passwords or full account numbers.

## Implemented follow-up

- Removed production fallbacks that could invent a symbol, broker suffix, position ticket/volume, or closed-trade ticket when cloud telemetry omitted those fields. Invalid position rows now fail the snapshot parse, and an empty symbol list remains empty.
- The Android live LAN snapshot handler now refreshes the selected symbol/timeframe's candles and overlays plus persisted equity history. Cached/offline/stale data is visually dimmed and the connection banner always shows a last-updated time when one is available.
- Cloud polling no longer substitutes the phone's current time when the publisher omitted its timestamp; missing producer time remains unknown/stale.
- Added an Android data-layer regression test for malformed positions/no invented symbols, and a local API parity test covering status, balance, equity, positions, SL/TP and the initial SSE snapshot.
