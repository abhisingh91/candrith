# Validation protocol for the frozen candidates

## Development gate

The [intraday studies](FINDINGS.md) and [multi-day breakout](TREND_RESULTS.md) failed their development gates. The trading policy is flat. Phase 3 may implement the simulator and replay explanations as isolated experiments. Do not spend untouched samples trying to rescue a failed development result. Run the execution checks on fixtures and development years first. If they remain negative, stop that candidate and keep later years sealed. A revision needs an independent rationale, a new version and the full record of prior attempts.

## Deterministic examples

These are synthetic acceptance tests, not historical trades. Prices use decimal arithmetic.

| Situation | Required observation |
|---|---|
| At 11:45 UTC the unfinished 08:00–12:00 bar would reverse bias | Continue using the bar ending 08:00. At 12:00 update the parent before the decision. Omitting one child prevents publication. |
| Previous four-hour band high 3,020. B opens inside and reaches 3,060 | A 3,020 close is no break. A 3,050 close qualifies, but no A setup exists until C closes. A future wick cannot retroactively erase a confirmation. |
| Long A. A spans 2,980–3,000, B low 2,985 and high 3,060, C spans 3,030–3,080 | With the break above and positive context, the gap is 3,000–3,030. A return to 3,010 leaves 10 unfilled. An extension to 3,100 before contact raises the eventual target to 3,100. |
| First contact low 2,990, high 3,055, close 3,005 | At 0.01 tick the stop is 2,979.99. Modeled entry 3,005.61, stop fill 2,979.39, target fill 3,099.38. Planned unit risk is 29.2125. With 5,000 equity and 0.001 quantity step, size is 0.427 if other checks pass. |
| Variant contact also hits 3,100, or closes below 2,980 | Reject before checking the reclaim. A close exactly at 3,000 is still waiting. An otherwise valid recovery on reaction bar five is late. |
| Short B. Negative bias, prior low 60,000 and high 62,000. Open 61,950, high 62,100, low 61,700, close 61,900 | Short confirmation at the bar close, stop 62,100.10 at 0.10 tick, target 60,000. With the same capital and step, quantity is 0.043. A high of 62,000 alone does nothing. |
| Stop and target both cross in one minute with open inside | One stop exit, two fee charges total and one ambiguity record. Opening beyond stop worsens the fill. No second exit or fill at the signal close. |
| Positive funding of 0.01% at a 50,000 mark on 0.02 BTC | A carried long pays 0.10 USDT, a short receives 0.10. A new entry at that timestamp receives neither. A duplicate event does nothing. |
| Insufficient quantity after rounding or missing effective exchange rule | Reject and log the cause. Never increase size to meet a minimum. |
| Rewind before C or before pivot confirmation, switch display timeframe, then advance again | No future drawing or metric appears. Replay restores all positions, setup states, timestamps, P&L and IDs. Loading earlier display candles cannot change them. |

## Phase 3 parity and integrity

1. Reuse the same session origin, inputs, filters and event ordering for Live simulation, Replay and Backtest. Compare ordered decisions, reasons, level changes, fills, funding, positions, per-minute marks and the five dashboard metrics. Rechunk pages and replay at different speeds.
2. Compare every decision prefix with a run that ends there. Corrupt only later candles and assert the prefix is unchanged. Test adjacent interval boundaries, stale updates, mid-order disconnects, gaps, corrected bars and duplicate pages. Restored state must reproduce the full history without duplicate fees.
3. Validate historical filter versions, funding records and mark coverage. Record unresolved minutes and missing metadata explicitly. Never silently drop a bad interval or use a later filter in an earlier run. A coarse simulation must be labeled exploratory.
4. Use separate test accounts for A, B, C and benchmarks. Compare **cash**, **equal-capital buy-and-hold of each perpetual** at the same 95% notional cap with fees and funding, and a **simple directional control**. For the control, follow the same daily move at each 4h boundary, flatten on neutral and reverse on a sign change only. Use the same one-minute delay and 95% cap when opening, with no intraperiod rebalancing. Report exposure and drawdown alongside returns.

## Later evaluation lock

- **Development** covers 2022–23. Record every configuration. Rerun the full paper engine on those years only after the parity tests pass. Require positive mean net R in each asset before opening later data. The observed development probes do not meet that standard.
- **Walk-forward** uses eight consecutive UTC calendar quarters across 2024–25 if eligible. Freeze before the first fold, carry state across contiguous folds and assign trades to their closing quarter. No retraining, threshold selection or overlap of future labels. Report separately by asset, side, quarter and market regime.
- **Regimes** use only information available at entry. For each UTC day, compare the prior 30 complete daily close returns' realized volatility with the median of the previous 365 such daily estimates. Label high or low. Label direction by the sign of the trailing 30-day return. These labels never gate signals.
- **Final chronological check** uses 2026 once. Some late-December charts were seen in Phase 1 smoke tests, so label this retrospective. Reserve the first six full UTC months from January 2027 for prospective confirmation with a pre-frozen version. Never backfill a missed live observation as if observed on time.
- **Sensitivity** changes one assumption at a time. Try 1 and 4 bp adverse execution instead of 2. Double fee burden separately. Change entry lag from 1 to 2 minutes. Compare adverse and favorable collision ordering. Vary direction lookback from six to five or seven parents. For A vary the four-hour structure window to three or five hours. Run all specified alternatives and publish them without choosing a winner. B's reference range stays the previous complete 4h candle.
- **Report** net return, win rate, profit factor, maximum marked drawdown, closed count, mean net P&L divided per trade by its own planned risk, exposure, turnover, open P&L and cost breakdown. Include absolute counts of rejected, missing and ambiguous observations. Resample aligned UTC weeks jointly across assets, 10,000 times with seed 20261231, for descriptive 95% intervals on mean net R and paired mean daily return differences. State dependence limits and avoid treating correlated trades as independent.
- **Do not promote** on a pooled win rate. Require both assets to be positive after costs, a positive lower uncertainty bound for mean net R on each, positive performance under doubled adverse execution, positive median quarterly net return and improvement over the directional control without worse maximum drawdown. Insufficient observations, missing inputs or unstable conclusions mean inconclusive. No result authorizes real trading.
