# Candrith · Phase 2 strategy specification v1

**Stay flat.** All three experiments failed their development criteria. Keep them as frozen experiments for a simulated engine. No signals or orders are enabled in the app. Do not combine the candidates or automatically reverse their direction.

Read [the evidence and limitations](research/FINDINGS.md), [the recorded plan](research/PLAN.md) and [the validation protocol](research/VALIDATION.md). These rules are independent interpretations of public concepts. The numerical choices are hypotheses, not attributed to JeaFx.

## What would justify a trade?

- **A · Break, return and reclaim.** A directional move closes outside a known range. Wait for a confirmed gap, a full return into its origin and a close back out. Test whether that rejection can resume the move.
- **B · Failed break of a range.** A brief move against the daily direction breaches the previous 4h extreme and immediately closes back inside. Test whether price can traverse the range. This is a separate challenger. It needs no gap.
- **C · Multi-day breakout.** The separate [frozen study](research/TREND_PLAN.md) uses 55-day structural breaks, 4h close confirmation and 20-day trailing exits. The [paper results](research/TREND_RESULTS.md) failed on ETH even with a positive marked balance. Its timing and exit rules are self-contained. Sections 1–3 below specify A and B.
- **Default · Cash.** Run A and B in separate simulation accounts only when explicitly selected for research. The same data, sizing, execution and accounting apply to each. No voting, stacking or choosing the better signal in hindsight.

## 1. Data and clock

BTCUSDT and ETHUSDT USDⓈ-M perpetuals. Use contract-price trades for signals and triggers. Use mark prices for account marks and funding. Work in UTC with half-open intervals. An open timestamp identifies a candle. Its information becomes available at its exclusive end, after finalization. Store both timestamps. Use decimal or integer price units and exact grid arithmetic.

| Clock | Role | Availability |
|---|---|---|
| 4h | Direction and B's range | UTC 00, 04, 08, 12, 16 and 20 boundaries |
| 1h | A's structure and gap | Four complete 15m children |
| 15m | All signal decisions | Closed children only |
| 1m | Simulated fills and marks | Chronological execution data, never strategy confirmation |

The selected chart timeframe is display only. Aggregate complete 15m bars into UTC hours and 4h groups. A chart at 1h must process all four contained decisions before rendering that step. A chart at 5m cannot expose the unfinished 15m bar to the strategy. Intrabar execution uses only 1m events received by the current cutoff.

**Direction.** Compare the latest finished 4h close with the open of the oldest of the last six finished 4h candles. Positive permits longs, negative shorts, equal neither. This is one rolling day of momentum in a continuous market. It avoids a second lagging trend vote. At a shared close, publish all completed parent bars before evaluating the 15m decision. Never use a partial parent.

**Startup.** For the first decision time `t0`, read from the UTC 4h boundary at or before `t0` minus 48 hours. This covers a day of context and a day of pending setups. Reconstruct formation, expiry and consumption during warm-up without scheduling orders. Start the account flat. For a backtest, the first decision follows the first complete 15m bar within the requested range. For a picked replay candle use its close as the initial cutoff. A restart of an existing run restores its checkpoint. A chart page, zoom, symbol switch or Load earlier must never initialize strategy state from the visible candles.

## 2. Price rules

Write the rules once in the proposed trade direction. For a long use ordinary prices. For a short transform each bar `(O,H,L,C)` into `(-O,-L,-H,-C)`. Higher now always means favorable. Convert back before exchange checks, sizing and display. All inequalities below use directional prices unless noted.

### A · Continuation

1. **Structure.** For a finished hourly bar B, use the maximum high and minimum low of the four hours immediately before B. Its open must be inside that inclusive range. A close strictly beyond the high is a bullish structural break, below the low a bearish break, measured in ordinary prices. A wick outside that closes strictly back inside is a sweep of that boundary. An extreme equal to the boundary is just a touch. An outside wick closing exactly on the boundary is unresolved. A two-sided wick with no outside close gives no direction. This trailing window is a reproducible local structure proxy, not a claim about major swing reversals.
2. **Formation.** A is the hour before B and C the hour after. Use B's break direction. Require matching 4h direction **at C's close** and `B.low ≤ A.high < C.low ≤ B.high`. B must bridge the separation. No formation can be traded during C. An opposing break at C cannot satisfy this geometry.
3. **Zone and efficiency.** The gap is `(A.high, C.low)`. The demand zone for a long or supply zone for a short extends from `D = min(A.low, B.low)` to `P = A.high`. This includes an adverse excursion by B. Track the lowest directional low of subsequent bars. Clamp the unfilled length to `[0, C.low − P]` using that low minus P. A partial fill is still waiting. Do not enter at the middle of the gap or assume it must fill.
4. **Wait.** Process the next 96 closed 15m bars at most. First cancel on neutral or opposite 4h direction, or an opposite 1h break confirmed at that close. Initialize the running target to `max(B.high,C.high)`. While a bar's low exceeds P, update the target with its high. A first bar wholly below P invalidates the opportunity. The first bar spanning P starts the reaction and freezes the target **before** that bar. Ignore later extensions.
5. **Reclaim.** Allow four bars including contact, bounded by the original expiry. On each, update the adverse extreme from D and reaction lows. A close strictly below D fails the zone. A wick through D alone can recover. Any high at or above the frozen target during the reaction cancels the setup, even on a reclaim bar. This avoids assuming a favorable intrabar sequence. The first close strictly above P confirms the signal. A close at P waits. Process the last eligible bar before expiry. Never retry a consumed zone.
6. **Levels.** Use the frozen target and a stop one tick beyond the adverse extreme. There is no entry on a zone failure. Only a new independently confirmed formation can qualify.

### B · Sweep and return

At each UTC 4h boundary, take the just-completed range `[L,H]` and direction. Skip zero direction or zero width. Use that frozen range for the next 16 complete 15m bars.

- Cancel on a high at or above H before or during the first breach of L. This covers both boundaries in one candle. A low equal to L does not breach it.
- The first low strictly below L consumes the attempt. Require `L ≤ open ≤ H`, `L < close < H` on that same bar and unchanged direction at that close. No delayed recovery or second attempt. A close through L is a failed support test, never an automatic short.
- The target is H. The stop is one tick beyond the breach low. At the 16th close evaluate the old range with the refreshed direction, retire it and initialize the next range. No candle can test the range it just created.

### Context that does not vote

Use these read-only tags to explain a candidate. None can rescue, veto or multiply a signal. No additional score. Compute from the last 96 completed 15m bars visible **before** first contact or breach and freeze the references. Evaluate the reaction against those references. Missing references mean no tag.

| Concept | Deterministic interpretation | Why it stays separate |
|---|---|---|
| Equal highs / lows | A pivot strictly exceeds both neighboring highs or is below both neighboring lows. It is known one bar later. Use the latest two same-side pivots if within one applicable tick. A sweep must exceed the outer extreme and close back inside the inner one. | Price similarity does not measure resting stops. |
| Trend liquidity | Project the line through the last two rising lows or falling highs by bar index. Require no intervening close through the line from the second pivot's confirmation onward before contact. Tag a wick beyond it that closes back across it. | An extrapolated line can break while hourly structure holds. |
| Inducement | For A, the last confirmed directional pivot low formed after C and strictly between P and the frozen target. Tag only if intact until the reaction, then pierced and reclaimed by signal close. Mirror with highs for shorts. | Records an observable internal sweep. No inference about intent. |
| Premium / discount | Freeze A's range from D to its target, or B's prior range. In ordinary prices classify the signal close relative to the midpoint as premium, discount or midpoint. Flag outside-range closes separately. | The cost screen already measures remaining room. |
| Momentum and top-down context | One completed 24h move, updated on the 4h clock. The break and reaction supply the local evidence. | Adding candle-body scores or more correlated timeframes would duplicate the same move. |

A sweep on one timeframe may coexist with a break on another. Only the specified timeframe controls its own state. A missing imbalance blocks A alone. An exhausted gap retires its entry opportunity after the reaction deadline. Efficiency here means wick coverage, not market-wide informational efficiency.

## 3. From signal to simulated position

**Order of events.** For each timestamp settle existing exposure and any due funding as specified below, complete bars, update context, advance existing candidates, then create new ones. On a shared candle, invalidation precedes confirmation. Keep up to 24 independent hourly A candidates or one B range per symbol. If several A signals qualify together, evaluate all, choose the oldest valid formation, then stable ID. Consume all confirmations even when blocked. No retries after a rejected order.

**State.** Waiting → reacting (A only) → confirmed → pending → open → closed. Terminal alternatives include invalidated, expired, rejected or blocked. Key a setup by rule version, experiment, symbol, side and UTC close of C or reference range. Assign exactly one entry intent and one closing record per ID per run. Ignore duplicates. Different input for an existing bar requires replay from the last clean checkpoint. Never append a second decision.

**Cost screen.** Use the price tick applicable at confirmation. In directional prices round the adverse extreme down to a valid tick and subtract one tick. Round the target down to the grid. In ordinary prices this puts a short stop above its extreme and rounds its target up. For a reference price `p` in ordinary units, simulate a buy at `ceilTick(p × 1.0002)` and a sale at `floorTick(p × 0.9998)`. Charge `f = 0.0005` on each fill's absolute notional. These are fixed research assumptions for spread, impact and taker fees. They are not a Binance fee quote.

Let `d` be +1 long or −1 short. Let E, S and T be adverse modeled fills at the signal close, stop trigger and target trigger, respectively, expressed in positive prices.

- Unit risk `R = d × (E − S) + f × (E + S)`.
- Unit reward `G = d × (T − E) − f × (E + T)`.
- Require the stop and target to bracket E strictly, and `G ≥ R > 0`. An equal net payoff just limits the modeled break-even win rate to 50% before gaps and funding. It does not imply an edge. Never use future settled funding to qualify an entry.

**Sizing.** Start a paired test with 10,000 USDT, two independent 5,000 USDT allocations and no transfers. Single-symbol comparisons use the same 5,000 allocation. For current positive allocation equity W, floor `min(0.0025 × W / R, 0.95 × W / E, applicable maximum quantity)` to the valid quantity grid. Reject zero, below-minimum quantity or notional, invalid price, unavailable contract, insufficient collateral or missing effective filters. Never round up. One pending or open position per symbol, no pyramiding or compounding between assets. This limits planned simultaneous stop risk to 0.25% of combined equity and leaves a collateral buffer. Gaps, fees, funding and liquidation can exceed the budget.

**Entry and exits for the full simulator.** These differ deliberately from the inexpensive Phase 2 event study.

1. Commit quantity and levels at decision time t. Simulate a market entry at the first 1m open at t + 60 seconds with adverse rounding. The one-minute delay is a reproducible latency allowance. No checking that minute's future range or resizing after seeing its open. Recheck exchange and collateral eligibility for the fixed size. If rejected log it. Never cancel just because the market moved against the trade.
2. Activate a reduce-only simulated stop and target immediately. Trigger on contract prices and charge taker costs on exits. If the entry reference already crossed either level, model an immediate round trip at that reference with both costs. For a later gap through a stop use the worse open. For a gap through a target cap improvement at the target. Otherwise use the first touched trigger. If both are reached in a 1m candle and the open establishes neither, stop first. Log every such collision.
3. No discretionary trailing, partial exits, stop widening, reversing or new context exits. Flatten any remainder at the open exactly 24 hours after entry, after checking that open for crossed levels. This bounds exposure to the horizon of the direction hypothesis. Record open equity at a reporting cutoff without inventing a close. A pending entry outside the requested range remains unfilled.
4. Post funding once per actual settlement timestamp to positions held immediately before it. Cash change is `−d × quantity × settlement mark × signed rate`. At identical timestamps fund the carried position before closing it, then process new entries. If the funding instant falls inside an unresolved entry or exit minute, require finer evidence or flag the run indeterminate. Never assume eight-hour spacing or zero missing rates.
5. Mark open exposure each completed minute with synchronized mark prices and after each cash event. Count net closed P&L after both fees and all funding. Sum simultaneous account marks before updating combined drawdown. Use the exchange's dated margin rules. A possible unresolved liquidation, missing mark or missing rule snapshot invalidates an execution-grade result.

**Failure handling.** Suspend new intents during gaps, stale feeds, clock disagreement, invalid filters and repair. Recover contiguous history, finalize once, reconcile existing simulated exposure first. Never send a late live intent on a historical signal. Label missed decisions separately. Testing a recovered historical stream must reproduce uninterrupted research results. Real orders, leverage configuration and private account calls remain disabled.

## 4. Phase 3 handoff

Keep the strategy clock independent of the UI. Replace the current display-interval session wiring in `src/main.ts` with a common stream of timestamped market events. Keep `src/core.ts` metrics, pass actual starting allocation instead of the existing fixed 10,000 and restore the entire simulator on rewind in `src/history.ts`. Bounded replay display history is insufficient for account reconstruction. Keep only rolling windows, active setups, positions and incremental totals in the hot path.

Emit a reason record with ID, source times, known-at time, direction, levels, tags, invalidation, modeled costs, budget, quantity, actual simulated fills, funding and exit cause. Filter every overlay and reason by known-at time, including parent confirmations. Distinguish waiting, confirmed pending, open and closed states. Reuse `src/draw.ts` with selectable scale-only prices. No manual drawing panel. Backtest must remain chart-free.

**Minimum acceptance cases** are in [the validation protocol](research/VALIDATION.md). Research implementation and validation can proceed without enabling any strategy.
