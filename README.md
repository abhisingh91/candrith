# Candrith

A chart-first workspace for Binance USDⓈ-M BTCUSDT and ETHUSDT perpetual contracts.

Development starts with public market data, drawings, isolated replay and historical evaluation. Strategy research follows infrastructure validation. Simulated execution only. No exchange keys or live orders.

## Run locally

Use Node 22.13+ or 24. Run `npm ci`, then `npm run dev`. The browser needs access to Binance Futures REST and WebSocket endpoints. Run `npm test`, `npm run build` and `npm run bench` for validation. Vercel runs the tests and Vite build, then serves the static `dist` directory. No environment variables are required.

## Use the chart

- **Live** starts at BTCUSDT, 1h. Choose the contract and timeframe in the top bar. Drag to pan, scroll or pinch to zoom, drag the price scale to adjust it and use Auto or Reset to restore the view. Earlier loads another page while preserving the viewport.
- **Draw** by choosing a tool and clicking anchors. For Long or Short, choose entry, target to its right, then stop. These are visual measurements only. Select and drag a drawing or its handles, double-click text to edit, press Escape to cancel, Delete to remove or Ctrl/Cmd+Z to undo.
- **Replay** uses the selected candle's open time in UTC. Load reveals that closed bar with 300 earlier context bars. Space plays or pauses. Left and right arrows step through the replay. Speed is candles per second. The last available close is fixed when loaded. Changing timeframe during replay uses the last completed candle at the same cutoff.
- **Backtest** scans closed bars in a UTC range, including Start and excluding End. Inputs snap down to timeframe boundaries. It validates coverage without playback and displays the last 1,500 bars. A completed data check is not evidence of profitability.
- Drawings and session state live in the tab. A new range starts a fresh drawing set. Refreshing clears the workspace. Missing or restricted data is reported, with no sample feed in the application.

## Architecture and decisions

- `src/feed.ts` uses public [USDⓈ-M klines](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data) and [market streams](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/ws-streams/market). A REST snapshot and exchange clock establish the closed boundary. Only final events advance the session. A gap or silent socket triggers a REST repair from the first unconfirmed open. Changing sessions aborts pending requests.
- `src/core.ts` validates ordered OHLCV and holds the session clock and incremental ledger. `src/history.ts` pages at most 499 candles at a time. Replay releases one closed candle per step. The chart never receives prefetched future candles. Rewind retains roughly 4,500–5,000 revealed candles. Scans discard older chart data as they go.
- `src/chart.ts` handles [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/), incremental bar updates and a 12,000-bar display limit. `src/draw.ts` stores time and price anchors on an SVG overlay. `src/main.ts` coordinates controls, metrics and per-market mode state.
- Net return uses marked equity relative to starting equity. Maximum drawdown is the greatest percentage drop from a running equity peak. Win rate counts positive net closes over all closes including flat trades. Profit factor divides total positive net P&L by absolute negative net P&L. Wins with no losses give infinity. Undefined values display a dash. No strategy is installed, so only the zero closed-trade count is available.
- No backend, database, authentication or execution service is needed for this phase. A closed tab stops monitoring. Never put API secrets in the browser.

## Validation and roadmap

Phase 1 checks include malformed pages, duplicates, gap repair, replay boundaries, cancellation, isolation and ledger arithmetic. Browser smoke checks covered both live symbols, a 720-bar ETH historical scan, all eight drawing tools, replay and mobile layout. The local Node 24 benchmark took about 54 ms median for 525,946 synthetic candles over nine runs, excluding network, rendering, order simulation and strategy work. A separate headless Chromium zoom test with 499 captured hourly candles at 1366 × 768 recorded about 16.7 ms median and p95 frame intervals over 100 frames. These are local measurements, not guarantees.

Next, independently research and specify the strategy in Phase 2. Phase 3 adds a shared decision engine, simulated orders and explanations. Phase 4 tests execution costs, ambiguity, walk-forward performance and sensitivity. Before enabling a stateful engine, implement account and strategy restoration across replay rewinds and compare decisions across all three modes. Real orders require separate explicit authorization.
