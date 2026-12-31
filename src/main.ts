import { floor, intervals, Session, type Market, type Mode, type Interval, type Bar } from './core.ts'
import { stream, page, exchangeTime } from './feed.ts'
import { scan, Replay } from './history.ts'
import { el, icon } from './icons.ts'
import { workspace } from './chart.ts'

for (const node of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  node.innerHTML = icon(node.dataset.icon!)
  if (node.title) node.setAttribute('aria-label', node.title)
}
const chart = workspace()
const symbol = el<HTMLSelectElement>('symbol'),
  interval = el<HTMLSelectElement>('interval')
const from = el<HTMLInputElement>('from'),
  until = el<HTMLInputElement>('until'),
  speed = el<HTMLSelectElement>('speed')
const btn = (id: string) => el<HTMLButtonElement>(id)
const progress = el('progress'),
  notice = el('notice'),
  link = el('link')
const dates = new Map<string, { start: string; end: string }>()
const results = new Map<string, { session: Session; start: string; end: string }>()
const checkpoints = new Map<string, { replay: Replay; bars: Bar[] }>()
let m: Market = { symbol: 'BTCUSDT', interval: '1h' },
  mode: Mode = 'Live',
  step = 3600,
  key = ''
let controller = new AbortController(),
  replay: Replay | undefined
let lastClosed: number | undefined
let picking = false
let playing = false,
  timer = 0,
  busy = false,
  loading = false
const stamp = (t: number) => new Date(t * 1000).toISOString().slice(0, 16)
const utc = (t: number) => stamp(t).replace('T', ' ') + ' UTC'
const num = (input: HTMLInputElement) => input.valueAsNumber / 1000
function status(message: string, ok = false) {
  if (link.textContent !== message) link.textContent = message
  link.classList.toggle('ok', ok)
  if (mode === 'Live') notice.textContent = chart.length() ? '' : message
}
function metrics(session?: Session) {
  const stats = session?.ledger?.metrics()
  const pct = (n?: number | null) => (n == null ? '—' : n.toFixed(2) + '%')
  const values = [
    pct(stats?.net),
    pct(stats?.winRate),
    stats?.factor == null ? '—' : stats.factor === Infinity ? '∞' : stats.factor.toFixed(2),
    pct(stats?.drawdown),
    String(stats?.closed ?? 0),
  ]
  document.querySelectorAll('footer b').forEach((b, i) => (b.textContent = values[i]))
}
function playback() {
  btn('pick').classList.toggle('on', picking)
  btn('pick').disabled = loading || busy
  btn('pick').setAttribute('aria-pressed', String(picking))
  btn('play').disabled = picking || !replay || replay.done
  btn('next').disabled = picking || !replay || busy || replay.done
  btn('back').disabled = picking || !replay?.canRewind || busy
  btn('play').innerHTML = icon(playing ? 'pause' : 'play')
  if (replay?.session.last) {
    progress.textContent = utc(replay.at) + (replay.done ? ' · End' : '')
    metrics(replay.session)
  }
}
function pause() {
  playing = false
  clearTimeout(timer)
  playback()
}
function begin() {
  picking = false
  chart.picker()
  from.disabled = until.disabled = false
  pause()
  controller.abort()
  controller = new AbortController()
  busy = loading = false
  replay = undefined
  progress.textContent = notice.textContent = ''
  btn('go').disabled = btn('older').disabled = false
  btn('go').textContent = mode === 'Backtest' ? 'Run' : 'Load'
  metrics()
  playback()
  return controller.signal
}
function problem(e: unknown) {
  const msg = e instanceof Error ? e.message : 'Data unavailable'
  if (mode === 'Backtest') outcome('Range check failed', msg, 'error')
  else notice.textContent = msg
  status('Unavailable')
}
function later() {
  if (playing) timer = window.setTimeout(() => void advance(), 1000 / parseFloat(speed.value))
}
async function advance() {
  if (busy || !replay) return
  busy = true
  const signal = controller.signal
  const current = replay
  playback()
  try {
    const b = await current.next(signal)
    if (signal.aborted) return
    if (b) chart.update(b)
    status('Historical', true)
    notice.textContent = ''
    if (current.done) pause()
    later()
  } catch (e) {
    if (!signal.aborted) {
      pause()
      problem(e)
    }
  } finally {
    if (!signal.aborted) {
      busy = false
      playback()
    }
  }
}
btn('play').onclick = () => {
  if (playing) {
    pause()
    return
  }
  if (!replay || replay.done || busy) return
  playing = true
  playback()
  void advance()
}
btn('next').onclick = () => {
  pause()
  void advance()
}
btn('back').onclick = () => {
  pause()
  if (!busy && replay?.previous()) {
    chart.rewind()
    notice.textContent = ''
    playback()
  }
}
speed.onchange = () => {
  if (playing && !busy) {
    clearTimeout(timer)
    later()
  }
}
document.addEventListener('keydown', (e) => {
  if (mode !== 'Replay' || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)
    return
  if (picking && e.key === 'Escape') {
    cancelPick()
    return
  }
  const action: Record<string, string> = { ArrowLeft: 'back', ArrowRight: 'next', Space: 'play' }
  if (action[e.code]) {
    e.preventDefault()
    btn(action[e.code]).click()
  }
})
function outcome(state: string, detail: string, kind = '') {
  el('state').textContent = state
  el('detail').textContent = detail
  el('outcome').className = kind
}
function showResult(result: { session: Session; start: string; end: string }) {
  metrics(result.session)
  progress.textContent = ''
  outcome(
    result.session.count.toLocaleString() + ' closed candles checked',
    result.start.replace('T', ' ') + ' — ' + result.end.replace('T', ' ') + ' UTC · End excluded',
    'ready',
  )
}
function cancelPick() {
  picking = false
  chart.picker()
  playback()
}
function pickBar(boundary: number) {
  pause()
  picking = true
  notice.textContent = ''
  chart.picker((bar) => {
    const selected = new Replay(m, bar.time, boundary)
    selected.startAt(bar)
    const bars = chart.snapshot()
    // Never give the chart, price scale or legend any later candles.
    const through = (bar.time - bars[0].time) / step + 1
    begin()
    checkpoints.delete(key)
    chart.annotations([])
    chart.set(bars.slice(0, through))
    from.value = stamp(bar.time)
    replay = selected
    status('Historical', true)
    playback()
  })
  playback()
}
btn('pick').onclick = () => {
  if (picking) return cancelPick()
  if (replay) return pickBar(replay.boundary)
  // Before a session starts, Replay displays only confirmed candles.
  const last = chart.last()
  if (last !== undefined) pickBar(last + step)
  else void loadPicker(begin(), true)
}
async function loadPicker(signal: AbortSignal, activate = false) {
  loading = true
  btn('go').textContent = 'Cancel'
  playback()
  status('Loading')
  notice.textContent = 'Loading closed candles…'
  try {
    const boundary = floor(await exchangeTime(signal), step)
    signal.throwIfAborted()
    const closed = await page(m, boundary - step * 498, 498, signal)
    signal.throwIfAborted()
    chart.set(closed)
    status('Historical', true)
    if (activate) pickBar(boundary)
  } catch (e) {
    if (!signal.aborted) problem(e)
  } finally {
    if (!signal.aborted) {
      loading = false
      btn('go').textContent = 'Load'
      playback()
    }
  }
}
async function run() {
  if (loading) {
    begin()
    status('Cancelled')
    if (mode === 'Backtest') outcome('Cancelled', 'No partial results were saved.')
    else notice.textContent = 'Replay loading cancelled'
    return
  }
  const isReplay = mode === 'Replay'
  const signal = begin()
  if (isReplay) chart.switchTo(step)
  results.delete(key)
  checkpoints.delete(key)
  loading = true
  btn('go').textContent = 'Cancel'
  const start = floor(num(from), step),
    end = floor(num(until), step)
  from.disabled = until.disabled = true
  playback()
  if (isReplay) notice.textContent = 'Loading Binance history…'
  else outcome('Checking candles…', 'Fetching the selected UTC range from Binance.')
  status('Loading')
  try {
    if (!Number.isFinite(start) || (!isReplay && !Number.isFinite(end)))
      throw Error('Enter valid UTC dates')
    from.value = stamp(start)
    if (!isReplay) until.value = stamp(end)
    const now = await exchangeTime(signal)
    signal.throwIfAborted()
    if (isReplay) {
      const r = new Replay(m, start, now)
      const [warm, first] = await Promise.all([page(m, start - step * 300, 300, signal), r.next(signal)])
      signal.throwIfAborted()
      if (!first) throw Error('No closed candle')
      chart.set([...warm, first])
      replay = r
      playback()
      status('Historical', true)
    } else {
      const total = (end - start) / step
      const session = await scan(
        m,
        start,
        end,
        now,
        signal,
        (n) => (progress.textContent = n.toLocaleString() + ' / ' + total.toLocaleString() + ' candles'),
      )
      signal.throwIfAborted()
      const result = { session, start: stamp(start), end: stamp(end) }
      results.set(key, result)
      showResult(result)
    }
    notice.textContent = ''
  } catch (e) {
    if (!signal.aborted) {
      progress.textContent = ''
      problem(e)
    }
  } finally {
    if (!signal.aborted) {
      loading = false
      from.disabled = until.disabled = false
      playback()
      btn('go').textContent = isReplay ? 'Load' : 'Run'
    }
  }
}
btn('go').onclick = () => void run()
btn('older').onclick = async () => {
  const first = chart.first(),
    signal = controller.signal
  if (mode === 'Replay') pause()
  if (!first || mode === 'Backtest') return
  const count = Math.min(499, 12000 - chart.length())
  if (count <= 0) {
    status('12,000 chart limit')
    return
  }
  btn('older').disabled = true
  try {
    const batch = await page(m, first - step * count, count, signal)
    if (!signal.aborted && first === chart.first()) {
      chart.prepend(batch)
      notice.textContent = ''
    }
  } catch (e) {
    if (!signal.aborted) problem(e)
  } finally {
    if (!signal.aborted) btn('older').disabled = false
  }
}
function switchMode(next: Mode) {
  // When changing interval or contract inside replay, align by close time.
  const keepThrough = mode === 'Live' && next === 'Replay' ? lastClosed : undefined
  lastClosed = undefined
  const cutoff = mode === 'Replay' && replay ? replay.at + step : undefined
  if (replay) checkpoints.set(key, { replay, bars: chart.snapshot() })
  if (key && mode !== 'Live') dates.set(key, { start: from.value, end: until.value })
  const signal = begin()
  mode = next
  m = { symbol: symbol.value as Market['symbol'], interval: interval.value as Interval }
  step = intervals[m.interval]
  key = mode + '-' + m.symbol + '-' + m.interval
  const live = mode === 'Live',
    test = mode === 'Backtest'
  const main = document.querySelector('main')!,
    footer = document.querySelector('footer')!
  document.body.classList.toggle('testing', test)
  main.hidden = el('strip').hidden = test
  el('report').hidden = !test
  el('contract').textContent = m.symbol + ' · ' + m.interval + ' · Perpetual'
  if (test) {
    el('range').append(el('controls'))
    el('figures').append(footer)
  } else {
    main.before(el('controls'))
    el('strip').after(footer)
  }
  chart.switchTo(step, keepThrough)
  btn('pick').hidden = test
  el('controls').hidden = live
  el('end').hidden = !test
  el('player').hidden = test
  btn('older').hidden = test
  btn('go').textContent = test ? 'Run' : 'Load'
  el('coin').textContent = m.symbol === 'BTCUSDT' ? '₿' : '♦'
  el('coin').classList.toggle('eth', m.symbol === 'ETHUSDT')
  el('name').textContent = m.symbol.slice(0, 3) + ' / USDT · ' + m.interval
  for (const b of document.querySelectorAll<HTMLElement>('[data-mode]'))
    b.classList.toggle('on', b.dataset.mode === mode)
  for (const b of document.querySelectorAll<HTMLElement>('[data-tf]'))
    b.classList.toggle('on', b.dataset.tf === m.interval)
  const other = !el('intervals').querySelector('.on')
  el('tf').textContent = other ? m.interval : ''
  el('other').classList.toggle('on', other)
  if (live) {
    status('Loading Binance Futures…')
    const session = new Session(step)
    const initial: Bar[] = []
    stream(m, signal, {
      last: () => session.last,
      bar(b, closed) {
        if (closed) {
          session.advance(b, b.time + step)
          lastClosed = b.time
          if (chart.length()) metrics(session)
        }
        if (!chart.length()) {
          initial.push(b)
          if (!closed) {
            chart.set(initial)
            initial.length = 0
            metrics(session)
          }
        } else chart.update(b)
      },
      status,
    })
    return
  }
  const boundary = floor(Date.now() / 1000, step)
  from.value = dates.get(key)?.start ?? stamp(boundary - step * (test ? 720 : 100))
  until.value = dates.get(key)?.end ?? stamp(boundary)
  status('Historical')
  if (!test) {
    const resume = checkpoints.get(key)
    if (resume && (cutoff === undefined || resume.replay.at + step === floor(cutoff, step))) {
      replay = resume.replay
      chart.set(resume.bars)
      playback()
      status('Historical', true)
    } else if (cutoff !== undefined) {
      from.value = stamp(floor(cutoff, step) - step)
      void run()
    } else if (keepThrough !== undefined && chart.length()) {
      status('Historical', true)
    } else void loadPicker(signal)
    playback()
  } else {
    const previous = results.get(key)
    if (previous) {
      from.value = previous.start
      until.value = previous.end
      showResult(previous)
    } else outcome('Ready to check history', 'Choose a UTC range. The end time is excluded.')
  }
}
for (const t of Object.keys(intervals)) {
  interval.add(new Option(t, t))
  if (['1m', '5m', '15m', '30m', '1h', '4h', '1d'].includes(t)) {
    const b = document.createElement('button')
    b.textContent = t
    b.dataset.tf = t
    b.onclick = () => {
      if (interval.value !== t) {
        interval.value = t
        switchMode(mode)
      }
    }
    el('intervals').append(b)
  }
}
interval.value = '1h'
symbol.onchange = interval.onchange = () => switchMode(mode)
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
  b.onclick = () => {
    if (mode !== b.dataset.mode) switchMode(b.dataset.mode as Mode)
  }
}
btn('expand').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
if (!document.fullscreenEnabled) btn('expand').hidden = true
function clock() {
  el('clock').textContent = new Date().toISOString().slice(11, 19) + ' UTC'
}
clock()
setInterval(clock, 1000)
switchMode(mode)
