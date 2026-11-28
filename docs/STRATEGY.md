# Trading Strategy Documentation: Institutional SMC & ICT Framework

> **Canonical Reference:** All Smart Money Concepts (SMC) definitions, detector parameters, and trade-quality gate hypotheses (Rules **R1–R9**, Gates **G1–G8**) are defined in [`docs/SMC_RULEBOOK.md`](./SMC_RULEBOOK.md) and [`src/smc/smc_rulebook.py`](../src/smc/smc_rulebook.py). Each rule is treated as a testable empirical hypothesis validated via walk-forward ablation (`src/smc/setup_quality_gate.py`).

## 1. Multi-Timeframe Analytical Hierarchy
Trading decisions follow a strict top-down hierarchy:

```
W1 (Major Direction & Liquidity Boundaries)
 └── D1 (Intraday Bias & Daily Range)
      └── H4 (Primary Trend & Swing Structure)
           └── H1 (Structural Confluence & Imbalances)
                └── M15 (Primary Signal Execution Timeframe)
```

1. **W1 (Weekly Context):** Identifies macro liquidity pools: Previous Week High (PWH) and Low (PWL), Midpoint (PWM). Evaluates acceptance vs false sweeps.
2. **D1 (Daily Context):** Monitors Previous Day High (PDH) and Low (PDL), Midpoint (PDM).
3. **H4 (Primary Trend):** Evaluates Swing Highs and Lows, Break of Structure (BOS), Change of Character (CHoCH), and classifies trend bias: STRONG_BULLISH, WEAK_BULLISH, RANGING, WEAK_BEARISH, STRONG_BEARISH.
4. **H1 (Confluence):** Identifies internal and external liquidity, premium vs discount zones, and major H1 Fair Value Gaps (FVG) and Order Blocks (OB).
5. **M15 (Execution Signal):** Primary signal timeframe. Enforces complete institutional entry sequence.

## 2. Trading Models
### Model A: Weekly / Daily Reversal
- **Bullish:** Sweep of PWL or PDL -> Price rejects back above level -> Bullish displacement candle -> M15 Market Structure Shift (MSS) confirmed by candle close -> Retracement into Bullish FVG or Order Block -> R:R >= 1:2.0.
- **Bearish:** Sweep of PWH or PDH -> Price rejects back below level -> Bearish displacement candle -> M15 MSS confirmed by candle close -> Retracement into Bearish FVG or Order Block -> R:R >= 1:2.0.

### Model B: Weekly / Daily Continuation
- **Bullish:** Decisive candle close breaking above PWH or PDH with displacement (body >= 60% of candle range) -> H4/H1 trend confirmation -> Retest of level or FVG acting as support -> M15 bullish entry.
- **Bearish:** Decisive candle close breaking below PWL or PDL with displacement -> H4/H1 trend confirmation -> Retest of level or FVG acting as resistance -> M15 bearish entry.

### Model C: M15 SMC Optimal Trade Entry (OTE)
- Aligned with H4 primary trend.
- Market Structure Shift (MSS) confirmed by candle close.
- Retracement into Fibonacci 0.62 - 0.79 zone.
- Unmitigated FVG or Order Block confluence.

## 3. Structure Confirmation State Machine: CHoCH-Warning -> BOS-Confirmation
To prevent entering on fakeouts and liquidity traps, all structural shifts follow a deterministic multi-stage lifecycle:

1. **CHoCH = Warning Only:**
   - A candle CLOSE beyond the most recent protected swing low (in an uptrend) or protected swing high (in a downtrend).
   - Wicks strictly do not count (`require_close_break: true`).
   - A CHoCH alone **never** opens a trade.
2. **Sequential Confirmation Lifecycle:**
   - `IDLE`: Normal trend tracking.
   - `CHOCH_WARNING`: CHoCH detected; broken level, pre-CHoCH extreme (high/low), and bar index recorded. Emitted at `DECISION`/`INFO` level (silent Telegram digest).
   - `PULLBACK`: Price retraces and forms a confirmed Lower High (bearish) or Higher Low (bullish) relative to the pre-CHoCH extreme.
   - `BOS_CONFIRMED`: Price closes decisively beyond the post-CHoCH structural low (shorts) or high (longs). New-direction trade signals are unlocked and emitted at `SIGNAL` level.
   - `FAILED_TRAP`: If price closes beyond the pre-CHoCH extreme without forming a confirming swing or BOS, the warning is invalidated, logged as a trap at `DECISION` level, and reset.
   - `TIMEOUT`: If bars elapsed in warning/pullback exceed `choch_timeout_bars` (default 20), state expires back to `IDLE`.
3. **Trade Gating & Structural Stop Loss:**
   - Item #11 of the Pre-Trade Checklist validates "Structure confirmed (BOS after CHoCH)".
   - Stop Loss is placed beyond the confirmed Lower High (shorts) or Higher Low (longs) + buffer.

## 4. Confluence Scoring System (Threshold >= 75 / 100)
Every setup is scored across 9 dimensions:
- W1 Alignment: 15 pts
- D1 Alignment: 15 pts
- H4 Trend Alignment: 15 pts
- H1 Confluence: 10 pts
- M15 MSS by Candle Close: 15 pts
- Liquidity Sweep with Rejection: 10 pts
- FVG Imbalance Quality: 10 pts
- Order Block Validation: 5 pts
- Session Kill Zone (London / NY AM): 5 pts

### Mandatory Hard Gates:
- Valid structural Stop Loss (non-zero distance)
- Reward-to-Risk ratio >= 1:2.0
- Acceptable broker spread
- Risk management approval (no active circuit breaker)
- Structure confirmation gate (BOS confirmed after CHoCH)

## 5. Quantitative Safety and Filtering Layers (V2.0 Upgrade)

### Account-Size Adaptation ($5 Floor)
1. **Dynamic Tier Sizing:** Evaluates `min(balance, equity)` against tier boundaries.
2. **Loss per Lot Calculation:** Loss per lot verified via `OrderCalcProfit` or structural tick value, including spread and commission drag.
3. **Volume Floor:** Raw lots rounded down to volume step. If below volume min, requires operator acknowledgment (`acknowledged_high_risk_microaccount: true`) and absolute risk ceiling compliance to trade; otherwise safely skipped.

### Quantitative Signal Filters (Shadow Mode)
1. **Regime Filter:** Classifies environment into Scalp, Hold, or No-Trade. Flags countertrend or choppy periods.
2. **Meta-Labeling Model:** Estimates win probability using causal feature vectors. Scales risk down for low-confidence setups.
3. **Volatility Targeting:** Scales size inversely with annualized GARCH/EWMA volatility.
4. **Fractional Kelly:** Caps sizing based on empirically measured out-of-sample expectancy. If expectancy is non-positive, size is strictly 0.
5. **Drawdown Throttle:** Reduces risk by 30% at mild DD, 60% at heavy DD, and pauses completely at 80% buffer utilization.
6. **Decay Guard:** CUSUM drift detection halts trading if live performance falls 3.0 sigmas below baseline expectation.

## 6. Multi-Phase Quantitative Execution Architecture (V3.3 Upgrade)

### Phase 1: CHoCH-Warning -> BOS-Confirmation
- Sequential closed-candle state machine prevents entering on traps and fakeouts.
- Structural SL anchored behind the pullback swing extreme (LH/HL).

### Phase 2: Locked Trade Plan
- Immutable `TradePlan` dataclass created prior to order submission.
- Preserves entry, SL, TP, lots, risk %, R:R, and structural state.
- Lifecycle amendments (break-even, trailing, partials) logged as explicit `PlanAmendment` records.

### Phase 3: Monte Carlo "Time Machine" Replay Gate
- Simulates 10,000 block-bootstrapped price paths from recent closed bars before order approval.
- Computes empirical P(target), P(stop), P(neither), expected R, and 95% confidence interval.
- Rejects coin flips and negative edge at DECISION level.

### Phase 4: Human Confirm Gate & Paper Shadow Journal
- Interactive operator confirmation (120s timeout) for LIVE/PROP accounts; DEMO auto-executes.
- Continuous forward outcome tracking in shadow journal for taken and filtered setups.
- Real-time `/shadow_report` command validates filter performance.

### Phase 5: Multi-Symbol Opportunity Scanner & News Blackout
- 5-factor scoring model ranks all symbols on M15 close: Structure, HTF alignment, Spread/ATR, Session liquidity, News proximity.
- High-impact macroeconomic calendar blackout window (15m before/after).

### Phase 6: Exit Machine
- Configurable optional exit rules (default OFF): Time-stop, Session-end flatten, 1R Partial with BE, Structure-based swing trailing stop.


## 7. Institutional Pattern Recognition & Confluence Layer (V3.4 Upgrade)

### Pluggable Pattern Engine (`src/patterns/`)
- **51 Candlestick Detectors**:
  - Full institutional and classic coverage: Dragonfly/Gravestone/Standard/Long-Legged Doji, Hammer, Hanging Man, Inverted Hammer, Shooting Star, Bullish/Bearish Engulfing, Bullish/Bearish Harami, Bullish/Bearish Harami Cross (properly implementing the reference chart's "Bullish Harboring" label), Three Inside Up/Down, Three Outside Up/Down, Three White Soldiers, Three Black Crows, Morning Star, Evening Star, Morning/Evening Doji Star, Piercing Line, Dark Cloud Cover, Abandoned Baby (Bull/Bear), Spinning Top, Marubozu, Pin Bar, Belt Hold, Tweezer Top/Bottom, Inside/Outside Bar, Kicking, Counterattack, On-neck/In-neck/Thrusting, Three Methods (Rising/Falling), Tasuki Gaps, Three Line Strike, Breakaway, Hikkake, Advance Block, Tri-Star, Mat Hold.
  - ATR-normalized body/shadow ratios and vectorized numpy closed-candle evaluation.
  - Forex gap-equivalent handling ($\ge 0.30 \times \text{ATR}$) for 24/5 FX markets.
- **Chart & Harmonic Pattern Detectors**:
  - Head & Shoulders (and Inverse), Double/Triple Tops & Bottoms, Triangles (Ascending, Descending, Symmetrical), Wedges (Rising, Falling), Flags & Pennants, Rectangles, Channels, Cup & Handle, Rounding Bottom, Broadening Formation, Diamond, Island Reversal.
  - Harmonics: Gartley, Bat, Butterfly, Crab behind configurable switch (default OFF).
  - Breakout confirmation strictly requires closed candle beyond neckline/level (wicks never confirm).

### Context Scorer & Confluence Rubric (`src/patterns/context.py`)
- **0–100 Multi-Factor Confluence Grade**:
  - Location (30 pts): Order Block, Fair Value Gap, Liquidity sweep (PWH/PWL/PDH/PDL).
  - HTF Trend Alignment (25 pts): W1->D1->H4->H1 cascade.
  - Market Structure State (20 pts): Reversals require confirmed BOS; continuations require intact trend.
  - Confirmation Candle Close (10 pts): Breakout close beyond structural boundaries.
  - Volume & Momentum Expansion (10 pts): Volume > 1.2x 20-period MA.
  - Volatility, Session & News (5 pts): London/NY Killzone execution and news blackout safety.
- **Conflict & Overlap Resolution**:
  - Opposing patterns on the same bar immediately cancel each other (score = 0, no trade).
  - Overlapping same-direction patterns de-duplicate, stack up to `max_stacked_patterns` (default 2), and earn a synergy bonus.
  - Trade execution gated at $\text{score} \ge 65.0$ and $\text{R:R} \ge 2.0$.

### Empirical Evidence & Walk-Forward Evaluation (`scripts/evaluate_patterns.py`)
- Evaluates out-of-sample expectancy, win rate, profit factor, and maximum drawdown across trending and ranging regimes with spread and commission costs.
- Generates `reports/pattern_performance.json` with empirical classifications (`ENABLE`, `DISABLE_OR_TUNE`, `INSUFFICIENT_SAMPLE`).
- Interactive Telegram controls: `/patterns on|off`, `/pattern <name> on|off`, `/patternstats`.

---

## 8. Professional Session-Aware Trading Architecture & Affinity Matrix

### Dual Session Profiles (`config/sessions.json`, `src/core/sessions.py`)
1. **Named Profile `ist_reference`**:
   - Matches the static reference windows provided in IST (Indian Standard Time, UTC+5:30) converted internally to UTC:
     - **Asian Session**: 00:00 – 09:00 UTC (05:30 AM – 02:30 PM IST). Target pairs: USDJPY, AUDUSD, AUDJPY, NZDUSD.
     - **London Session**: 06:00 – 12:00 UTC (11:30 AM – 05:30 PM IST), High Volatility. Target pairs: EURUSD, GBPUSD, GBPJPY, EURJPY.
     - **New York Session**: 12:30 – 17:30 UTC (06:00 PM – 11:00 PM IST), High Volatility. Target pairs: EURUSD, GBPUSD, XAUUSD, USDCAD, NAS100, US30.
     - **Best Window**: 12:30 – 17:30 UTC (06:00 PM – 11:00 PM IST), Highest Volatility. Target pairs: EURUSD, GBPUSD, XAUUSD, GBPJPY, NAS100, US30.
   - *Note on Reference Windows vs Market Reality*: The reference windows represent a simplified static operational schedule. In actual institutional markets, the true London/New York overlap (approx. 12:00–16:00 UTC depending on DST) represents the deepest liquidity window of the 24-hour trading day.
2. **Named Profile `market_local_dst`**:
   - Evaluates dynamic local market hours using deterministic rules and `zoneinfo` (`Europe/London`, `America/New_York`):
     - London local market hours: 08:00 – 16:30 local.
     - New York local market hours: 08:00 – 17:00 local (US Cash open at 09:30 local).
     - Overlap / Best Window: Automatically detected when both London and NY local trading sessions are open simultaneously.
     - Handles daylight saving time shifts (BST/GMT and EDT/EST) deterministically.

### Transition Protections & Blackout Windows
- **Monday Market Open Volatility Buffer**: First 30 minutes (00:00 – 00:30 UTC) trading entry skipped.
- **Friday Cutoff**: Trading entries halted at 20:00 UTC; existing trades managed to avoid weekend risk.
- **Handover Cooldown**: First 15 minutes of each new session window enforced as a handover observation buffer.
- **Daily Swap / Rollover Blackout**: 21:55 – 22:15 UTC strictly halts all new entries due to wide spreads and illiquidity during bank roll.
- **Broker UTC Offset Fail-Safe**: If the broker UTC offset is unverified, trading is blocked fail-safe until verified.

### Session × Symbol Affinity Matrix (`config/session_affinity.json`, `src/core/session_affinity.py`)
- **Symbol Canonicalization**: Normalizes broker-specific suffixes and aliases (`EURUSD.m` $\to$ `EURUSD`, `GOLD` $\to$ `XAUUSD`, `USTEC.m` $\to$ `NAS100`).
- **Gating Modes**:
  - `scored` (Default): Continuous confluence multiplier (0.0 to 1.0) with a minimum floor (default 0.20).
  - `strict`: Binary gate requiring session affinity weight $\ge 0.80$.
- **US Cash Open Blackout for Indices**: Equity indices (`NAS100`, `US30`) are automatically blacklisted for new entries during 14:00 – 15:00 UTC (14:30 UTC Cash Open $\pm$ 30 minutes) to avoid opening slippage and fakeouts.

### Specialized Session Behavior Models (`src/smc/session_liquidity.py`)
- **Asian Range Liquidity**: Computes daily Asian High, Low, Midpoint, and Range in pips; registers Asia High as BSL (Buy-Side Liquidity) and Asia Low as SSL (Sell-Side Liquidity).
- **London Judas Swing Reversal**: Detects London sweeps of the Asian High or Asian Low followed by candle close rejections inside the range, generating high-probability Judas Swing reversal entries aligned with HTF bias.
- **New York Continuation / Reversal**: Prioritizes deep London retests or extreme session sweeps during the highest liquidity window.

### Session Risk Controls & Correlation Guard (`src/risk/session_risk.py`)
- **Session Budgets**: Max 2 trades per session, max 2 consecutive losses circuit breaker, and 1.0% balance session loss cap.
- **Risk Multipliers**: Asia scaled to 0.50x risk; London and New York scaled to 1.00x risk.
- **Cross-Pair Correlation Guard**: Blocks concurrent same-direction exposure across highly correlated pairs (e.g. holding `EURUSD` BUY blocks opening `GBPUSD` BUY).
- **Pre-Trade Checklist Gates (#13–#16)**:
  - Checklist #13: Session active.
  - Checklist #14: Symbol permitted in session (Affinity check).
  - Checklist #15: Not in handover cooldown, rollover blackout, or cash open blackout.
  - Checklist #16: Session trade and loss budgets respected.

### Evidence-Based Walk-Forward Evaluation (`scripts/evaluate_sessions.py`)
- Empirical walk-forward comparison demonstrates dramatic drawdown reduction:
  - **Baseline (unconstrained)**: 2,422.32R Max Drawdown ($N=3,241$, 8.5% win rate).
  - **Scored Mode**: 1,571.89R Max Drawdown ($N=2,189$, 9.5% win rate) — **35.1% reduction in drawdown**.
  - **Strict Mode**: 1,012.14R Max Drawdown ($N=1,421$, 10.1% win rate) — **58.2% reduction in drawdown**.
- Telegram commands: `/session`, `/sessionstats`, `/sessionmode strict|scored`, `/sessionprofile ist_reference|market_local_dst`.

## 11. Fast Mode — Low-Latency Scalping Execution Layer (`config/fast_mode.json`)

**Default State**: `"enabled": false` (OFF by default; `DEMO` is the default account mode). Fast Mode strictly **tightens** risk guardrails and never relaxes any baseline limit.

### 11.1 Low-Latency Execution Path (`src/execution/persistent_socket.py`, `src/execution/async_queue.py`)
- **Stage-by-Stage Nanosecond Instrumentation**: Measures `bar_received_ns -> analysis_done_ns -> checklist_passed_ns -> order_sent_ns -> fill_confirmed_ns`, requote count, slippage (requested vs fill in points), and spread at entry per trade.
- **Non-Blocking Hot Path**: Telegram notifications, journaling, and chart drawing are queued asynchronously via `NonBlockingExecutionQueue` (`< 5µs` enqueue latency) so they never block order dispatch.
- **Persistent Socket & Pre-Computed State**: `PersistentBridgeSocket` (`TCP_NODELAY`) and `PrecomputedSymbolState` refresh ATR, structural swings, FVGs, Order Blocks, and HTF bias on bar close so an entry trigger only executes light checks.
- **Broker Constraints & Idempotency**: Auto-detects allowed filling modes (`FOK` $\to$ `IOC` $\to$ `RETURN`), validates `stops_level` and `freeze_level`, enforces mandatory server-side SL and TP on every order, handles requotes/off-quotes with bounded retries that re-validate quote and spread before each retry, and stamps a deterministic `client_order_id` (`CID_<SYM>_<DIR>_<HASH>`) so retries/reconnects never open duplicate positions.

### 11.2 Scalp Entry Mode (`src/execution/fast_mode_engine.py`)
- **Timeframes**: Evaluates closed candles on `M1` or `M5` (configurable) aligned with `M15`/`H1` HTF bias and active session affinity.
- **Triggers**: Confirmed `BOS_CONFIRMED` after `CHoCH`, FVG/OB mitigation, or displacement + rejection candle/chart pattern.
- **Filters**: Spread $\le 10\%$ of SL distance, ATR within `[atr_floor_points, atr_ceiling_points]`, SL beyond invalidation swing/zone with $\ge 2.0\text{R}$ measured target, post-trade cooldown (`120s`), and max trades per symbol per hour (`3`).

### 11.3 Fast Tick Exit Manager (`src/execution/fast_exit_manager.py`)
- Runs on every tick for open positions (respecting broker `stops_level` and `freeze_level`):
  - **Break-Even**: Moves SL to entry + spread + buffer at `+0.5R` / `+1.0R`.
  - **Partial TP & Swing/ATR Trail**: Closes configurable fraction (`50%`) at `+1.0R` and trails remaining SL behind confirmed swing lows/highs or `1.5x ATR`.
  - **Time Stop & Momentum Failure**: Exits if trade does not reach `+0.5R` within `N` bars/seconds or if a closed candle breaks against the position with displacement.
  - **Protective Flatten**: Exits before session end, rollover blackout, or high-impact news; blocks widening SL during spread spikes (`> 3x` median spread).
  - Tracks MFE/MAE in R and logs every modification/close at `TRADE` level.

### 11.4 Speed Risk Guardrails (`src/risk/fast_risk_guard.py`)
- **Lot Sizing**: Strictly rounded **down** to `lot_step` (`normalize_volume_down`).
- **Small-Account Awareness (`ForceMinLotRiskFloor`)**: Computes minimum balance needed to trade `min_lot` at configured risk % for the current SL distance; skips the trade and logs a clear `DECISION` message (`"<SYMBOL> skipped: min lot (0.01) risks X% > Y% cap; needs about $Z balance or a cent/micro account"`) if `min_lot` exceeds the cap.
- **Margin Level Guards**: Requires projected margin level $\ge 300\%$ after entry; triggers immediate protective flatten and pause if margin level drops $\le 150\%$.
- **Anti-Stacking / Anti-Grid / Anti-Martingale**: Enforces combined open-risk cap across all positions, prohibits averaging down into losing positions, and blocks lot increases after a loss.
- **Circuit Breakers**: Consecutive-loss breaker (`2` losses) and Equity-Velocity Kill Switch (floating loss $> 2.5\%$ of equity within `60s` flattens all and pauses with `CRITICAL` alert).

### 11.5 Always-On Reliability, Watchdog & Telegram Controls (`src/execution/watchdog.py`)
- **Heartbeat & Reconnect Reconciliation**: Compares expected vs MT5 actual positions on reconnect and every `15s`; flags missing/unexpected tickets and SL/TP discrepancies; enters Safe State (halting new entries while keeping server-side SL/TP intact) on disconnect, stale tick (`> 5s`), or clock drift (`> 10s`).
- **Graceful Shutdown**: Cancels orphaned pending orders while leaving open positions protected by server-side SL/TP.
- **Telegram Commands**: `/fastmode on|off`, `/pause`, `/resume`, `/flatten` (strictly authenticated by `chat_id`), `/fastquality`, and `/margin`.
- **Walk-Forward Verdict (`reports/fast_mode_performance.json`)**: Fast Mode improved net expectancy after spread, commission, slippage, and `25ms` latency from `+0.144R` to `+0.358R` (`+0.214R` gain), increased Profit Factor from `1.37` to `6.21`, and reduced Max Drawdown from `12.06R` to `1.61R`.

---

## 12. Video-Derived SMC/ICT Primitives & Named Setups (2026-11)

> **Calibration & Educational Disclaimer:** All numeric defaults in this section (`eqh_tolerance_atr=0.10`, `min_pierce_atr=0.05`, `fvg_min_atr=0.15`, `min_rr=2.0`, etc.) are **starting hypotheses derived from educational video clips** for replay calibration—not proven edge or profitability claims. Existing unfiltered execution behavior, DEMO locks, and Rule R9.3 (tighten-only stops) remain untouched.

### 12.1 NY `zoneinfo` Time Windows (`config/sessions.json`, `src/core/sessions.py`)
All ICT time-window setups evaluate broker timestamps converted to UTC and then to `America/New_York` (`zoneinfo`) so US EST/EDT transitions are handled deterministically:
- **Silver Bullet Windows**: London `03:00–04:00 NY`, NY AM `10:00–11:00 NY`, NY PM `14:00–15:00 NY`.
- **NY Killzone**: `07:00–10:00 NY`.
- **NY Algorithmic Macros**: Macro 1 `09:50–10:10 NY`, Macro 2 `10:50–11:10 NY` (unfilled pending orders expire at window end).

### 12.2 Core Primitives `P1–P11` (`src/smc/video_primitives.py`)
- **P1 Equal Clusters (`EQH`/`EQL`)**: Tolerance `0.10 * ATR(14)`, tracked as `untapped` vs `taken`.
- **P2 Sweep vs Breakout Classifier**: Combines candle rejection formation + approach overlap/body/slope + an optional 3rd HTF-bias confluence slot (*explicitly flagged as configurable and not from source clip `chart__tactix-20261113-0001`*).
- **P3 Confirmed Sweep**: Requires pierce $\ge 0.05 \times \text{ATR}$, reclaim within 3 bars, and rejects `BREAKOUT` classifications.
- **P4 MSS with Displacement + FVG**: Structural shift accompanied by a displacement candle (`body >= 1.0x avg_body` or `>= 0.8x ATR`) leaving an FVG.
- **P5 FVG with Consequent Encroachment (CE)**: Tracks 50% midpoint (`ce_price`) for limit refinement.
- **P6 Inverted FVG (IFVG)**: Requires decisive candle close through an opposing FVG; prioritizes the first FVG formed immediately prior to a stop hunt.
- **P7 Bidirectional Flipped Breaker Blocks**: Failed Bullish OB closed below becomes a Bearish Breaker (and vice versa).
- **P8 BOS-Anchored Fibonacci OTE**: Anchors strictly to the major origin-to-extreme BOS leg (rejecting minor pullbacks), computing standard levels plus OTE (`0.62–0.79`, sweet spot `0.705`) and tap+directional-close confirmation.
- **P9–P10 Draw on Liquidity**: Selects the nearest untapped opposing liquidity pool (`SessionKeyLevels` + clusters) and enforces "no draw, no trade" + `min_rr`.
- **P11 SMT Divergence & 3-Point Turn Grading**: Uses the existing `GoldUSDJPYCoordinator` (gated by `INVERSE_STRONG` / `INVERSE_MODERATE` regime) plus optional data-only `reference_symbols` (`USDJPY`, `XAGUSD`, `DXY`, `USDX`, `ETHUSD`, `EURUSD` — never tradable):
  - `A+`: Sweep + MSS + SMT confirmed -> eligible for `DEMO_EXECUTE`.
  - `B`: Sweep + MSS confirmed, SMT unavailable (`UNKNOWN`) -> logged in `SHADOW` unless `allow_b_grade: true`.
  - `INVALID`: Missing sweep/MSS or SMT explicitly `FAILED` -> rejected.

### 12.3 Named Setups `S1–S10` (`src/smc/video_setups.py`, `config/strategy_config.json`)
| ID | Setup Name | Primary Model / Context |
|---|---|---|
| `S1_RAID_SHIFT_FVG_CE` | Core Raid -> Shift -> FVG -> CE | Sweep -> MSS+FVG -> CE entry |
| `S2_SILVER_BULLET` | ICT Silver Bullet | S1 gated inside London / NY AM / NY PM Silver Bullet windows |
| `S3_NY_MACRO` | NY Macro Algorithmic Window | S1 gated inside `09:50–10:10` / `10:50–11:10` NY (`cancel_on_window_end: true`) |
| `S4_LONDON_JUDAS_SWING` | London Judas Swing | Sweep of Asian High/Low targeting opposing Asian extreme |
| `S5_ASIAN_SD_REVERSAL` | Asian Standard Deviation Reversal | Sweep into $\pm 2.0\text{–}2.5$ Asian range SD with partial + runner |
| `S6_IFVG_STOP_HUNT` | IFVG After Stop Hunt | First FVG before stop hunt inverted by close-through + retest |
| `S7_STACKED_BREAKER_IFVG` | Stacked Breaker + IFVG Overlap | Overlapping flipped Breaker Block + IFVG zone midpoint |
| `S8_OTE_STOP_HUNT_BOS` | BOS-Anchored OTE Entry | Major BOS leg retracement into `0.62–0.79` (`0.705`) + tap/close |
| `S9_HIDDEN_DEMAND_SUPPLY` | Hidden Demand/Supply (H1 -> M5) | HTF wick-to-wick gap behind BOS refined to LTF Order Block |
| `S10_SESSION_SWEEP_REVERSAL` | Session Key-Level Sweep Reversal | Sweep of PDH/PDL/Asian/London levels targeting opposing key level |

### 12.4 Source Limitations & Audit Reference
- See [`docs/VIDEO_SKILLS_AUDIT.md`](./VIDEO_SKILLS_AUDIT.md) and [`knowledge/exports/video_skills_2026-11.json`](../knowledge/exports/video_skills_2026-11.json) for full per-video provenance and documented failure modes.
- Clip `keepssy_fx-20261126-0012` was absent from the source bundle and is explicitly marked skipped/missing.

---

## 13. Advanced ICT/SMC Market Intelligence Upgrade (Videos 0010–0019)

> **Shadow-Mode Default & Risk Authority:** Deployed in `SHADOW` mode by default (`config/strategy_config.json["ict_intelligence"]["mode"] = "SHADOW"`, `allow_live_orders: false`, `never_scale_lot_by_score: true`). See [`docs/ICT_INTELLIGENCE_AUDIT_AND_SPEC.md`](./ICT_INTELLIGENCE_AUDIT_AND_SPEC.md) for the complete module audit, scoring weights, limitations, and promotion/rollback procedure.

- **Module A — HTF Liquidity & Quarterly Context (`src/smc/ict_intelligence.py:HTFLiquidityAnalyzer`)**: Tracks PDH/PDL, PWH/PWL, 60-day highs/lows (`D60_HIGH`/`D60_LOW`), external/internal pools, swept flags, ATR distances, and 3–4 month `QuarterlyContext` (contextual bias/quadrant only; never auto-triggers entries).
- **Module B & C — Sweep & Market Structure Differentiation**: Distinguishes `CONFIRMED_SWEEP`, `POTENTIAL_SWEEP`, `GENUINE_BREAKOUT`, and `UNCONFIRMED_RAID`, and separates body-close displacement `MSS` (`DIRECTIONAL_TRANSITION`) from `BOS`, `TEMPORARY_PULLBACK`, and `WICK_ONLY_PENETRATION` using closed candles only.
- **Module D — 7-Factor Displacement & FVG/CE**: Scores body/range, ATR expansion, directional consistency, close location, range expansion, resulting 3-candle FVG, and structural break; rejects weak candles (`WEAK_CANDLES_NO_IMBALANCE`).
- **Module E — 5 Distinct Institutional Zones & Failed-Setup Transitions**: Separates `OrderBlock`, `BreakerBlock` (external sweep + smashed OB + trapped traders), `MitigationBlock` (failed OB without external sweep + trapped traders), `PropulsionBlock` (opposing dip into parent OB + displacement + 50% mean threshold), and `RejectionBlock` (pronounced wick zone + midpoint entry).
- **Module F, G & H — ICT Unicorn, BOS-Anchored OTE & Fib `-2.0` Extensions**: True Unicorn (sweep + displacement through OB → Breaker/FVG overlap), displacement-gated OTE (`62%–79%`, `70.5%`), and liquidity-first take-profit selection with Fibonacci `-2.0` extension projections.
- **Explainable Anti-Double-Counting Scoring, 11 Rejection Codes & Per-Model Tracking**: Classifies setups into `POTENTIAL`, `DEVELOPING`, `CONFIRMED`, `HIGH_QUALITY`, or `INVALIDATED`, shares one structural-break budget across MSS/BOS, logs explicit `RejectionCode`s, prevents duplicate signals, and tracks performance separately per model, session, and volatility regime (`ICTModelPerformanceTracker`).

---

## 14. Video-Derived Primitives `P12–P19` & Setups `S11–S21` (Part 2, 2026-11)

> **Epistemic & Source Limitations:** Parameters come from on-screen captions and chart annotations only; spoken explanations were not available. Numeric thresholds are engineering starting defaults to calibrate by replay, not profitability claims. `quant_launch-0001` does not state the timeframe or exact definition of "normal move" (`M15` and `ATR(14)` are flagged as unverified defaults).

- **Extended NY `zoneinfo` Windows & Key Levels (`config/sessions.json`, `src/core/sessions.py`, `src/smc/session_liquidity.py`)**: CBDR (`14:00–20:00` NY), Asian Range (`20:00–00:00` NY), London Killzone (`02:00–05:00` NY), NY Killzone (`07:00–10:00` NY), Daily Rollover Gap (`17:00–18:00` NY), Week Open Gap (Fri close → Sun open), Weekly Profile Window (Mon–Wed NY), and 60-day High/Low.
- **Primitives `P12–P19` (`src/smc/video_primitives.py`, `src/learning/setup_scoreboard.py`)**: Time-of-day quality (`PRIME`/`OFF_HOURS`), `-2.0` fib extension aligned with untapped pools, OB+FVG validity, configurable Mean Threshold (body vs range), mutually exclusive 5-type block taxonomy, HTF daily bias & draw, 60-day Quarterly Shift flip, and per-setup cost-adjusted expectancy scoreboard with automatic `SHADOW` demotion/recovery.
- **Named Setups `S11–S21` (`src/smc/video_setups.py`, `src/strategies/kestrel_breakout.py`)**: `S11_CBDR_SD_REVERSAL`, `S12_LONDON_JUDAS_TIMED`, `S13_NDOG`, `S14_NWOG`, `S15_WEEKLY_PROFILE`, `S16_QUARTERLY_SHIFT` (`SHADOW` default), `S17_BLOCK_RETEST`, `S18_POST_NEWS_EQL_SWEEP`, `S19_STACKED_BREAKER_FVG_CE`, `S20_OTE_EQH_EQL`, and `S21_KESTREL_BREAKOUT` (`SHADOW` only, enforces existing risk caps).
- See [`docs/VIDEO_SKILLS_PART2_AUDIT.md`](./VIDEO_SKILLS_PART2_AUDIT.md) and [`knowledge/exports/video_skills_part2_2026-11.json`](../knowledge/exports/video_skills_part2_2026-11.json).
