import { candle, floor, intervals, validatePage, type Bar, type Market } from './core.ts'

async function get(path: string, signal: AbortSignal) {
  const response = await fetch('https://fapi.binance.com/fapi/v1/' + path, {
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  })
  if (!response.ok) throw Error('Binance HTTP ' + response.status)
  return response.json()
}
export async function exchangeTime(signal: AbortSignal) {
  const { serverTime } = await get('time', signal)
  if (!Number.isSafeInteger(serverTime) || serverTime <= 0) throw Error('Invalid exchange clock')
  return serverTime / 1000
}

export async function page(m: Market, start: number, count: number, signal: AbortSignal) {
  const step = intervals[m.interval]
  if (count < 1 || count > 499 || !Number.isInteger(count) || start % step) throw Error('Invalid range')
  const query = new URLSearchParams({
    ...m,
    startTime: String(start * 1000),
    endTime: String((start + step * count) * 1000 - 1),
    limit: String(count),
  })
  return validatePage(await get('klines?' + query, signal), step, start, count)
}

export async function* history(m: Market, from: number, until: number, signal: AbortSignal) {
  const step = intervals[m.interval]
  for (let t = from; t < until; t += 499 * step) {
    const bars = await page(m, t, Math.min(499, (until - t) / step), signal)
    signal.throwIfAborted()
    yield bars
  }
}

type Handlers = {
  last: () => number | undefined
  bar: (bar: Bar, closed: boolean) => void
  status: (message: string, ok?: boolean) => void
}

// A REST snapshot starts at the first unconfirmed open. A missing final
// websocket event forces a fresh snapshot before accepting the next bar.
export function stream(m: Market, signal: AbortSignal, h: Handlers) {
  const step = intervals[m.interval]
  let socket: WebSocket | undefined,
    timer = 0,
    failures = 0,
    quiet = 0,
    lastEvent = 0
  function stop() {
    clearTimeout(timer)
    clearTimeout(quiet)
    if (socket) {
      socket.onerror = socket.onclose = socket.onmessage = null
      socket.close()
      socket = undefined
    }
  }
  signal.addEventListener('abort', stop, { once: true })
  function retry(reason: string) {
    stop()
    if (signal.aborted) return
    const wait = Math.min(60, 5 * 2 ** Math.min(4, failures++))
    h.status(reason + ' · Retry in ' + wait + 's')
    timer = window.setTimeout(sync, wait * 1000)
  }
  function watchdog() {
    clearTimeout(quiet)
    quiet = window.setTimeout(() => retry('Stream stalled'), 15000)
  }
  async function sync() {
    try {
      const now = floor(await exchangeTime(signal), step)
      const first = h.last() === undefined ? now - 498 * step : h.last()! + step
      if (first > now) throw Error('Clock mismatch')
      for await (const batch of history(m, first, now + step, signal)) {
        for (const b of batch) h.bar(b, b.time < now)
      }
      signal.throwIfAborted()
      failures = 0
      h.status('Connecting stream')
      socket = new WebSocket(
        'wss://fstream.binance.com/market/ws/' + m.symbol.toLowerCase() + '@kline_' + m.interval,
      )
      socket.onclose = () => retry('REST snapshot')
      socket.onerror = () => retry('REST snapshot')
      watchdog()
      socket.onmessage = (event) => {
        try {
          const { k, E } = JSON.parse(event.data)
          if (k.s !== m.symbol || k.i !== m.interval || !Number.isFinite(E) || typeof k.x !== 'boolean')
            throw Error()
          if (E < lastEvent) return
          lastEvent = E
          const b = candle([k.t, k.o, k.h, k.l, k.c, k.v, k.T], step)
          const next = h.last()! + step
          if (b.time < next) return
          if (b.time !== next) {
            retry('Repairing gap')
            return
          }
          h.bar(b, k.x)
          watchdog()
          h.status('Streaming', true)
          failures = 0
        } catch {
          retry('Invalid stream data')
        }
      }
    } catch (e) {
      if (!signal.aborted) retry(e instanceof Error ? e.message : 'Connection error')
    }
  }
  void sync()
}
