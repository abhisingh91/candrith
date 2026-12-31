import { Session, intervals, floor, type Bar, type Market } from './core.ts'
import { history, page } from './feed.ts'

export class Replay {
  private step: number
  private m: Market
  private future: Bar[] = []
  private cursor = 0
  private revealed: Bar[] = []
  private origin: number
  readonly boundary: number
  session: Session
  constructor(m: Market, start: number, now: number) {
    this.m = m
    this.step = intervals[m.interval]
    this.origin = start
    this.boundary = floor(now, this.step)
    if (!Number.isFinite(start) || start % this.step || start >= this.boundary)
      throw Error('Select a closed candle')
    this.session = new Session(this.step)
  }
  get at() {
    return this.session.last ?? this.origin - this.step
  }
  get done() {
    return this.at + this.step >= this.boundary
  }
  get canRewind() {
    return this.revealed.length > 1
  }
  // Start directly from a validated closed candle already visible in the picker.
  startAt(bar: Bar) {
    if (this.session.count || bar.time !== this.origin) throw Error('Unexpected starting candle')
    this.session.advance(bar, this.boundary)
    this.revealed.push(bar)
  }
  async next(signal: AbortSignal) {
    if (this.done) return
    const next = this.at + this.step
    if (this.future[this.cursor]?.time !== next) {
      const batch = await page(this.m, next, Math.min(499, (this.boundary - next) / this.step), signal)
      signal.throwIfAborted()
      this.future = batch
      this.cursor = 0
    }
    const bar = this.future[this.cursor++]
    this.session.advance(bar, next + this.step)
    this.revealed.push(bar)
    if (this.revealed.length > 5000) this.revealed.splice(0, 500)
    return bar
  }
  previous() {
    if (!this.canRewind) return
    const last = this.revealed.pop()!
    if (this.future[this.cursor - 1]?.time === last.time) this.cursor--
    else {
      this.future = [last]
      this.cursor = 0
    }
    // Phase 1 has no open account. Rebuild the clock from its contiguous window.
    this.session = new Session(this.step)
    for (const b of this.revealed) this.session.advance(b, b.time + this.step)
    return last
  }
}

export async function scan(
  m: Market,
  from: number,
  until: number,
  now: number,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const step = intervals[m.interval],
    session = new Session(step)
  if (
    ![from, until, now].every(Number.isFinite) ||
    from % step ||
    until % step ||
    from >= until ||
    until > floor(now, step)
  )
    throw Error('Choose an ordered range of closed candles')
  for await (const batch of history(m, from, until, signal)) {
    for (const b of batch) session.advance(b, b.time + step)
    progress(session.count)
  }
  return session
}
