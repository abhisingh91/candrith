const paths: Record<string, string> = {
  radio:
    'M8 8a6 6 0 0 0 0 8m8 0a6 6 0 0 0 0-8M5 5a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  replay: 'M12 6 4 12l8 6zM21 6l-8 6 8 6z',
  flask: 'M9 3h6m-5 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  down: 'm6 9 6 6 6-6',
  next: 'm6 5 10 7-10 7zM19 5v14',
  back: 'm18 5-10 7 10 7zM5 5v14',
  play: 'M6 4v16l13-8z',
  pause: 'M8 5v14m8-14v14',
  cursor: 'M12 2v7m0 6v7M2 12h7m6 0h7',
  trend: 'M6 18 18 6M2 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0M18 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  ray: 'M7 12h15M3 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  line: 'M2 12h8m4 0h8m-12 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  box: 'M6 5h12v14H6zM3 3h4v4H3zM17 17h4v4h-4z',
  fib: 'M3 5h17M3 10h13M3 14h11M3 19h17M5 17 18 6',
  long: 'M4 5h8m-8 7h16M4 19h16M16 9V2m-3 3 3-3 3 3',
  short: 'M4 5h16M4 12h16M4 19h8m4-4v7m-3-3 3 3 3-3',
  text: 'M5 7V4h14v3M12 4v16M8 20h8',
  undo: 'M8 5 3 10l5 5m-5-5h12a6 6 0 0 1 6 6v2',
  hide: 'M2 12Q12-3 22 12 12 27 2 12M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  reset: 'M4 11a8 8 0 1 1 2 7M4 4v7h7',
  history: 'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l4 2',
  volume: 'M4 20v-5m5 5V8m6 12V4m5 16v-9',
  stats: 'M3 3v17h18M6 15l5-6 4 3 6-8',
}
export const icon = (name: string) =>
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  paths[name] +
  '"/></svg>'
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
