import { el } from './icons.ts'
type Point = { t: number; p: number }
type Pair = [Point, Point]
export type Drawing = { created: number } & (
  | { type: 'line' | 'ray'; points: [Point] }
  | { type: 'text'; points: [Point]; text: string }
  | { type: 'trend' | 'box' | 'fib'; points: Pair }
  | { type: 'long' | 'short'; points: [Point, Point, Point] }
)
type View = {
  levels: (levels: Level[]) => void
  to: (point: Point) => number[]
  now: () => number
  size: () => { width: number; height: number }
}
const escapeText = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const ratios = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]
const blue = '#629dfb',
  teal = '#37cfb1',
  pink = '#fa7286'
export type Level = { price: number; color: string }
export function priceLevels(d?: Drawing): Level[] {
  if (!d) return []
  if (d.type === 'fib') {
    const [a, b] = d.points
    return ratios.map((f) => ({ price: b.p + f * (a.p - b.p), color: f === 0.5 ? teal : blue }))
  }
  const colors = d.type === 'long' || d.type === 'short' ? ['#c0cfde', teal, pink] : []
  return d.points.map(({ p }, i) => ({ price: p, color: colors[i] ?? blue }))
}
function shape(d: Drawing, v: View, selected: boolean) {
  const pts = d.points.map(v.to)
  const [[x, y], [u, w] = [x, y], [, stop] = [x, y]] = pts
  const width = v.size().width
  const line = (a: number, b: number, c: number, e: number, color = blue, dash = '') =>
    `<line x1="${a}" x2="${c}" y1="${b}" y2="${e}" stroke="${color}" stroke-width="1.5" stroke-dasharray="${dash}"/><line x1="${a}" x2="${c}" y1="${b}" y2="${e}" stroke="transparent" stroke-width="10"/>`
  const rect = (a: number, b: number, c: number, e: number, color = blue) =>
    `<rect x="${Math.min(a, c)}" y="${Math.min(b, e)}" width="${Math.abs(a - c)}" height="${Math.abs(b - e)}" stroke="${color}" stroke-opacity=".7" fill="${color}" fill-opacity=".16"/>`
  const label = (a: number, b: number, s: string, color = '#dbe9ff', size = 11) =>
    `<text x="${a}" y="${b}" fill="${color}" font-size="${size}" stroke="#0c1119" stroke-width="2.7" paint-order="stroke">${escapeText(s)}</text>`
  let html = ''
  switch (d.type) {
    case 'trend':
      html = line(x, y, u, w)
      break
    case 'ray':
      if (x < width) html = line(x, y, width, y)
      break
    case 'line':
      html = line(0, y, width, y)
      break
    case 'box':
      html = rect(x, y, u, w)
      break
    case 'fib':
      html = line(x, y, u, w, '#9dafc3', '4 4')
      for (const f of ratios) {
        const at = w + f * (y - w),
          color = f === 0.5 ? teal : f === 0 || f === 1 ? '#99a6b8' : blue
        html += line(x, at, u, at, color)
      }
      break
    case 'long':
    case 'short': {
      html = rect(x, y, u, w, teal) + rect(x, y, u, stop, pink) + line(x, y, u, y, '#c0cfde')
      break
    }
    case 'text':
      html = label(x, y, d.text ?? '', '#e1ecff', 15)
  }
  if (selected)
    for (const [a, b] of pts)
      html += `<circle cx="${a}" cy="${b}" r="5" stroke="${blue}" stroke-width="2" fill="#101926"/>`
  return html
}

// Read-only annotations. The strategy will supply the drawings and confirmation times.
export function drawings(v: View) {
  const paper = document.querySelector<SVGSVGElement>('#paper')!
  let items: readonly Drawing[] = []
  let selected: Drawing | undefined
  function select(d?: Drawing) {
    if (selected === d) return
    selected = d
    v.levels(priceLevels(d))
    render()
  }
  function render() {
    if (selected && selected.created > v.now()) {
      select()
      return
    }
    if (!items.length && !paper.childElementCount) return
    const { width, height } = v.size()
    paper.setAttribute('width', String(width))
    paper.setAttribute('height', String(height))
    paper.innerHTML = items
      .map((d, i) =>
        d.created <= v.now() ? '<g data-i="' + i + '">' + shape(d, v, d === selected) + '</g>' : '',
      )
      .join('')
  }
  paper.onpointerdown = (e) => {
    const g = (e.target as SVGElement).closest('g')
    if (g) {
      const d = items[Number(g.dataset.i)]
      select(d === selected ? undefined : d)
    }
  }
  el('chart').addEventListener('pointerdown', () => select(), true)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') select()
  })
  return {
    render,
    reset: () => select(),
    replace(next: readonly Drawing[]) {
      items = next
      if (selected && !items.includes(selected)) select()
      else render()
    },
  }
}
