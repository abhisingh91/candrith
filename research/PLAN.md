# Development question and evaluation lock

This design uses only BTCUSDT and ETHUSDT USDⓈ-M perpetual contract data. Freeze the following before computing event outcomes. Do not optimize the rules on this diagnostic.

## Phase 2 event check

Use Binance's 48 monthly 15m kline archives, January 2022 through December 2023 inclusive. Check checksums and continuity. Use 2022 and 2023 as separate development samples with separate startup. No scan outside them for research.

1. Count close breaks of the previous four completed hourly ranges combined. Require the break hour to open inside the old range. Require an adjacent three-hour wick gap over the preceding hour, bridged by the break candle, and alignment at confirmation with the last six complete UTC 4h candles' net move.
2. Inspect every formation independently, even if another overlaps. Allow 24 hours after confirmation for a full return to the gap's origin and a 15m close back outside within four bars including first contact. Cancel on lost direction, opposite hourly break, missed edge, close through the far side or retest of the frozen target during the reaction.
3. Use the last pre-contact leg extreme since the break as target, and one assumed tick beyond the farthest of base, break and reaction as stop. Count signals with at least equal modeled upside and downside after 5 bp fees and 2 bp adverse execution per side. Assume price steps of 0.10 USDT for BTC and 0.01 for ETH in this diagnostic.
4. For all aligned formations, all reclaims and the cost-screened subset, report the signed simple close-to-close change over the **next four hours** in basis points. One context candle is the chosen horizon. No exits, funding, position sizing or assumed trades. Use full follow-up windows, excluding formations in the final 28 hours net of available closes. A positive result is insufficient to promote this idea. A weak result counts against assuming continuation and must be disclosed.

This is an observational check for frequency and directional follow-through. Events overlap and stages begin at different times. No independent-trial inference, parameter selection or strategy P&L follows from this comparison.

## Amendments after seeing the first event study

**Do not mistake either addition for an untouched evaluation.** The 463 screened A events averaged −4.211 bp over four hours. We then inspected the planned barriers over the next 24 hours using overlapping events and an immediate signal-close reference. Even without costs, mean distance in units of stop risk was negative in all four cells. Keep A unchanged as a comparison, including unfavorable results.

One competing mechanism is worth a separate check. Instead of returning into the origin of a successful break, does the first failed push outside an already known range lead to rotation inside it? JeaFx's liquidity examples motivate this distinction. A sweep is not a reason to reverse A mechanically.

**B, fixed before calculating its counts.** Use the same markets, years, day direction, 15m decisions, price steps, cost screen, 4h mark and 24h path probe as A. Freeze the immediately preceding completed UTC 4h high and low. In an up context, during the next 4h block, retire the opportunity if the high trades first or both extremes trade in the same bar. On the first strict breach of the low require an open inside the old range (endpoints included), a close strictly back inside on that bar, and continued positive context at its close. A mere touch of the low is not a breach. The target is the old high, stop one tick past the probe low. Mirror for down. Ignore flat context. One attempt per block. Include the last child at the boundary, then expire. Require a full 24h after the entire test block so no signal is right-censored. Score all reclaims and the cost-screened subset separately from A.

Stop after these two mechanisms. Do not search periods, add thresholds, reverse losing signals or choose a profitable subset. A positive mean after modeled friction in **each** asset with a positive pooled median four-hour move would justify prioritizing more testing, never live use. Otherwise default to flat. Do not open later windows in Phase 2.
