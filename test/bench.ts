import { Session, validatePage } from '../src/core.ts'
import { readFileSync } from 'node:fs'
const real = process.argv[2]
const rows = real ? JSON.parse(readFileSync(real, 'utf8')).slice(0, -1) : null
const step = real ? 3600 : 60
const pages = rows
  ? [rows]
  : Array.from({ length: 1054 }, (_, p) =>
      Array.from({ length: 499 }, (_, i) => {
        const t = (1 + p * 499 + i) * 60000
        return [t, '50000', '51000', '49000', '50500', '10.23', t + 59999]
      }),
    )
const elapsed = []
for (let i = 0; i < 9; i++) {
  const session = new Session(step)
  const start = performance.now()
  for (const page of pages)
    for (const bar of validatePage(page, step, page[0][0] / 1000, page.length))
      session.advance(bar, bar.time + step)
  elapsed.push(performance.now() - start)
}
console.log(
  rows ? 'Captured' : 'Synthetic',
  pages.length * pages[0].length,
  'bars · median of 9 · validation + session only',
  elapsed.sort((a, b) => a - b)[4].toFixed(2),
  'ms',
)
