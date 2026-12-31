import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  CrosshairMode,
  ColorType,
  type UTCTimestamp,
  type Logical,
  type IPriceLine,
} from 'lightweight-charts'
import { drawings } from './draw.ts'
import { el } from './icons.ts'
import type { Bar } from './core.ts'

const up = '#24c2a5',
  down = '#f36c7d'
const price = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const amount = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 })
const time = (b: Bar) => b.time as UTCTimestamp
const volume = (b: Bar) => ({
  time: time(b),
  value: b.volume,
  color: (b.close >= b.open ? up : down) + '54',
})
export function workspace() {
  const chart = createChart(el('chart'), {
    autoSize: true,
    layout: {
      background: { type: ColorType.Solid, color: '#0c1119' },
      textColor: '#91a1b6',
      fontSize: 11,
      fontFamily: 'Inter, Segoe UI, sans-serif',
    },
    grid: { vertLines: { color: '#18212d' }, horzLines: { color: '#18212d' } },
    crosshair: {
      mode: CrosshairMode.Normal,
      vertLine: { color: '#758399' },
      horzLine: { color: '#758399' },
    },
    rightPriceScale: { borderColor: '#232e3b', scaleMargins: { top: 0.14, bottom: 0.19 } },
    timeScale: {
      borderColor: '#232e3b',
      timeVisible: true,
      secondsVisible: false,
      rightOffset: 9,
      barSpacing: 8,
      minBarSpacing: 1,
    },
    localization: { locale: 'en-US' },
  })
  const candles = chart.addSeries(CandlestickSeries, {
    upColor: up,
    downColor: down,
    wickUpColor: up,
    wickDownColor: down,
    borderVisible: false,
  })
  const vol = chart.addSeries(HistogramSeries, {
    priceScaleId: 'volume',
    priceFormat: { type: 'volume' },
    lastValueVisible: false,
    priceLineVisible: false,
  })
  vol.priceScale().applyOptions({ scaleMargins: { top: 0.87, bottom: 0 } })
  const ts = chart.timeScale()
  let data: Bar[] = [],
    step = 3600,
    hover: number | undefined,
    queued = false
  let labels: IPriceLine[] = []
  const paper = drawings({
    now: () => data.at(-1)?.time ?? 0,
    size: () => chart.paneSize(),
    levels(levels) {
      for (const label of labels) candles.removePriceLine(label)
      labels = levels.map(({ price, color }) =>
        candles.createPriceLine({
          price,
          color,
          lineVisible: false,
          axisLabelVisible: true,
          title: '',
        }),
      )
    },
    to(a) {
      const offset = (a.t - (data[0]?.time ?? 0)) / step
      return [
        ts.logicalToCoordinate(offset as Logical) ?? -1000,
        candles.priceToCoordinate(a.p) ?? -1000,
      ]
    },
  })
  function paint() {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      paper.render()
      el('auto').classList.toggle('on', candles.priceScale().options().autoScale)
    })
  }
  function legend() {
    const b =
      (hover !== undefined && data.length ? data[(hover - data[0].time) / step] : undefined) ??
      data.at(-1)
    if (!b) {
      el('prices').textContent = el('vol').textContent = ''
      return
    }
    const color = b.close >= b.open ? up : down
    el('prices').innerHTML =
      ['O', 'H', 'L', 'C']
        .map(
          (name, i) =>
            name +
            '<span style="color:' +
            color +
            '">' +
            price.format([b.open, b.high, b.low, b.close][i]) +
            '</span>',
        )
        .join(' ') +
      '<span class="change" style="color:' +
      color +
      '">' +
      (b.close >= b.open ? '+' : '') +
      ((b.close / b.open - 1) * 100).toFixed(2) +
      '%</span>'
    el('vol').innerHTML = 'Vol <span style="color:' + color + '">' + amount.format(b.volume) + '</span>'
  }
  const cut = el('cut'),
    hint = el('hint')
  let pick: ((bar: Bar) => void) | undefined
  const prompt = 'Select a closed candle to start replay'
  function picker(onPick?: (bar: Bar) => void) {
    pick = onPick
    paper.reset()
    el('plot').classList.toggle('picking', !!pick)
    cut.hidden = true
    hint.textContent = pick ? prompt : ''
  }
  chart.subscribeClick((e) => {
    if (!pick || e.time === undefined || !data.length) return
    const b = data[(Number(e.time) - data[0].time) / step]
    if (b) pick(b)
  })
  chart.subscribeCrosshairMove((e) => {
    if (pick) {
      const x = e.time === undefined ? null : ts.timeToCoordinate(e.time)
      cut.hidden = x === null
      if (x !== null) {
        const { width, height } = chart.paneSize()
        Object.assign(cut.style, {
          left: x + 'px',
          width: Math.max(0, width - x) + 'px',
          height: height + 'px',
        })
        hint.textContent =
          'Start here · ' +
          new Date(Number(e.time) * 1000).toISOString().slice(0, 16).replace('T', ' ') +
          ' UTC'
      } else hint.textContent = prompt
    }
    if (hover !== e.time) {
      hover = e.time as number | undefined
      legend()
    }
  })
  ts.subscribeVisibleLogicalRangeChange(paint)
  ts.subscribeSizeChange(paint)
  for (const ev of ['pointermove', 'wheel', 'dblclick', 'pointerup']) {
    el('chart').addEventListener(
      ev,
      (e) => {
        if (ev !== 'pointermove' || (e as PointerEvent).buttons) paint()
      },
      { passive: true },
    )
  }
  function reset() {
    candles.priceScale().applyOptions({ autoScale: true })
    ts.resetTimeScale()
    if (data.length && data.length < ts.width() / 8) ts.fitContent()
    else ts.scrollToPosition(9, false)
    paint()
  }
  function set(bars: Bar[], fit = true) {
    data = bars.slice()
    hover = undefined
    candles.setData(data.map((b) => ({ ...b, time: time(b) })))
    vol.setData(data.map(volume))
    if (fit) reset()
    legend()
    paint()
  }
  function update(b: Bar) {
    const last = data.at(-1)
    if (last && last.time === b.time) data[data.length - 1] = b
    else {
      if (last && last.time + step !== b.time) throw Error('Unexpected chart gap')
      data.push(b)
    }
    if (data.length > 12000) {
      set(data.slice(-11000), false)
      return
    }
    candles.update({ ...b, time: time(b) })
    vol.update(volume(b))
    legend()
    paint()
  }
  el('reset').onclick = reset
  el('zoomIn').onclick = () =>
    ts.applyOptions({ barSpacing: Math.min(64, ts.options().barSpacing * 1.3) })
  el('zoomOut').onclick = () =>
    ts.applyOptions({ barSpacing: Math.max(1, ts.options().barSpacing / 1.3) })
  el('auto').onclick = () => {
    candles.priceScale().applyOptions({ autoScale: !candles.priceScale().options().autoScale })
    paint()
  }
  el('volume').classList.add('on')
  el('volume').onclick = () => {
    const visible = el('volume').classList.toggle('on')
    vol.applyOptions({ visible })
    el('vol').hidden = !visible
    candles.priceScale().applyOptions({ scaleMargins: { top: 0.14, bottom: visible ? 0.19 : 0.06 } })
    paint()
  }
  return {
    set,
    update,
    reset,
    snapshot: () => data.slice(),
    first: () => data[0]?.time,
    last: () => data.at(-1)?.time,
    length: () => data.length,
    prepend(bars: Bar[]) {
      const range = ts.getVisibleLogicalRange()
      set(bars.concat(data), false)
      if (range)
        ts.setVisibleLogicalRange({ from: range.from + bars.length, to: range.to + bars.length })
    },
    picker,
    annotations: paper.replace,
    switchTo(seconds: number, keepThrough?: number) {
      picker()
      paper.replace([])
      step = seconds
      if (keepThrough === undefined) set([])
      else {
        // Keep the panned viewport but discard the in-progress live candle.
        const end = data.findIndex((b) => b.time > keepThrough)
        if (end >= 0) set(data.slice(0, end), false)
        hover = undefined
        legend()
      }
    },
    rewind() {
      data.pop()
      candles.pop(1)
      vol.pop(1)
      hover = undefined
      paper.reset()
      legend()
      paint()
    },
  }
}
