# Candrith

A chart-first workspace for Binance USDⓈ-M BTCUSDT and ETHUSDT perpetual contracts.

Phase 2 tested three [price-action hypotheses](STRATEGY.md) on 2022–23 Binance data. The [two intraday studies](research/FINDINGS.md) failed the cost screen. The [slower breakout study](research/TREND_RESULTS.md) ended positive only with open positions included and failed the [validation criteria](research/VALIDATION.md). The app still provides charts, replay and data checks only. No exchange keys, trade signals or live orders.

## Run locally

Use Node 22.13+ or 24. Run `npm ci`, then `npm run dev`. The browser needs access to Binance Futures REST and WebSocket endpoints. Run `npm test`, `npm run build` and `npm run bench` for validation. Vercel runs the tests and Vite build, then serves the static `dist` directory. No environment variables are required.

## Use the chart

- **Live** starts at BTCUSDT, 1h. Choose the contract and timeframe in the top bar. Drag to pan, scroll or pinch to zoom, drag the price scale to adjust it and use Auto or Reset to restore the view. **Load earlier** adds up to 499 older candles to the left of the chart while preserving the viewport. This is display history only. It never enters the session clock, strategy inputs or backtest range.
- **Replay** opens paused with the picker off. Press **Select bar**, then click or tap a closed candle to make it the last visible bar. Press **Select bar** again or Escape to cancel selection and stay in Replay. For a specific date, enter the candle open time in UTC and press Load. The date option also loads 300 earlier context bars. Space toggles playback, arrow keys step through the replay. The last available close is fixed at load. Timeframe changes align to the latest completed candle at the same cutoff. Returning to an existing session restores its paused state.
- **Backtest** runs a paginated scan with no chart, playback delay or retained candle array. Start is inclusive and End exclusive, both in UTC and rounded down to timeframe boundaries. For now the report validates coverage only. Trading performance remains unavailable until a strategy is installed.
- **Annotations** are reserved for strategy output. Select one to display its prices on the right scale. Click away or press Escape to clear the labels. There is no manual drawing panel.
- Session state lives in the tab. Refreshing clears the workspace. Missing or restricted data is reported, with no sample feed in the application.

## Architecture and decisions

- `src/feed.ts` uses public [USDⓈ-M klines](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data) and [market streams](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/ws-streams/market). A REST snapshot and exchange clock establish the closed boundary. Only final events advance the session. A gap or silent socket triggers a REST repair from the first unconfirmed open. Changing sessions aborts pending requests.
- `src/core.ts` validates ordered OHLCV and holds the session clock and incremental ledger. `src/history.ts` pages at most 499 candles at a time. Replay releases one closed candle per step. The chart never receives prefetched future candles. Rewind retains roughly 4,500–5,000 revealed candles. Scans release each batch after processing.
- `src/chart.ts` handles [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/), incremental bar updates and a 12,000-bar display limit. `src/draw.ts` stores time and price anchors on an SVG overlay. `src/main.ts` coordinates controls, metrics and per-market mode state.
- Net return uses marked equity relative to starting equity. Maximum drawdown is the greatest percentage drop from a running equity peak. Win rate counts positive net closes over all closes including flat trades. Profit factor divides total positive net P&L by absolute negative net P&L. Wins with no losses give infinity. Undefined values display a dash. No strategy is installed, so only the zero closed-trade count is available.
- No backend, database, authentication or execution service is needed for this phase. A closed tab stops monitoring. Never put API secrets in the browser.

## Validation and roadmap

Phase 1 checks include malformed pages, duplicates, gap repair, replay boundaries, cancellation, isolation and ledger arithmetic. Browser smoke checks covered both live symbols, a 720-bar ETH historical scan, cursor-based replay, selection-only price labels, a chart-free report and mobile layout. The local Node 24 benchmark took about 54 ms median for 525,946 synthetic candles over nine runs, excluding network, rendering, order simulation and strategy work. A separate headless Chromium zoom test with 499 captured hourly candles at 1366 × 768 recorded about 16.7 ms median and p95 frame intervals over 100 frames. These are local measurements, not guarantees.

Run the optional offline research checks with `python3 -B -m unittest discover -s research`. Python is only used for research and is absent from the app build. The [recorded study plan](research/PLAN.md) separates the initial hypothesis from later analysis.

Phase 3 should start with a shared paper simulator and deterministic replay restoration. Keep all three experiments disabled. Phase 4 covers execution realism, walk-forward tests and sensitivity. Preserve later data until the development gate passes. Real orders require separate explicit authorization.
