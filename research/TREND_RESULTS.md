# Study C · A positive balance with weak evidence

**Keep the app flat.** The 10,000 USDT paper account ended 2023 at 10,096.99 after two years. Its 29 completed trades lost 22.06. Two open positions contributed 119.06 at the final mark. Open gains count toward equity, but their eventual exits are unknown. Ignoring open trades can also bias a trend study because winning positions may stay open a long time.

The [rules and rejection criteria](TREND_PLAN.md) were recorded in `53d400d` before computing C's outcomes. The same development years had already been used for [A and B](FINDINGS.md). No 2024 or later observations were used. No parameter search, asset selection or profit target was added after this run.

## Two years from 1 January 2022, UTC

| Account | Net return | Win rate | Profit factor | Max observed drawdown | Closed trades | Mean net R | Time invested |
|---|---:|---:|---:|---:|---:|---:|---:|
| BTC | +1.525% | 21.43% | 1.040 | 2.252% | 14 | +0.047 | 57.29% |
| ETH | +0.415% | 26.67% | 0.780 | 2.384% | 15 | −0.137 | 64.62% |
| Combined | +0.970% | 24.14% | 0.902 | 2.296% | 29 | −0.049 | 60.96% |

Returns and drawdowns use equity marked each minute. Trades, win rate, profit factor and R include only closes. R normalizes each net result by its own planned stop loss. Combined drawdown uses simultaneous account values. Exposure is the fraction of account-minutes with a position at minute end. ETH and combined drawdowns are lower bounds due to missing marks.

| USDT | Closed longs | Closed shorts | Still open | Fees paid | Slippage and rounding | Funding received less paid | Net change |
|---|---:|---:|---:|---:|---:|---:|---:|
| BTC | +12.88 (6) | −8.70 (8) | +72.06 | 2.53 | 1.02 | −14.35 | +76.24 |
| ETH | −59.06 (8) | +32.82 (7) | +47.00 | 2.36 | 0.96 | −12.19 | +20.75 |

Costs are already included. The slow approach reduced turnover to 29 closes across both assets. Net funding cost 26.55 USDT, almost four times the 6.88 paid in fees and modeled price friction. Low turnover alone does not solve carrying cost. Gains from simultaneous BTC and ETH positions are weak evidence of independent success.

| Marked return | 2022 | Q1 | Q2 | Q3 | Q4 | 2023 | Q1 | Q2 | Q3 | Q4 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| BTC (%) | −0.14 | −0.31 | +0.87 | −0.59 | −0.10 | +1.67 | +0.60 | −0.33 | +0.19 | +1.21 |
| ETH (%) | +0.28 | +0.16 | +0.87 | −0.45 | −0.29 | +0.14 | −0.30 | −0.37 | −0.13 | +0.94 |
| Combined (%) | +0.07 | −0.08 | +0.87 | −0.52 | −0.20 | +0.90 | +0.15 | −0.35 | +0.03 | +1.08 |

Cash returned 0%. Holding the perpetual long from the first delayed minute, capped at 95% of initial equity without rebalancing, returned −15.74% for BTC and −41.06% for ETH. Observed drawdowns were 66.35% and 74.69%. These controls include fees and funding, have much greater initial exposure and stay open. Beating them alone says little about risk-adjusted skill.

## Attempt to disprove the result

| One change per run | BTC return | BTC mean R | ETH return | ETH mean R |
|---|---:|---:|---:|---:|
| Base | +1.525% | +0.047 | +0.415% | −0.137 |
| Fee 10 bp per side | +1.423% | +0.024 | +0.351% | −0.150 |
| Slippage 4 bp per side | +1.454% | +0.037 | +0.392% | −0.142 |
| Delay two minutes | +1.563% | +0.052 | +0.442% | −0.130 |

ETH failed the closed expectancy requirement in every case. Removing each asset's best closed gain from ending equity without resizing leaves BTC +17.51 USDT and ETH −24.14. Median quarterly returns were +0.046% and −0.210%. Even BTC earned just 4.18 USDT on completed trades. Twenty-nine trades, some overlapping across markets, cannot establish durable profitability. These checks reject promotion. They do not establish that trend following always fails.

## Audit and reproduction

- The open positions were both long, BTC from 23 October 2023 and ETH from 24 October. No forced exits or future prices enter ending equity. The best closed BTC trade earned 58.73 USDT. The best closed ETH trade earned 44.89.
- Used 2,102,400 development contract minutes plus 61 days of warm-up per market. Verified [Binance archive](https://github.com/binance/binance-public-data) checksums. Recovered five missing mark days from daily archives, BTC on 31 July 2022 and both markets on 2 October 2022 and 24 February 2023. Eleven ETH marks on 12–13 July 2022 remained missing in monthly, daily and REST records while invested. Skip just those valuations. No decision, stop check, fill, funding or quarter boundary used a missing mark.
- Checked every contract day with a zero-volume minute against [Binance USDⓈ-M REST](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data). REST replaced 99 BTC minute OHLC records on 10 November 2023 and five ETH records on 14 November 2023. Each market retained 83 zero-volume minutes with no fills. The rerun matched the uncorrected trade ledger and reported metrics. A separate cross-check against the earlier 140,160 monthly 15m bars found seven BTC disagreements on 10 November and one ETH open differing by a cent on 1 May 2022. Use the reconciled minute series for C. Treat the original A/B files as a frozen diagnostic only.
- Read 2,190 settlements per symbol. For 2,005 per symbol the API omitted the settlement mark. Use that minute's opening mark as a proxy, [applying the signed funding rate](https://www.binance.com/en/support/faq/detail/98488a516eb84e3eb34605683dffd554) to carried exposure. BTC had 1,252 payments or receipts and ETH 1,413. Zero settlement/fill collisions, pending orders at cutoff or size rejections. Historical margin and exchange filters remain incomplete. Taker fees, adverse fills and settlement marks are approximations. This is an exploratory simulation, without order book or liquidation reconstruction.

Run `python3 -B -m unittest discover -s research`, then `python3 -B research/trend.py /tmp/candrith-trend --fetch` with Python 3.10+ and standard library only. Omit `--fetch` to reuse cached files. The script prints the per-market input fingerprints, every base close, quarterly and annual returns and all stress cases. Changed public data requires another recorded run.

| Input fingerprint | SHA-256 over archive names and checksums, settlement fields and replacement REST rows in read order |
|---|---|
| BTC | `8f55e3cf0486c917c290a986a71e97d61be1d89d2744e7eef201b92a354730ee` |
| ETH | `e34418c6d1bd39ce053c74e2406598e331d3e6701f281a514cab91a41ec2bcfb` |
