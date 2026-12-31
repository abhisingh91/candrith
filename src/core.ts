export const intervals = {
  '1m': 60,
  '3m': 180,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '2h': 7200,
  '4h': 14400,
  '6h': 21600,
  '12h': 43200,
  '1d': 86400,
} as const
export type Interval = keyof typeof intervals
export type Market = { symbol: 'BTCUSDT' | 'ETHUSDT'; interval: Interval }
export type Mode = 'Live' | 'Replay' | 'Backtest'
export type Bar = Readonly<{
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}>
export const floor = (t: number, step: number) => Math.floor(t / step) * step

export function candle(row: unknown[], step: number): Bar {
  const [ms, o, h, l, c, v, end] = row
  const time = Number(ms) / 1000,
    open = Number(o),
    high = Number(h),
    low = Number(l),
    close = Number(c),
    volume = Number(v)
  if (
    !Number.isSafeInteger(time) ||
    time <= 0 ||
    time % step ||
    end !== (time + step) * 1000 - 1 ||
    ![open, high, low, close, volume].every(Number.isFinite) ||
    low <= 0 ||
    low > Math.min(open, close) ||
    high < Math.max(open, close) ||
    volume < 0 ||
    v == null ||
    v === ''
  )
    throw Error('Invalid Binance candle')
  return { time, open, high, low, close, volume }
}

export function validatePage(rows: unknown[][], step: number, start: number, count: number) {
  if (rows.length !== count) throw Error('Incomplete history. Check dates and retry.')
  return rows.map((row, i) => {
    const bar = candle(row, step)
    if (bar.time !== start + i * step) throw Error('Gap or duplicate in market data')
    return bar
  })
}

// Account events carry marked equity and, on a close, net P&L after all costs.
export class Ledger {
  private equity: number
  private peak: number
  private drawdown = 0
  private wins = 0
  private grossWin = 0
  private grossLoss = 0
  private closed = 0
  private initial: number
  constructor(initial: number) {
    if (!Number.isFinite(initial) || initial <= 0) throw Error('Invalid equity')
    this.initial = this.equity = this.peak = initial
  }
  mark(equity: number, closedPnl?: number) {
    if (!Number.isFinite(equity) || (closedPnl !== undefined && !Number.isFinite(closedPnl)))
      throw Error('Invalid account event')
    this.equity = equity
    this.peak = Math.max(this.peak, equity)
    this.drawdown = Math.max(this.drawdown, (100 * (this.peak - equity)) / this.peak)
    if (closedPnl === undefined) return
    this.closed++
    if (closedPnl > 0) {
      this.wins++
      this.grossWin += closedPnl
    } else this.grossLoss -= closedPnl
  }
  metrics() {
    return {
      net: (100 * (this.equity - this.initial)) / this.initial,
      winRate: this.closed ? (100 * this.wins) / this.closed : null,
      factor: this.grossLoss ? this.grossWin / this.grossLoss : this.grossWin ? Infinity : null,
      drawdown: this.drawdown,
      closed: this.closed,
    }
  }
}

// Only a finalized, contiguous bar can advance a session. No strategy is installed.
export class Session {
  last?: number
  count = 0
  ledger?: Ledger
  private step: number
  private consume?: (bar: Bar, ledger: Ledger) => void
  constructor(step: number, consume?: (bar: Bar, ledger: Ledger) => void) {
    this.step = step
    this.consume = consume
    if (consume) this.ledger = new Ledger(10000)
  }
  advance(bar: Bar, availableUntil: number) {
    if (!Number.isFinite(availableUntil) || bar.time + this.step > availableUntil)
      throw Error('Unclosed candle')
    if (this.last !== undefined && bar.time !== this.last + this.step)
      throw Error('Out-of-order session')
    if (this.ledger) this.consume!(bar, this.ledger)
    this.last = bar.time
    this.count++
  }
}
