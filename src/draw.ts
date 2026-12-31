import { el, icon } from './icons.ts'
const titles = {
  cursor: 'Select / pan',
  trend: 'Trend line',
  line: 'Horizontal line',
  ray: 'Horizontal ray',
  box: 'Rectangle',
  fib: 'Fibonacci retracement',
  long: 'Long position',
  short: 'Short position',
  text: 'Text',
}
type Tool = keyof typeof titles
type Point = { t: number; p: number }
type Drawing = { type: Tool; points: Point[]; text?: string; created: number }
type Space = { items: Drawing[]; undo: Drawing[][]; hidden: boolean }
type View = {
  from: (x: number, y: number) => Point | null
  to: (point: Point) => number[]
  now: () => number
  size: () => { width: number; height: number }
}
const escapeText = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const position = (t: Tool) => t === 'long' || t === 'short'
const blue = '#629dfb',
  teal = '#37cfb1',
  pink = '#fa7286'
function shape(d: Drawing, v: View, selected: boolean) {
  const pts = d.points.map(v.to)
  const [[x, y], [u, w] = [x, y], [, stop] = [x, 2 * y - w]] = pts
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
      for (const f of [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]) {
        const at = w + f * (y - w),
          color = f === 0.5 ? teal : f === 0 || f === 1 ? '#99a6b8' : blue
        html += line(x, at, u, at, color) + label(Math.max(x, u) + 5, at + 3, String(f), color)
      }
      break
    case 'long':
    case 'short': {
      const [a, b, c] = d.points
      html = rect(x, y, u, w, teal) + rect(x, y, u, stop, pink) + line(x, y, u, y, '#c0cfde')
      if (b && c) {
        const rr = Math.abs((b.p - a.p) / (c.p - a.p)).toFixed(2)
        html +=
          label(x + 4, w - 4, 'TP ' + b.p.toFixed(2), teal) +
          label(x + 4, y - 4, d.type.toUpperCase() + ' ' + a.p.toFixed(2) + ' · R/R ' + rr) +
          label(x + 4, stop + 13, 'SL ' + c.p.toFixed(2), pink)
      }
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

export function drawings(v: View) {
  const tools = el('tools'),
    paper = document.querySelector<SVGSVGElement>('#paper')!,
    hint = el('hint')
  const spaces = new Map<string, Space>()
  let space: Space = { items: [], undo: [], hidden: false },
    tool: Tool = 'cursor',
    pending: Point[] = [],
    mouse: Point | null = null,
    selected = -1
  let drag: { start: Point; d: Drawing; index: number; handle: number } | undefined
  const editor = el<HTMLDialogElement>('editor'),
    input = el<HTMLInputElement>('annotation')
  function remember() {
    space.undo.push(space.items.slice())
    if (space.undo.length > 50) space.undo.shift()
  }
  function render() {
    const size = v.size()
    paper.setAttribute('width', String(size.width))
    paper.setAttribute('height', String(size.height))
    let html = ''
    if (!space.hidden)
      space.items.forEach((d, i) => {
        if (d.created <= v.now()) html += '<g data-i="' + i + '">' + shape(d, v, i === selected) + '</g>'
      })
    if (mouse && tool !== 'cursor') {
      const points = [...pending, mouse]
      if (position(tool) && points.length === 3) points[2] = { ...mouse, t: points[0].t }
      html += '<g>' + shape({ type: tool, points, created: 0 }, v, true) + '</g>'
    }
    if (paper.childElementCount || html) paper.innerHTML = html
    el<HTMLButtonElement>('undo').disabled = !space.undo.length
    el<HTMLButtonElement>('trash').disabled =
      selected < 0 || !space.items[selected] || space.items[selected].created > v.now()
    el('hide').classList.toggle('on', space.hidden)
  }
  function choose(t: Tool) {
    tool = t
    pending = []
    mouse = null
    selected = -1
    drag = undefined
    if (t !== 'cursor') space.hidden = false
    paper.classList.toggle('active', t !== 'cursor')
    for (const b of tools.querySelectorAll('button[data-tool]')) b.classList.toggle('on', b.id === tool)
    hint.textContent =
      t === 'cursor'
        ? ''
        : position(t)
          ? 'Choose entry, then target and stop'
          : titles[t] + ' · Click to place'
    render()
  }
  function commit(d: Drawing) {
    remember()
    space.items.push(d)
    choose('cursor')
    selected = space.items.length - 1
    render()
  }
  function remove() {
    if (selected < 0 || !space.items[selected] || space.items[selected].created > v.now()) return
    remember()
    space.items.splice(selected, 1)
    choose('cursor')
  }
  function undo() {
    const items = space.undo.pop()
    if (items) space.items = items
    choose('cursor')
  }
  function button(id: string, title: string, click: () => void, isTool = false) {
    const b = document.createElement('button')
    b.id = id
    b.title = title
    b.setAttribute('aria-label', title)
    b.innerHTML = icon(id)
    b.onclick = click
    if (isTool) b.dataset.tool = id
    tools.append(b)
  }
  for (const id of Object.keys(titles) as Tool[]) {
    if (['trend', 'long', 'text'].includes(id)) tools.append(document.createElement('hr'))
    button(id, titles[id], () => choose(id), true)
  }
  tools.append(document.createElement('hr'))
  button('undo', 'Undo drawing change', undo)
  button('hide', 'Hide / show drawings', () => {
    space.hidden = !space.hidden
    choose('cursor')
  })
  button('trash', 'Delete selected drawing', remove)
  function point(e: PointerEvent) {
    const r = paper.getBoundingClientRect()
    return v.from(e.clientX - r.left, e.clientY - r.top)
  }
  function edit(d: Drawing, index = -1) {
    input.value = d.text ?? ''
    editor.returnValue = ''
    editor.onclose = () => {
      if (editor.returnValue === 'save' && input.value.trim()) {
        const next = { ...d, text: input.value.trim(), created: v.now() }
        if (index < 0) commit(next)
        else {
          remember()
          space.items[index] = next
          render()
        }
      } else choose('cursor')
    }
    editor.showModal()
    input.focus()
  }
  paper.onpointerdown = (e) => {
    if (e.button !== 0) return
    const p = point(e)
    if (!p) return
    if (tool === 'cursor') {
      const target = e.target as SVGElement,
        group = target.closest('g')
      if (!group) return
      selected = Number(group.dataset.i)
      const d = space.items[selected]
      const handle = Array.from(group.querySelectorAll('circle')).indexOf(target as SVGCircleElement)
      drag = { start: p, d, index: selected, handle }
      paper.setPointerCapture(e.pointerId)
      render()
      return
    }
    if (tool === 'text') {
      edit({ type: tool, points: [p], created: v.now() })
      return
    }
    if (position(tool) && pending.length) {
      const a = pending[0],
        dir = tool === 'long' ? 1 : -1
      if (pending.length === 1 && ((p.p - a.p) * dir <= 0 || p.t <= a.t)) {
        hint.textContent = 'Place target to the right on the profit side'
        return
      }
      if (pending.length === 2 && (p.p - a.p) * dir >= 0) {
        hint.textContent = 'Place stop on the loss side'
        return
      }
      if (pending.length === 2) p.t = a.t
    }
    pending.push(p)
    const count = position(tool) ? 3 : ['ray', 'line'].includes(tool) ? 1 : 2
    if (pending.length === count) commit({ type: tool, points: pending, created: v.now() })
    else
      hint.textContent =
        count === 2 ? 'Place second point' : pending.length === 1 ? 'Place target' : 'Place stop'
  }
  paper.onpointermove = (e) => {
    const p = point(e)
    if (!p) return
    if (!drag) {
      if (tool !== 'cursor') {
        mouse = p
        render()
      }
      return
    }
    const { start, d, index, handle } = drag
    const points = d.points.map((a, i) =>
      handle === -1 ? { t: a.t + p.t - start.t, p: a.p + p.p - start.p } : handle === i ? p : a,
    )
    if (position(d.type)) {
      const [a, b, c] = points,
        dir = d.type === 'long' ? 1 : -1
      if (b.t <= a.t || (b.p - a.p) * dir <= 0 || (c.p - a.p) * dir >= 0) return
      points[2] = { ...c, t: a.t }
    }
    if (space.items[index] === d) remember()
    space.items[index] = { ...d, points, created: v.now() }
    render()
  }
  paper.onpointerup = paper.onpointercancel = () => {
    drag = undefined
  }
  let lastTap = 0,
    lastIndex = -1
  paper.addEventListener('pointerdown', () => {
    const d = space.items[selected],
      time = performance.now()
    if (d?.type === 'text' && lastIndex === selected && time - lastTap < 400) {
      drag = undefined
      edit(d, selected)
    }
    lastTap = time
    lastIndex = selected
  })
  el('chart').addEventListener(
    'pointerdown',
    () => {
      if (selected >= 0) choose('cursor')
    },
    true,
  )
  document.addEventListener('keydown', (e) => {
    if (editor.open || e.target instanceof HTMLInputElement) return
    if (e.key === 'Escape') choose('cursor')
    if (e.key === 'Delete' || e.key === 'Backspace') remove()
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault()
      undo()
    }
  })
  return {
    render,
    reset: () => choose('cursor'),
    switchTo(key: string, clear = false) {
      if (clear || !spaces.has(key)) spaces.set(key, { items: [], undo: [], hidden: false })
      space = spaces.get(key)!
      choose('cursor')
    },
  }
}
