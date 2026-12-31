import test from 'node:test'
import assert from 'node:assert/strict'
import { Session, Ledger, candle, validatePage } from '../src/core.ts'
import { Replay, scan } from '../src/history.ts'

const row = (t: number) => [t * 1000, '10', '12', '9', '11', '2', (t + 60) * 1000 - 1]
const m = { symbol: 'BTCUSDT', interval: '1m' } as const
const signal = new AbortController().signal
function source(t: test.TestContext) {
  return t.mock.method(globalThis, 'fetch', async (url: string) => {
    const p = new URL(url).searchParams,
      start = Number(p.get('startTime')) / 1000,
      n = Number(p.get('limit'))
    assert.ok(n <= 499)
    assert.equal(Number(p.get('endTime')), (start + 60 * n) * 1000 - 1)
    return Response.json(Array.from({ length: n }, (_, i) => row(start + i * 60)))
  })
}
test('reject invalid OHLC, misaligned open, wrong end and missing or repeated bars', () => {
  assert.throws(() => candle(row(61), 60))
  for (const [i, bad] of [
    [2, '8'],
    [1, 'NaN'],
    [5, '-1'],
    [6, 120000],
  ]) {
    const r = row(60)
    r[Number(i)] = bad
    assert.throws(() => candle(r, 60))
  }
  for (const rows of [[row(60)], [row(60), row(60)], [row(60), row(180)]])
    assert.throws(() => validatePage(rows, 60, 60, 2))
})
test('only closed candles advance the clock, exactly once', () => {
  const s = new Session(60),
    b = candle(row(60), 60)
  assert.throws(() => s.advance(b, 119.999))
  s.advance(b, 120)
  assert.throws(() => s.advance(b, 120))
  assert.throws(() => s.advance(candle(row(180), 60), 240))
  assert.equal(s.count, 1)
  assert.equal(s.ledger, undefined)
})
test('net, win rate, profit factor, marked drawdown and flat closes', () => {
  const l = new Ledger(1000)
  assert.equal(l.metrics().factor, null)
  l.mark(1100, 100)
  assert.equal(l.metrics().factor, Infinity)
  l.mark(880)
  l.mark(1050, -50)
  l.mark(1050, 0)
  assert.deepEqual(l.metrics(), { net: 5, winRate: 100 / 3, factor: 2, drawdown: 20, closed: 3 })
})
test('independent sessions share the same deterministic consumer', () => {
  const run = (bar, ledger) => ledger.mark(10000 + bar.time, 60)
  const a = new Session(60, run),
    b = new Session(60, run),
    bar = candle(row(60), 60)
  a.advance(bar, 120)
  assert.equal(b.ledger?.metrics().closed, 0)
  b.advance(bar, 120)
  assert.deepEqual(a.ledger?.metrics(), b.ledger?.metrics())
})
test('replay reveals one closed candle at a time, rewinds across pages and stops at the exchange clock', async (t) => {
  source(t)
  const r = new Replay(m, 60, 601 * 60 + 20)
  for (let i = 1; i <= 501; i++) assert.equal((await r.next(signal))?.time, i * 60)
  for (let i = 0; i < 4; i++) r.previous()
  assert.equal(r.at, 497 * 60)
  for (let i = 498; i <= 600; i++) assert.equal((await r.next(signal))?.time, i * 60)
  assert.equal(await r.next(signal), undefined)
  assert.equal(r.session.count, 600)
  assert.throws(() => new Replay(m, 601 * 60, 601 * 60 + 20))
})
test('scan uses exclusive end and retains no candle array', async (t) => {
  const fetch = source(t)
  const r = await scan(m, 60, 2002 * 60, 2002 * 60, signal, () => {})
  assert.equal(fetch.mock.callCount(), 5)
  assert.equal(r.count, 2001)
  assert.equal(r.last, 2001 * 60)
  assert.equal('tail' in r, false)
  assert.equal(r.ledger, undefined)
  await assert.rejects(scan(m, 60, 180, 179, signal, () => {}))
})
test('abort stops the next page and prevents a partial result', async (t) => {
  source(t)
  const c = new AbortController()
  await assert.rejects(
    scan(m, 60, 600 * 60, 600 * 60, c.signal, () => c.abort()),
    { name: 'AbortError' },
  )
})

test('a websocket gap forces REST reconciliation before advancing the session', async (t) => {
  const { stream } = await import('../src/feed.ts')
  const ac = new AbortController()
  const clock = { now: 60000 }
  const session = new Session(60)
  const updates: number[] = []
  let socket: FakeSocket
  class FakeSocket {
    onmessage?: (event: { data: string }) => void
    url: string
    constructor(url: string) {
      this.url = url
      socket = this
    }
    close() {}
    emit(t: number, x: boolean) {
      const [ms, o, h, l, c, v, T] = row(t)
      this.onmessage?.({
        data: JSON.stringify({ E: ms, k: { t: ms, o, h, l, c, v, T, s: m.symbol, i: m.interval, x } }),
      })
    }
  }
  const old = globalThis.WebSocket
  globalThis.WebSocket = FakeSocket as any
  let retry: () => void
  globalThis.window = {
    setTimeout: (fn, ms) => {
      if (ms === 5000) retry = fn
      return 0
    },
  } as any
  t.after(() => {
    ac.abort()
    globalThis.WebSocket = old
    delete globalThis.window
  })
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.endsWith('/time')) return Response.json({ serverTime: clock.now * 1000 })
    const q = new URL(url).searchParams
    return Response.json(
      Array.from({ length: Number(q.get('limit')) }, (_, i) =>
        row(Number(q.get('startTime')) / 1000 + i * 60),
      ),
    )
  })
  stream(m, ac.signal, {
    last: () => session.last,
    bar: (b, closed) => {
      updates.push(b.time)
      if (closed) session.advance(b, b.time + 60)
    },
    status: () => {},
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert.match(socket.url, /market\/ws\/btcusdt@kline_1m$/)
  socket.emit(60000, true)
  socket.emit(60000, true)
  assert.equal(session.count, 499)
  socket.emit(60120, false)
  assert.equal(updates.at(-1), 60000)
  clock.now = 60120
  retry()
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(updates.slice(-2), [60060, 60120])
  assert.equal(session.last, 60060)
})

test('picked candle is the first visible close, isolated from context and later candles', async (t) => {
  source(t)
  const r = new Replay(m, 600, 795)
  assert.throws(() => r.startAt(candle(row(660), 60)))
  r.startAt(candle(row(600), 60))
  assert.equal(r.at, 600)
  assert.equal(r.session.count, 1)
  assert.equal(r.canRewind, false)
  assert.throws(() => r.startAt(candle(row(600), 60)))
  assert.equal((await r.next(signal))?.time, 660)
  r.previous()
  assert.equal(r.at, 600)
  assert.throws(() => new Replay(m, 780, 795))
})
test('selection alone determines which annotation prices appear', async () => {
  const { priceLevels } = await import('../src/draw.ts')
  const a = { t: 60, p: 102 },
    b = { t: 120, p: 108 },
    c = { t: 60, p: 100 }
  assert.deepEqual(priceLevels(), [])
  assert.deepEqual(
    priceLevels({ type: 'long', points: [a, b, c], created: 60 }).map((x) => x.price),
    [102, 108, 100],
  )
  assert.deepEqual(
    priceLevels({ type: 'box', points: [a, b], created: 60 }).map((x) => x.price),
    [102, 108],
  )
  assert.equal(priceLevels({ type: 'fib', points: [a, b], created: 60 })[3].price, 105)
})
