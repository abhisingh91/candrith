# Phase 2 evidence · BTCUSDT and ETHUSDT

**Neither candidate earns a default allocation.** A lost ground even before costs. B produced more positive than negative-or-flat four-hour observations, but its average move was negative. In a separate stop/target check, B's small gross gain was well below the assumed trading costs. The app remains flat.

## Data and scope

We checked 48 [Binance USDⓈ-M monthly archives](https://github.com/binance/binance-public-data/) against their published checksums. There were 140,160 continuous 15m contract bars, 35,040 per symbol-year. Each year starts fresh. Only 2022 and 2023 were used for these experiments. The [plan](PLAN.md) records which comparisons came later. A's directional study was committed first in `570213e`. The barrier check was exploratory. B was fixed in `6f762ad` after A's disappointing result and before measuring B.

This is an **event study**. Each qualifying event is counted, even if another event overlaps it. There are no account balances, capital constraints, queue positions, funding payments, latency or trade logs. Each observation carries equal weight. Assets and nearby events can be correlated. None of these numbers belong in the performance dashboard.

## What survived the rules?

A had 6,641 hourly breaks, 3,585 bridged gaps, 2,278 aligned formations, 1,189 eligible contacts and 920 reclaims. The payoff screen left 463 events, 216 long and 247 short. Only about 52% of aligned formations reached an eligible contact before cancellation or timeout. This fraction cannot estimate the probability that any gap eventually fills.

B had 8,712 eligible 4h ranges, 2,997 first breaches and 1,544 immediate reclaims. The screen left 1,309 events, 620 long and 689 short. B was precluded once the opposing target had already traded.

The four-hour column measures the signed change from signal close to close 16 bars later. The path columns follow each screened event for up to 96 bars, stopping at the first barrier or using the final close. All figures are arithmetic means in basis points of signal-close notional. **100 bp = 1%.**

| Candidate | Market | Year | Events | 4h move | Path before costs | Path after costs |
|---|---|---:|---:|---:|---:|---:|
| A | BTC | 2022 | 138 | −13.81 | −10.81 | −24.86 |
| A | BTC | 2023 | 89 | −5.79 | −6.62 | −20.66 |
| A | ETH | 2022 | 139 | +14.28 | −6.62 | −20.67 |
| A | ETH | 2023 | 97 | −15.59 | −26.34 | −40.41 |
| **A** | **Both** | **Pooled** | **463** | **−4.21** | **−12.00** | **−26.05** |
| B | BTC | 2022 | 328 | −2.04 | +6.16 | −7.88 |
| B | BTC | 2023 | 297 | +1.68 | +2.85 | −11.18 |
| B | ETH | 2022 | 342 | +0.41 | −3.92 | −17.98 |
| B | ETH | 2023 | 342 | −6.84 | +0.16 | −13.90 |
| **B** | **Both** | **Pooled** | **1,309** | **−1.81** | **+1.21** | **−12.84** |

- **A.** The median four-hour move was −6.50 bp. Even ETH in 2022, the only positive four-hour cell, lost ground with the proposed exits. Room to a favorable target was a poor proxy for reaching it.
- **B.** 705 of 1,309 four-hour moves were positive and the median was +5.31 bp. Larger adverse changes outweighed the typical improvement. The mean stop/target path could afford about 1.21 bp in total friction at unchanged fills. The assumed round trip costs about 14 bp. Even removing slippage while retaining the assumed fees would leave a substantial shortfall.
- **Decision.** A fails on direction and path. B fails on cost tolerance. The result is negative after costs for both assets in both years. We did not vary thresholds, remove losing months, claim an inverse edge or open the later evaluation windows. A different idea needs an independently motivated mechanism and a new recorded trial.

### What the path check assumes

For comparability, both path columns use the same signal-close reference, nominal stop and target, subsequent 15m bars, and stop-first order when the open does not resolve an ambiguous bar. There was one collision for A and five for B. Both columns cap gap execution at the trigger, an optimistic stop assumption. The cost column includes 5 bp commission and 2 bp adverse price adjustment per fill plus adverse grid rounding. They are stressable assumptions. This check cannot establish actual fills or prove that a fully simulated strategy must lose.

The script also reports two diagnostic risk multiples. Gross uses target-first collisions and raw stop distance. Friction uses stop-first collisions and cost-inclusive planned risk. They use different denominators, so use the matched basis-point columns above for the cost comparison.

The diagnostic assumes BTC 0.10 and ETH 0.01 USDT price grids for reproducibility. Historical rules changed. Binance [changed the BTC grid](https://www.binance.com/en/support/announcement/detail/81e6795b0bae49828cbd52479094a987) in February 2022 while existing orders could keep earlier prices. [Minimum notionals also changed](https://www.binance.com/en/support/announcement/detail/e4384cba297a4bd2a154be644d5d76f9). Raw candles are preserved as published. Never reject a historical print solely for failing today's order grid. Never present these fixed assumptions as exact historical trading terms.

## Evidence behind the design

| Source | What it supports | Limit |
|---|---|---|
| JeaFx [structure](https://jeafx.com/wp-content/uploads/2025/02/Market-structure-PDF.pdf), [supply and demand](https://jeafx.com/wp-content/uploads/2025/02/Supply-Demand-PDF.pdf), [efficiency](https://jeafx.com/wp-content/uploads/2025/02/Market-Efficiency-PDF.pdf) and [liquidity](https://jeafx.com/wp-content/uploads/2025/02/Liquidity-PDF.pdf) | Separate timeframe context from entries, distinguish a return to an origin from a failed level break. | Educational concepts. The rolling windows, precise levels and execution model are Candrith choices. |
| [Liu and Tsyvinski](https://www.nber.org/papers/w24877) and [Wen et al.](https://doi.org/10.1016/j.najef.2022.101733) | Crypto momentum and intraday reversal can coexist. Test continuation and rejection separately. | No validation of these particular clocks, contracts or entry rules. |
| Osler on [intraday barriers](https://www.newyorkfed.org/research/epr/00v06n2/0007osle.html) and [stop cascades](https://www.newyorkfed.org/research/staff_reports/sr150) | A level can interrupt a move or accelerate it. A wick alone is insufficient. | Foreign exchange findings cannot establish where Binance traders place stops. |
| [Cont, Kukanov and Stoikov](https://arxiv.org/abs/1011.6402) | Actual order flow requires bid, ask and event data. | A three-candle gap cannot identify resting liquidity, unfilled institutional orders or deliberate inducement. |
| [Bailey et al.](https://escholarship.org/content/qt4hn4t174/qt4hn4t174_noSplash_2bb6c5b6dbbb66bcadbc3d0a05e3af6b.pdf) | Record trials and preserve chronological evaluation windows. | A good historical fit alone is weak evidence after repeated searches. |
| Binance [market data](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data), [commission endpoint](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/account) and [funding signs](https://www.binance.com/en/support/faq/detail/98488a516eb84e3eb34605683dffd554) | Keep trade candles, mark prices, order filters, commissions and funding events separate. | Today's metadata and example fees do not reconstruct all past conditions. |

## Reproduction

Python 3.10+ with the standard library only. Run `python3 research/events.py /tmp/candrith-study --fetch` from the repository. Omit `--fetch` to reuse the local cache offline. No keys are used. Public data can be revised. An input mismatch requires a separate run record.

The SHA-256 of the ordered checksum manifest for this run was `396e63702f39525208a68f6485600a891e97b7ff5df3ff73dca7e2a68de20c03`. The diagnostic reads only development archives. Its forward windows are for measuring outcomes and must never enter the app's decision code.
