# Video-Derived Forex Strategy Skills (Part 2) — Codebase Audit

> **Branch:** `feature/video-skills-part2`
> **Scope:** Second batch of 20 educational forex video clips (`keepssy_fx-0001_1`..`0019`, `quant_launch-0001`) mapped onto the existing Institutional-EA Python engine (`XAUUSD` primary, `BTCUSD` tradable, `USDJPY` / `reference_symbols` data-only).
> **Part 1 Status:** **MERGED** (`src/smc/video_primitives.py` P1–P11, `src/smc/video_setups.py` S1–S10, `docs/VIDEO_SKILLS_AUDIT.md`, `knowledge/exports/video_skills_2026-11.json`, `tests/test_video_skills_2026_11.py`), alongside `src/smc/ict_intelligence.py` (`ICTIntelligenceEngine`, `tests/test_ict_intelligence_0010_0019.py`).
> **Baseline Test Suite:** `705 passed, 57 failed, 1 skipped` (full `pytest` suite); `20/20 passed` on `tests/test_video_skills_2026_11.py` + `tests/test_ict_intelligence_0010_0019.py`.
> **Source Limitations:** Parameters come from on-screen captions and chart annotations only; spoken explanations were not available. Numeric thresholds (ATR multiples, tolerances, percentiles) are engineering defaults to calibrate by replay, not figures stated in the videos. The `quant_launch` clip does not state the timeframe or the exact definition of "normal move".

---

## 1. Time, Session & Key-Level Context Updates

| Capability | Status | Existing File / Function | Gap & Implementation Plan |
|---|---|---|---|
| NY Local Time (`America/New_York`, DST-safe via `zoneinfo`) windows: CBDR (14:00–20:00), Asian Range (20:00–00:00), London KZ (02:00–05:00), NY KZ (07:00–10:00), Rollover Gap (17:00–18:00), Week Open Gap (Fri close → Sun open), Weekly Profile (Mon–Wed) | **(b) Partial** | `config/sessions.json` (`ict_ny_windows`), `src/core/sessions.py` (`TradingSessionEngine`) | Already has Silver Bullet (03–04, 10–11, 14–15), NY KZ (07–10), NY Macros (09:50–10:10, 10:50–11:10). Extend `config/sessions.json` & `TradingSessionEngine` with CBDR, Asian Range (midnight-crossing), London KZ, 17:00–18:00 rollover gap, week open gap, and Mon–Wed weekly profile. |
| Key-Level Store additions (CBDR H/L, Asian 20:00–00:00 H/L, Prior-day 17:00 NY close & 18:00 NY open, Fri close / Sun open, Mon H/L, Tue H/L, 60-day H/L) | **(b) Partial** | `src/smc/session_liquidity.py` (`SessionKeyLevels`, `SessionLiquidityEngine.compute_session_key_levels`), `src/smc/ict_intelligence.py` (`HTFLiquidityAnalyzer`) | `SessionKeyLevels` has Asian, London, PDH/PDL/PDM, Morning H/L. Extend `SessionKeyLevels` & `SessionLiquidityEngine` with `compute_extended_ny_levels()` for CBDR, NDOG, NWOG, Mon/Tue H/L, and 60-day H/L. |

---

## 2. New Primitives (P12–P19)

| ID | Capability | Status | Existing File / Function | Gap & Implementation Plan |
|---|---|---|---|---|
| **P12** | Time-of-day quality (`PRIME` vs `OFF_HOURS`, downgrades grade by 1 level, never a veto) | **(c) Missing** | `src/core/sessions.py` (`get_active_ict_windows`) | Implement `classify_time_of_day_quality()` in `src/smc/video_primitives.py` using configurable `PRIME` NY windows. |
| **P13** | Fib extension target (`-2.0` aligned with untapped BSL/SSL within `0.25 * ATR`) | **(b) Partial** | `src/smc/ict_intelligence.py` (`compute_fib_extensions`, `select_liquidity_target`), `src/smc/video_primitives.py` (`get_draw_on_liquidity`) | Extend `get_draw_on_liquidity()` in `src/smc/video_primitives.py` to accept optional `fib_anchor_low`/`fib_anchor_high` and boost/select `-2.0` extension only when aligned with a real untapped pool within `0.25 * ATR`. |
| **P14** | Order-block validity = displacement + FVG (no FVG = slices through) | **(b) Partial** | `src/smc/ict_intelligence.py` (`detect_validated_order_blocks`) | `ict_intelligence` allows `FVG OR BOS`; add strict `detect_ob_with_displacement_and_fvg()` in `src/smc/video_primitives.py` requiring both displacement and FVG. |
| **P15** | Mean threshold (MT = 50% of candle body or 50% of block range, configurable per block type) | **(b) Partial** | `src/smc/ict_intelligence.py` (uses `(high + low) / 2.0` range midpoint) | Add `compute_mean_threshold(candle_or_zone, basis="body"|"range")` in `src/smc/video_primitives.py`. |
| **P16** | Block taxonomy (OB, Breaker, Mitigation, Propulsion, Rejection — mutually exclusive, Breaker vs Mitigation distinguished by "liquidity taken first") | **(b) Partial** | `src/smc/ict_intelligence.py` (`detect_breaker_and_mitigation_blocks`, `detect_propulsion_blocks`, `detect_rejection_blocks`) | Reuse `ict_intelligence` detectors via unified `classify_blocks_taxonomy()` in `src/smc/video_primitives.py`, integrating P14 (OB+FVG) and P15 (MT basis). |
| **P17** | HTF bias & daily draw on liquidity (`htf_align`, 5M counter-bias "traps") | **(b) Partial** | `src/smc/mtf_analyzer.py` (`MultiTimeframeAnalyzer`), `src/smc/ict_intelligence.py` (`HTFLiquidityAnalyzer`) | Add `compute_daily_bias_and_draw()` in `src/smc/video_primitives.py` wrapping `MultiTimeframeAnalyzer` / `HTFLiquidityAnalyzer` + P18 quarterly regime flag. |
| **P18** | Quarterly shift (60-day high/low sweep + daily MSS -> `FLIPPED_BEARISH/BULLISH` with timestamp) | **(b) Partial** | `src/smc/ict_intelligence.py` (`HTFLiquidityAnalyzer.build_quarterly_context`) | `build_quarterly_context()` detects `d60_high_swept`/`d60_low_swept` but not the post-sweep daily MSS flip event. Add `detect_quarterly_shift()` in `src/smc/video_primitives.py`. |
| **P19** | Per-setup expectancy scoreboard & auto-demotion to `SHADOW` after `min_sample=30` | **(b) Partial** | `src/smc/ict_intelligence.py` (`ICTModelPerformanceTracker`), `src/learning/performance_tracker.py` | Add `SetupExpectancyScoreboard` in `src/learning/setup_scoreboard.py` tracking per-setup + direction trades, win rate, avg win/loss R, max DD in R, cost-adjusted expectancy, and logged auto-demotion/recovery. |

---

## 3. New Named Setups (S11–S21)

| ID | Setup | Status | Module Mapping |
|---|---|---|---|
| **S11** | CBDR Standard-Deviation Projection (tight CBDR <= 30th pct, +2/-2 SD sweep + MSS + FVG -> CBDR SSL/BSL) | **(c) Missing** | `src/smc/video_setups.py` (`RangeProjectionModel(range_source="CBDR"|"ASIAN")`, shared with S5) |
| **S12** | London Judas Swing timed (Asian 20:00–00:00 NY, London 02:00–05:00 NY, Variant A & B) | **(b) Partial** | `src/smc/video_setups.py` (extends S4 with explicit NY windows and Variant A/B) |
| **S13** | New Day Opening Gap (NDOG: 17:00 close -> 18:00 reopen, NY tap CE + MSS + FVG -> Asian H/L) | **(c) Missing** | `src/smc/video_setups.py` (gap detected from candle timestamps, not broker day boundary) |
| **S14** | New Week Opening Gap (NWOG: Fri close -> Sun open CE magnet, Asian sweep + FVG -> NWOG CE) | **(c) Missing** | `src/smc/video_setups.py` |
| **S15** | Weekly Profile (Mon–Wed extreme in P17/P18 direction, 15M sweep + MSS + FVG -> BSL/SSL) | **(c) Missing** | `src/smc/video_setups.py` |
| **S16** | Quarterly Shift Trade (`SHADOW` by default, P18 flip -> retest shorts/longs, blocks dip-buys) | **(c) Missing** | `src/smc/video_setups.py` |
| **S17** | Block Retest Entries (OB+FVG, Breaker, Mitigation, Propulsion, Rejection with P15 MT + P10 draw) | **(b) Partial** | `src/smc/video_setups.py` (reuses P16 taxonomy + P10) |
| **S18** | Post-News Equal-Lows Sweep (NY KZ 07:00–10:00, EQL before news, spike closes, MSS + OB MT; respects news blackout) | **(c) Missing** | `src/smc/video_setups.py` |
| **S19** | Stacked Breaker + FVG CE Overlap (extends S7 with FVG CE overlap + sweep high stop) | **(b) Partial** | `src/smc/video_setups.py` |
| **S20** | OTE 70.5% with EQH/EQL Target + 1 Re-entry per Sweep (extends S8) | **(b) Partial** | `src/smc/video_setups.py` |
| **S21** | Kestrel Breakout (`SHADOW` only, 185-candle breakout, trailing stop, 5.3x ATR(14) target, existing risk caps — never 2%) | **(c) Missing** | `src/strategies/kestrel_breakout.py` + `src/smc/video_setups.py` |

---

## 4. Signal, Scoring, Knowledge, Config, Notifications & Companion

- **Signal (`src/core/contracts.py`):** Extend `SignalCandidate` with optional backward-compatible fields `block_type`, `time_quality`, `htf_bias`, `quarterly_regime`.
- **Scoring (`src/smc/video_setups.py`):** Feed `time_quality`, `block_type`, `htf_alignment`, `quarterly_regime`, `gap_ce_distance`, `projection_zone`, and `expectancy_score` into explainable confluence scoring.
- **Knowledge (`knowledge/forex_kb.json`, `knowledge/exports/video_skills_part2_2026-11.json`):** Add P12–P19, S11–S21, and 5 documented failure modes with `[VIDEO: ...]` provenance.
- **Config (`config/strategy_config.json`, `config/sessions.json`):** Extend `ict_ny_windows` and `video_setups` with fail-closed validation; `S16` and `S21` default to `SHADOW`.
- **Notifications (`src/notifications/`):** Add `block_type`, `time_quality`, `target_type` to `TradeSetupEvent` and render on a single metadata line in `default_templates.py`.
- **Companion (`companion/src/components/screens/SignalsAlertsScreens.tsx`):** Show `setup_id`, grade, and expectancy on the existing Signals screen.
