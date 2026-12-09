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

/**
 * The monitor, its line running to the left. A run is exactly one second, the
 * pace at which the pane redraws, so a redraw never makes the line jump.
 */
export const heartbeat = (pulse: Pulse, x: number, y: number, w: number) => {
  const comic = isComic()
  const color = pulse === 'flat' ? (comic ? '#ff6b5b' : 'var(--err)') : comic ? '#5dff9b' : 'var(--ok)'
  const beats = Math.ceil(w / BEAT) + 1
  const d = `M0 ${H / 2}` + (pulse === 'flat' ? `H${w}` : Array.from({ length: beats }, (_, i) => beat(i * BEAT, pulse === 'busy' ? 1 : 0.45)).join(''))
  const move =
    pulse === 'flat'
      ? '<animate attributeName="opacity" values="1;.35;1" dur="1s" repeatCount="indefinite"/>'
      : `<animateTransform attributeName="transform" type="translate" from="0 0" to="${-BEAT} 0" dur="1s" repeatCount="indefinite"/>`
  return (
    (comic ? `<rect x="${x}" y="${y}" width="${w}" height="${H}" rx="5" fill="#20232b" stroke="var(--ink)" stroke-width="1.6"/>` : '') +
    // A nested svg cuts the line off at the monitor's edges.
    `<svg x="${x + 3}" y="${y}" width="${w - 6}" height="${H}" viewBox="0 0 ${w - 6} ${H}"><path class="pulse-${pulse}" d="${d}" fill="none" stroke="${color}" stroke-width="${comic ? 2 : 1.5}" stroke-linejoin="round" stroke-linecap="round">${move}</path></svg>`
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
