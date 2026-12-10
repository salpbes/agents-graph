import { isComic } from './theme'

// An agent's vital signs: a heartbeat that says whether it is active, and a
// coffee cup for every 40k tokens it has got through.

export type Pulse = 'busy' | 'calm' | 'flat'

const BEAT = 32 // the width of one beat
const H = 22
/** One beat from x = 0, strong while a tool runs, gentle while it thinks. */
const beat = (at: number, k: number) => {
  const y = H / 2
  const p = (dx: number, dy: number) => `L${at + dx} ${(y + dy * k).toFixed(1)}`
  return [p(7, 0), p(9.5, -3), p(12, 0), p(14.5, 0), p(17, -8), p(20, 7.5), p(22.5, -2), p(24.5, 0), p(BEAT, 0)].join('')
}

// The pane redraws whenever something happens, and a redrawn picture starts
// its animations again; a line that scrolled showed each redraw as a blink. So
// the trace stands still and a glow sweeps along it, as on a ward monitor, a
// beat a second, placed by the clock: a redraw moves the glow very little.
let drawnAt = 0
export const setBeatClock = (ms: number) => {
  drawnAt = ms
}
/** How far into a loop of `ms` the clock is, as a negative CSS delay. */
const delay = (ms: number) => `-${(((drawnAt % ms) + ms) % ms).toFixed(0)}ms`
const KEYFRAMES = '<style>@keyframes ag-fade{0%,100%{opacity:1}50%{opacity:.35}}</style>'

/** The length of a path of straight lines, from its points. */
const lengthOf = (d: string) => {
  const pts = [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])] as const)
  let n = 0
  for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1])
  return n
}

/** How hard it was asked to think: higher effort, taller beats. */
const EFFORT: Record<string, number> = { low: 0.6, medium: 0.8, high: 1, xhigh: 1.1, max: 1.2 }
/** How hard it is working, in tool calls over the last minute: a beat's length in ms. */
export const beatMs = (rate: number) => (rate > 15 ? 600 : rate >= 5 ? 1000 : 1500)
export const callsInLastMinute = (calledAt: number[] | undefined, now: number) => (calledAt ?? []).filter(at => now - at < 60_000).length

/**
 * The monitor: a still trace with a glow sweeping along it, strong while a
 * tool runs. Its beats stand taller with more effort; it races when the agent
 * makes many calls a minute, and slows when it makes few.
 */
export const heartbeat = (pulse: Pulse, x: number, y: number, w: number, how: { effort?: string; rate?: number } = {}) => {
  const tall = EFFORT[how.effort ?? ''] ?? 0.8
  const pace = beatMs(how.rate ?? 5)
  const comic = isComic()
  const color = pulse === 'flat' ? (comic ? '#ff6b5b' : 'var(--err)') : comic ? '#5dff9b' : 'var(--ok)'
  const inner = w - 6
  const beats = Math.floor(inner / BEAT)
  const d = `M0 ${H / 2}` + (pulse === 'flat' ? `L${inner} ${H / 2}` : Array.from({ length: beats }, (_, i) => beat(i * BEAT, (pulse === 'busy' ? 1 : 0.45) * tall)).join('') + `L${inner} ${H / 2}`)
  const thin = comic ? 2 : 1.5
  const line = (extra: string, named = false) =>
    `<path${named ? ` class="pulse-${pulse}"` : ''} d="${d}" fill="none" stroke="${color}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`
  let shown: string
  if (pulse === 'flat') shown = line(`stroke-width="${thin}" style="animation:ag-fade 1s linear ${delay(1000)} infinite"`, true)
  else {
    // A bright stretch of the trace runs from its start to its end, one beat a
    // second, with a softer glow around it; the rest of the trace stays dim.
    const total = lengthOf(d)
    const head = pulse === 'busy' ? 46 : 34
    const ms = Math.round((inner / BEAT) * pace)
    const run = (width: number, opacity: number) =>
      line(
        `stroke-width="${width}" stroke-opacity="${opacity}" stroke-dasharray="${head} ${Math.ceil(total + head)}" ` +
          `style="animation:ag-sweep-${Math.round(total)}-${head} ${ms}ms linear ${delay(ms)} infinite"`,
      )
    shown =
      `<style>@keyframes ag-sweep-${Math.round(total)}-${head}{from{stroke-dashoffset:${head}}to{stroke-dashoffset:${-Math.ceil(total)}}}</style>` +
      line(`stroke-width="${thin}" stroke-opacity="${pulse === 'busy' ? 0.4 : 0.3}"`, true) +
      run(thin + 3, pulse === 'busy' ? 0.25 : 0.15) +
      run(thin + 0.6, pulse === 'busy' ? 1 : 0.75)
  }
  return (
    KEYFRAMES +
    (comic ? `<rect x="${x}" y="${y}" width="${w}" height="${H}" rx="5" fill="#20232b" stroke="var(--ink)" stroke-width="1.6"/>` : '') +
    // A nested svg cuts the line off at the monitor's edges.
    `<svg x="${x + 3}" y="${y}" width="${inner}" height="${H}" viewBox="0 0 ${inner} ${H}"><g>${shown}</g></svg>`
  )
}

const PER_CUP = 40_000
const STEP = 18
export const cupsOf = (tokens: number | undefined) => (tokens ? Math.ceil(tokens / PER_CUP) : 0)

const cup = (x: number, y: number) => {
  const ink = 'stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"'
  return (
    `<g class="cup"><path d="M${x + 11.5} ${y + 9.5}h2a2.800 2.800 0 0 1 0 5.800h-2" fill="none" ${ink}/>` +
    `<path d="M${x} ${y + 7.5}h11.5v7.500a4.800 4.800 0 0 1-4.800 4.800h-1.900a4.800 4.800 0 0 1-4.800-4.800z" fill="#fff" ${ink}/>` +
    `<path d="M${x + 1.2} ${y + 10}h9.1" stroke="#7a4a24" stroke-width="2.600"/>` +
    `<path d="M${x + 3.8} ${y + 4.8}q-1.800-1.800 0-3.600M${x + 7.6} ${y + 4.8}q-1.800-1.800 0-3.600" fill="none" stroke="var(--sec)" stroke-width="1.200" stroke-linecap="round"/></g>`
  )
}

/** The cups, ending at `right`: each drawn while they fit, else one and how many. */
export const cups = (tokens: number | undefined, right: number, y: number, room: number) => {
  const n = cupsOf(tokens)
  if (!n || !isComic()) return { out: '', w: 0 }
  if (n * STEP <= room) {
    const w = n * STEP
    return { w, out: Array.from({ length: n }, (_, i) => cup(right - w + i * STEP + 1, y)).join('') }
  }
  const label = `×${n}`
  const w = STEP + 2 + label.length * 8
  return { w, out: cup(right - w + 1, y) + `<text x="${right}" y="${y + 17}" class="sm b end num">${label}</text>` }
}
