# Windows-to-Android synchronization audit (2026-11-30)

## Scope and architecture traced

This workspace contains both Windows Companion (`companion/`) and React Native Android (`apps/mobile/`), plus their shared contracts (`packages/data-contract/`) and Supabase schema/functions (`supabase/`). The Android app is an Expo React Native app, not a separate native/Kotlin repository.

The Windows app polls the local authenticated Control Service and subscribes to its local SSE feed in `companion/src/App.tsx`. `MT5SyncService` in `companion/service/mt5/sync_service.py` reads account, positions, orders, candles and (when connected through the Python MT5 API) closed deals. The companion cloud publisher calls `/api/mobile-sync/cloud-bundle` and publishes a snapshot through Electron's `cloudMobilePushSnapshot`; it repeats every 15 seconds. Supabase `mobile-sync` authorizes the per-device token, scopes the query by user and paired `companion_device_id`, and returns one current telemetry row. Android either calls the read-only LAN endpoints/SSE from `companion/service/mobile/sync_server.py` or polls the Supabase snapshot every five seconds. It stores the token in secure storage and telemetry in its offline cache.

## Confirmed incomplete paths

1. **Pending orders are omitted from the cloud bundle.** MT5 sync and the Windows dashboard retain `pending_orders`; the Supabase table and Edge Function have `orders_json`, but `MobileSyncManager.build_cloud_bundle()` does not return `orders`. Android has no pending-order contract, client getter or screen. This is an end-to-end missing path.
2. **History is truncated at multiple layers.** MT5 closed-deal import scans only the last 90 days and processes the last 250 close deals per sync. The local history API returns 250 records. The cloud bundle publishes only 150 records. Android cloud pagination only pages the array in that snapshot, so it cannot retrieve records outside those 150. The repository is the persistent source, but the sync path does not expose it completely.
3. **Trade records lose identity and some MT5 fields.** Closed deal records use the closing deal ticket as the row ticket and put position ID in `correlation_id`; mobile trade schema exposes neither `positionId` nor `orderId`, and omits commission, swap, net result breakdown and close reason. Open position payload omits commission and position identifier.
4. **The live cloud sequence resets on Windows app mount.** `cloudSyncSeqRef` starts at zero and increments locally. Supabase ignores incoming sequence numbers below the latest persisted value. After a Windows app restart, updates can be ignored until this in-memory counter catches the old value, leaving Android on a stale snapshot despite a running publisher.
5. **Chart scope differs.** Mobile sync advertises only M1, M5, M15, H1 and H4; the shared chart renderer supports M30, D1, W1 and MN1 as well. Cloud snapshots materialize a bounded 80 candles for M5/M15 and 60 for other periods, and Windows' local dashboard chart stream is not forwarded as incremental candle SSE events. Android's LAN path refetches its selected candle/drawing pair after account snapshots; cloud mode receives refreshed bundles on its polling cadence. This is snapshot refresh, not tick-level cloud SSE.
6. **Cloud fallback publication can replace a complete snapshot with a partial one.** If the Python bundle endpoint fails, the Windows UI publishes locally assembled account/trade/signal/equity state without candles, drawings or orders. Supabase currently writes omitted categories as empty arrays/maps, so a temporary Control Service outage can erase the last complete chart/order bundle while advancing `updated_at`.
7. **Supabase has a latest-snapshot row, not a historical event stream.** The schema keys telemetry by user and companion device, has no event journal/checkpoint table, and the Android cloud route polls a snapshot. Sequence checks prevent older snapshots from overwriting newer ones, but there is no replay of intermediate events. Full snapshots recover current state; they cannot reproduce every missed event.
8. **Equity/history persistence is real but bounded at read time.** MT5 sync records changed balance/equity values, and SQLite persists them. Mobile bundle reads at most 500 snapshots and reduces them to at most 200 transmitted points. Historical performance before snapshot collection is unavailable and must remain unavailable rather than be synthesized.
9. **Pairing and security are implemented.** Cloud tokens are device-specific and hashed in database; pairing binds each device to a Windows companion ID; Supabase service queries are account/user scoped; mobile write methods are rejected. No privileged key is present in the Android source path. Runtime pairing correctness still depends on the user's installed app and publisher state, which this source checkout cannot inspect.

## Primary root causes for the reported symptoms

- A paired device can be authorized while its Windows publisher is stopped, stale, restarted with a reset sequence, or publishing a partial fallback snapshot. Pairing alone does not establish telemetry freshness.
- Android has no pending-order UI/data API, cannot receive full history beyond cloud caps, and its current cloud representation is a periodically replaced snapshot rather than a replayable event stream.
- Chart data exists in the local mobile endpoints and cloud bundle, but the timeframes and historical depth are intentionally narrower than the renderer/Windows side; no end-to-end live cloud candle event path exists.
- The current repository does not contain a running MT5 terminal, a paired Android device, or accessible runtime credentials. Live account parity and deployed Supabase policy behavior cannot be proven from this checkout; tests can establish contract and simulated service behavior only.

## Security and migration constraints

Keep device authorization, account ownership filters, Android secure token storage, offline cache and server-side GET-only enforcement. Any new telemetry fields are additive; the existing JSON snapshot row is adequate for optional pending orders and field expansion, so an event journal or new database table should only be added if required after implementation evidence.

## Implementation update (2026-11-30)

The first implementation pass addressed the confirmed source-level gaps:

- Windows cloud publisher sequence numbers now use a millisecond epoch floor plus monotonic in-process increments, so app restarts do not reset the order below Supabase's last accepted sequence.
- Publisher no longer emits a locally reconstructed partial bundle when the authoritative Control Service bundle is unavailable. This preserves the last full snapshot and avoids replacing absent chart/order data with empty collections.
- `orders` now flow from the MT5 snapshot into the cloud bundle, the existing Supabase `orders_json` column, LAN GET API, LAN initial/updated SSE snapshots, Android contracts, Android client and Trade screen. The account/stat payloads include optional pending-order counts.
- Trade history import no longer imposes the 90-day or 250-close-deal limits. First connected sync imports full available broker history; subsequent syncs overlap one day and upsert by deal ticket. Complete SQLite trade records feed mobile summaries and paged LAN history; the cloud publisher pages all available closed records into its existing snapshot.
- Position/trade contracts now retain optional position identity and commission/swap values where the broker/repository provides them.
- Mobile timeframe options remain M1/M5/M15/H1/H4 because those are the actual selectable Windows chart periods (`ChartTimeframe` / `TIMEFRAMES`); the chart renderer's additional internal periods are not exposed by the paired Windows UI. Candle and annotation source remains the Windows/MT5 pipeline.
- LAN SSE snapshots now include orders and Android applies them. Cloud mode continues to use its existing periodic full-snapshot recovery.

## Remaining system-level limits

- Supabase stores the latest authorized account snapshot, not an event journal. This change maintains monotonic publication across restarts but does not replay intermediate cloud events. Android recovers current state from complete snapshots.
- Cloud candle snapshots still use bounded history and at most 200 equity points, and the sync model has no independent historical candle/equity backfill source. Data not persisted upstream cannot be recovered or fabricated.
- Windows emits complete cloud snapshots every 15 seconds and Android cloud sync polls every 5 seconds; cloud candles are not a tick-level stream. LAN SSE emits full snapshots on MT5/engine events.
- No live MT5 terminal, paired Android device, production Supabase credentials or deployed Edge Function access was available. Real-account parity, Android rendering on a device, reconnect during live trades, deployed RLS behavior and publisher heartbeat cannot be demonstrated from this checkout. The test evidence is local/simulated only.

## Regression coverage added

`tests/test_mobile_sync_server.py` verifies LAN orders/account counts/SSE order snapshots and that 270 broker close deals are imported without the former 250-deal cutoff. Existing security/read-only assertions remain enabled. Mobile type checks and unit tests exercise the additive client contract and existing cloud cache/read-only behavior.

## Verification results

- Focused Python regressions: `tests/test_mobile_sync_server.py` and `tests/test_manual_management.py` — 39 passed. Coverage includes the existing Guardian manual/oversize/grace/skip-code/log-throttling simulations, read-only/mobile pairing flows, pending-order LAN/API/SSE propagation and 270 closed-deal history import.
- `npm run test:all` — 87 passed across Windows Companion (50), shared data contracts (13), chart core (4), cloud contract (4) and Android (16).
- Android TypeScript check (`npm run typecheck`) — passed.
- Full Python suite — 722 passed, 59 failed, 1 skipped. Failures are in unrelated trading/risk/account-mode/strategy fixtures (for example instrument-universe assumptions, risk sizing and demo pipeline expectations); changed sync-focused suites pass. The Supabase live integration case also fails in this environment because `psycopg` / `psycopg_pool` are not installed. The full-suite failures were not changed or suppressed.

## Guardian operating configuration guidance

The current `config/manual_management.yaml` is configured with `manual_oversize_policy: PLACE_AT_NOISE_FLOOR`, `manual_grace_seconds: 90`, and `guardian_mode: ALERT_ONLY`. Keep that oversize policy to attach a protective noise-floor stop to an oversized unprotected manual position; the stop distance is at least the greater of 0.5 ATR and 4 spreads, bounded by the configured structural/fallback stop logic. Start in `ALERT_ONLY` while validating the account feed and alerts, then use `SL_ONLY` on a demo account when automatic stop placement is desired. Retain the 90-second grace interval; the hard 5-minute ceiling prevents repeated edits/rechecks from deferring initial protection indefinitely. Use `FULL` only if the operator wants automatic TP and trade management; the Android app remains read-only in every mode. Review `allow_real_account_management` separately before any real-account operation.
