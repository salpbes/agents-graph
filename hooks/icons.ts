import { esc, isComic } from './theme'

// Icons on a 16-unit grid. Status icons come in both looks (Cloudscape's line
// icons, or filled comic ones in ink); tool icons say what an agent has in hand;
// avatars give each agent a face; bursts shout; bubbles talk.

export type Icon = 'success' | 'error' | 'warning' | 'info' | 'pending' | 'stopped' | 'progress' | 'spinner'

const COLOR: Record<Icon, string> = {
  success: 'var(--ok)', error: 'var(--err)', warning: 'var(--warn)', info: 'var(--info)',
  pending: 'var(--inactive)', stopped: 'var(--inactive)', progress: 'var(--inactive)', spinner: 'var(--info)',
}
const at = (cx: number, cy: number, size: number, inner: string, attrs = '') =>
  `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 16})"${attrs}>${inner}</g>`
const spin = (dur = '0.9s') => `<animateTransform attributeName="transform" type="rotate" from="0 8 8" to="360 8 8" dur="${dur}" repeatCount="indefinite"/>`

export const icon = (kind: Icon, cx: number, cy: number, size = 14) => {
  if (!isComic()) {
    const c = COLOR[kind]
    const g = (inner: string) => at(cx, cy, size, inner, ` fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`)
    switch (kind) {
      case 'success': return g('<circle cx="8" cy="8" r="7"/><path d="m5 8 2 2 4-4"/>')
      case 'error': return g('<circle cx="8" cy="8" r="7"/><path d="m10.83 5.17-5.66 5.66M5.17 5.17l5.66 5.66"/>')
      case 'warning': return g('<path d="M8 1 1 15h14L8 1Z"/><path d="M8 6v4M8 12v1"/>')
      case 'info': return g('<circle cx="8" cy="8" r="7"/><path d="M8 7v5M8 4v1"/>')
      case 'pending': return g('<circle cx="8" cy="8" r="7"/><path d="M8 4v4h3"/>')
      case 'stopped': return g('<circle cx="8" cy="8" r="7"/><path d="M5 8h6"/>')
      case 'progress': return g('<circle cx="8" cy="8" r="7"/><path d="M4.5 8h0M8 8h0M11.5 8h0" stroke-width="2.2"/>')
      case 'spinner': return g(`<circle cx="8" cy="8" r="6" stroke-opacity=".25"/><path d="M8 2a6 6 0 0 1 6 6">${spin()}</path>`)
    }
  }
  // Comic: filled, outlined in ink, a little chunkier.
  const ink = 'stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round"'
  const white = 'fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"'
  const g = (inner: string) => at(cx, cy, size + 2, inner)
  switch (kind) {
    case 'success': return g(`<circle cx="8" cy="8" r="7" fill="var(--ok)" ${ink}/><path d="m4.8 8.2 2.2 2.2 4.3-4.6" ${white}/>`)
    case 'error':
      return g(`<path d="M8 .8l1.6 3.3 3.6-1.2-1.2 3.6 3.3 1.5-3.3 1.6 1.2 3.6-3.6-1.2L8 15.2l-1.6-3.3-3.6 1.2 1.2-3.6L.8 8l3.3-1.6-1.2-3.6 3.6 1.2z" fill="var(--err)" ${ink}/><path d="m6 6 4 4m0-4-4 4" ${white}/>`)
    case 'warning': return g(`<path d="M8 1.2 .9 14.6h14.2z" fill="var(--yellow)" ${ink}/><path d="M8 6v4.2M8 12.3v.2" fill="none" stroke="#1b1b1f" stroke-width="2.2" stroke-linecap="round"/>`)
    case 'info': return g(`<circle cx="8" cy="8" r="7" fill="var(--info)" ${ink}/><path d="M8 7.3v4.4M8 4.6v.2" ${white}/>`)
    case 'pending': return g(`<circle cx="8" cy="8" r="7" fill="var(--paper)" ${ink}/><path d="M8 4.3V8h2.8" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linecap="round"/>`)
    case 'stopped': return g(`<circle cx="8" cy="8" r="7" fill="var(--inactive)" ${ink}/><path d="M5 8h6" ${white}/>`)
    case 'progress':
      return g(`<circle cx="8" cy="8" r="7" fill="var(--paper)" ${ink}/><path d="M4.8 8h0M8 8h0M11.2 8h0" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/>`)
    case 'spinner':
      return g(`<circle cx="8" cy="8" r="7" fill="var(--yellow)" ${ink}/><path d="M8 3.2a4.8 4.8 0 0 1 4.8 4.8" fill="none" stroke="#1b1b1f" stroke-width="2.4" stroke-linecap="round">${spin('0.8s')}</path>`)
  }
}

// ---- tool icons -----------------------------------------------------------------

type ToolKind = 'search' | 'read' | 'edit' | 'shell' | 'web' | 'agent' | 'skill' | 'plan' | 'think' | 'monitor' | 'workflow' | 'gear' | 'sleep' | 'chat'
export const toolKind = (tool: string | undefined): ToolKind => {
  if (!tool) return 'think'
  const t = tool.replace(/^mcp__[^_]+__/, '')
  if (/^(Grep|Glob|ToolSearch|LS)$/.test(t)) return 'search'
  if (/^(Read|NotebookRead)$/.test(t)) return 'read'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(t)) return 'edit'
  if (/^(Bash|PowerShell|BashOutput|KillShell)$/.test(t)) return 'shell'
  if (/^Web/.test(t) || /browser|navigate|fetch/i.test(t)) return 'web'
  if (t === 'SendMessage') return 'chat'
  if (/^(Agent|Task)$/.test(t)) return 'agent'
  if (t === 'Skill') return 'skill'
  if (/update_plan|TodoWrite|wrap_up/.test(t)) return 'plan'
  if (/^Monitor$/.test(t)) return 'monitor'
  if (/^Workflow$/.test(t)) return 'workflow'
  return 'gear'
}
const TOOL_PATH: Record<ToolKind, string> = {
  search: '<circle cx="6.6" cy="6.6" r="4.4" FILL/><path d="m10 10 4.2 4.2" stroke-width="2.6"/>',
  read: '<path d="M1.8 3.6c2.2-1.2 4.2-1 6.2.6 2-1.6 4-1.8 6.2-.6v9.2c-2.2-1.2-4.2-1-6.2.6-2-1.6-4-1.8-6.2-.6z" FILL/><path d="M8 4.2v9.2"/>',
  edit: '<path d="M2.6 13.4l1-3.6 7.2-7.2 2.6 2.6-7.2 7.2z" FILL/><path d="m9.6 3.8 2.6 2.6"/>',
  shell: '<rect x="1.4" y="2.8" width="13.2" height="10.4" rx="2" FILL/><path d="m4.2 6.6 2.2 1.6-2.2 1.6M8.4 10.2h3.6"/>',
  web: '<circle cx="8" cy="8" r="6.4" FILL/><ellipse cx="8" cy="8" rx="2.6" ry="6.4"/><path d="M1.8 8h12.4"/>',
  agent: '<rect x="2.6" y="5" width="10.8" height="8.4" rx="2.2" FILL/><path d="M8 5V2.6"/><circle cx="8" cy="2" r="1"/><path d="M5.8 9h0M10.2 9h0" stroke-width="2.4"/>',
  skill: '<path d="m8 1.6 1.9 4 4.3.5-3.2 2.9.9 4.3L8 11.1l-3.9 2.2.9-4.3L1.8 6.1l4.3-.5z" FILL/>',
  plan: '<rect x="2.8" y="2.6" width="10.4" height="12" rx="1.6" FILL/><path d="M5.6 6.4h4.8M5.6 9.2h4.8M5.6 12h3"/>',
  think: '<path d="M4.2 11.2a3 3 0 0 1-.4-5.9 3.4 3.4 0 0 1 6.4-1 2.9 2.9 0 0 1 2.4 5.2 2.6 2.6 0 0 1-3.6 1.8 3 3 0 0 1-4.8-.1z" FILL/><circle cx="3.4" cy="14" r="1"/><circle cx="1.6" cy="15.4" r=".6"/>',
  monitor: '<path d="M1.4 8s2.6-4.6 6.6-4.6S14.6 8 14.6 8 12 12.6 8 12.6 1.4 8 1.4 8z" FILL/><circle cx="8" cy="8" r="2.1"/>',
  workflow: '<circle cx="3.4" cy="4" r="2" FILL/><circle cx="12.6" cy="4" r="2" FILL/><circle cx="8" cy="12.4" r="2" FILL/><path d="M5.4 4h5.2M4.4 5.8l2.6 4.8M11.6 5.8 9 10.6"/>',
  gear: '<circle cx="8" cy="8" r="4.2" FILL/><circle cx="8" cy="8" r="1.4"/><path d="M8 1.4v2.4M8 12.2v2.4M1.4 8h2.4M12.2 8h2.4M3.3 3.3l1.7 1.7M11 11l1.7 1.7M3.3 12.7 5 11M11 5l1.7-1.7"/>',
  chat: '<path d="M2 3.2h12v7.6H7.4L4.2 14v-3.2H2z" FILL/><path d="M5 7h0M8 7h0M11 7h0" stroke-width="2"/>',
  sleep: '<path d="M3 4h4L3 9h4M9 8h3.4L9 12.4h3.4" />',
}
const TOOL_FILL: Record<ToolKind, string> = {
  search: 'var(--yellow)', read: '#fff3c4', edit: 'var(--yellow)', shell: '#2b2b33', web: 'var(--info)', agent: 'var(--m-sonnet)',
  skill: 'var(--yellow)', plan: '#ffffff', think: '#ffffff', monitor: '#ffffff', workflow: 'var(--m-haiku)', gear: 'var(--inactive)', sleep: 'none', chat: 'var(--yellow)',
}
export const toolIcon = (kind: ToolKind, cx: number, cy: number, size = 14, color = 'var(--sec)') => {
  const comic = isComic()
  const inner = TOOL_PATH[kind].replace(/FILL/g, comic ? `fill="${TOOL_FILL[kind]}"` : 'fill="none"')
  const stroke = comic ? 'var(--ink)' : color
  const extra = kind === 'shell' && comic ? '<path d="m4.2 6.6 2.2 1.6-2.2 1.6M8.4 10.2h3.6" fill="none" stroke="#9cff9c" stroke-width="1.6" stroke-linecap="round"/>' : ''
  return at(cx, cy, size + (comic ? 2 : 0), inner + extra, ` fill="none" stroke="${stroke}" stroke-width="${comic ? 1.7 : 1.6}" stroke-linecap="round" stroke-linejoin="round"`)
}

// ---- avatars, bursts, bubbles (comic) --------------------------------------------

export type Face = 'busy' | 'think' | 'done' | 'fail' | 'stall' | 'idle'
export type Role = 'mastermind' | 'referee' | 'judge'
/** The part an agent plays, when its task or its type names one. */
export const roleOf = (...names: (string | undefined)[]): Role | undefined => {
  const text = names.filter(Boolean).join(' ').replace(/[-_]/g, ' ')
  return /\b(?:referee|umpire)/i.test(text) ? 'referee' : /\b(?:judges?|judging|jury|arbiter|arbitrator|adjudicat\w*)\b/i.test(text) ? 'judge' : undefined
}

const BRAIN =
  'M9 3.2C7.8 1.5 5.4 1.7 4.8 3.5 3 3.6 1.9 5.3 2.5 6.9 1.1 8 1.1 10 2.5 11 2.3 12.9 3.8 14.3 5.5 14.1 6.3 15.8 8.2 15.9 9 14.8 9.8 15.9 11.7 15.8 12.5 14.1 14.2 14.3 15.7 12.9 15.5 11 16.9 10 16.9 8 15.5 6.9 16.1 5.3 15 3.6 13.2 3.5 12.6 1.7 10.2 1.5 9 3.2Z'
const brain = (color: string, isBusy: boolean) =>
  // Sparks while it is at work, then the two halves and their folds.
  (isBusy ? '<path d="M9 .9V-.9M4.6 1.6 3.6.1M13.4 1.6l1-1.5" stroke="var(--warn)" stroke-width="1.3" stroke-linecap="round"><animate attributeName="opacity" values="1;.15;1" dur="0.9s" repeatCount="indefinite"/></path>' : '') +
  `<path d="${BRAIN}" fill="${color}" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round"/>` +
  '<path d="M9 3.4v3.4M5 5.1c1 0 1.7.6 1.7 1.6M13 5.1c-1 0-1.7.6-1.7 1.6M3.7 11.7c.8-.2 1.5.1 1.8.8M14.3 11.7c-.8-.2-1.5.1-1.8.8" fill="none" stroke="var(--ink)" stroke-width="1" stroke-linecap="round"/>' +
  '<ellipse cx="6" cy="9.4" rx="2.4" ry="2.1" fill="#fff" fill-opacity=".85"/><ellipse cx="12" cy="9.4" rx="2.4" ry="2.1" fill="#fff" fill-opacity=".85"/>'

// What a referee and a judge wear over the robot's head.
const COSTUME: Record<'referee' | 'judge', string> = {
  referee:
    '<path d="M3 6.2C3.1 2.9 5.6 1 9 1s5.9 1.9 6 5.2z" fill="#fff" stroke="#1b1b1f" stroke-width="1.3" stroke-linejoin="round"/>' +
    '<path d="M6 2v4M9 1.2v5M12 2v4" stroke="#1b1b1f" stroke-width="1.5"/><path d="M1.6 6.4h14.8" stroke="#1b1b1f" stroke-width="1.9" stroke-linecap="round"/>' +
    '<path d="M9.4 12.4h4.4v1a2.3 2.3 0 1 1-4.4.6z" fill="var(--yellow)" stroke="#1b1b1f" stroke-width="1" stroke-linejoin="round"/><circle cx="11.6" cy="14.2" r=".7" fill="#1b1b1f"/>',
  judge:
    '<path d="M2.4 13.6c-1.8-.4-1.9-2.4-.7-3-1.2-.8-1-2.6.3-3C1.700 3.600 4.800 1.200 9 1.200s7.300 2.400 7 6.400c1.300.4 1.500 2.200.3 3 1.200.6 1.100 2.600-.7 3-.8-1.200-1-3.600-.9-5.800C13 7.200 11 6 9 5.400 7 6 5 7.200 3.300 7.800c.1 2.200-.1 4.600-.9 5.800z" fill="#f4f1ea" stroke="#1b1b1f" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M4.600 4.700q1-.9 2-.2M8 3.500q1-.9 2 0M11.400 4.500q1-.7 2 .2" fill="none" stroke="#1b1b1f" stroke-width=".8" stroke-linecap="round"/>' +
    '<path d="m12.400 17.200 3-3" stroke="#1b1b1f" stroke-width="2.600" stroke-linecap="round"/><path d="m12.400 17.200 3-3" stroke="#a9743f" stroke-width="1.300" stroke-linecap="round"/><path d="m13.700 12.500 3.500 3.500" stroke="#1b1b1f" stroke-width="3.400" stroke-linecap="round"/><path d="m13.700 12.500 3.500 3.500" stroke="#a9743f" stroke-width="1.900" stroke-linecap="round"/>',
}

/** A small robot head in the model's colour, whose face says how it is doing. */
export const avatar = (color: string, cx: number, cy: number, face: Face, size = 22, role?: Role) => {
  const eyes: Record<Face, string> = {
    busy: '<circle cx="6" cy="9.4" r="1.7" fill="#fff" stroke="var(--ink)" stroke-width=".9"/><circle cx="12" cy="9.4" r="1.7" fill="#fff" stroke="var(--ink)" stroke-width=".9"/><circle cx="6.4" cy="9.4" r=".8" fill="#1b1b1f"/><circle cx="12.4" cy="9.4" r=".8" fill="#1b1b1f"/>',
    think: '<path d="M4.6 9.6h2.8M10.6 9.6h2.8" stroke="#1b1b1f" stroke-width="1.5" stroke-linecap="round"/>',
    done: '<path d="M4.6 10.2 6 8.6l1.4 1.6M10.6 10.2 12 8.6l1.4 1.6" fill="none" stroke="#1b1b1f" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    fail: '<path d="m4.8 8.2 2.4 2.4m0-2.4-2.4 2.4m6-2.4 2.4 2.4m0-2.4-2.4 2.4" stroke="#1b1b1f" stroke-width="1.4" stroke-linecap="round"/>',
    stall: '<path d="M4.6 10h2.8M10.6 10h2.8" stroke="#1b1b1f" stroke-width="1.5" stroke-linecap="round"/>',
    idle: '<circle cx="6" cy="9.4" r="1" fill="#1b1b1f"/><circle cx="12" cy="9.4" r="1" fill="#1b1b1f"/>',
  }
  const mouth: Record<Face, string> = {
    busy: '<path d="M7 13h4" stroke="#1b1b1f" stroke-width="1.3" stroke-linecap="round"/>',
    think: '<path d="M7.6 13.2h2.8" stroke="#1b1b1f" stroke-width="1.3" stroke-linecap="round"/>',
    done: '<path d="M6.6 12.4q2.4 2.2 4.8 0" fill="none" stroke="#1b1b1f" stroke-width="1.3" stroke-linecap="round"/>',
    fail: '<path d="M6.6 13.8q2.4-2 4.8 0" fill="none" stroke="#1b1b1f" stroke-width="1.3" stroke-linecap="round"/>',
    stall: '<ellipse cx="9" cy="13.2" rx="1.2" ry=".9" fill="#1b1b1f"/>',
    idle: '<path d="M7.4 13h3.2" stroke="#1b1b1f" stroke-width="1.3" stroke-linecap="round"/>',
  }
  const bulb = face === 'busy' ? 'var(--yellow)' : face === 'fail' ? 'var(--err)' : face === 'done' ? 'var(--ok)' : '#ffffff'
  const blink = face === 'busy' ? '<animate attributeName="opacity" values="1;.3;1" dur="0.9s" repeatCount="indefinite"/>' : ''
  const zzz = face === 'stall' ? `<text x="15" y="4" style="font-family:Impact,sans-serif;font-size:6px;fill:var(--ink)">z<tspan dy="-2" style="font-size:5px">z</tspan></text>` : ''
  const antenna = `<path d="M9 4.2V1.8" stroke="var(--ink)" stroke-width="1.4" stroke-linecap="round"/><circle cx="9" cy="1.6" r="1.4" fill="${bulb}" stroke="var(--ink)" stroke-width="1">${blink}</circle>`
  const robot =
    `<rect x="1.4" y="7.4" width="2" height="4" rx="1" fill="${color}" stroke="var(--ink)" stroke-width="1"/><rect x="14.6" y="7.4" width="2" height="4" rx="1" fill="${color}" stroke="var(--ink)" stroke-width="1"/>` +
    `<rect x="2.6" y="4.2" width="12.8" height="11.4" rx="3.4" fill="${color}" stroke="var(--ink)" stroke-width="1.5"/>` +
    `<rect x="3.8" y="7" width="10.4" height="5" rx="2.2" fill="#ffffff" fill-opacity=".55"/>`
  const inner =
    role === 'mastermind' ? brain(color, face === 'busy') + eyes[face] + mouth[face] + zzz
    : role ? robot + eyes[face] + (role === 'referee' ? '' : mouth[face]) + COSTUME[role] + zzz
    : antenna + robot + eyes[face] + mouth[face] + zzz
  return `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 18})">${inner}</g>`
}

/** The person: a detective in a hat and moustache, so nobody mistakes them for a robot. */
export const inspector = (cx: number, cy: number, size = 22) =>
  `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 18})"><circle cx="9" cy="10.8" r="5.9" fill="#ffd9b0" stroke="var(--ink)" stroke-width="1.4"/>` +
  '<path d="M4.4 6.6C4.6 3 6 1.2 9 1.6c3-.4 4.4 1.4 4.6 5z" fill="#b08d57" stroke="var(--ink)" stroke-width="1.2" stroke-linejoin="round"/>' +
  '<path d="M4.5 5.2h9v1.6h-9z" fill="#4a3420"/><ellipse cx="9" cy="7" rx="8" ry="1.5" fill="#b08d57" stroke="var(--ink)" stroke-width="1.2"/>' +
  '<circle cx="6.8" cy="10.4" r=".85" fill="#1b1b1f"/><circle cx="11.2" cy="10.4" r=".85" fill="#1b1b1f"/>' +
  '<path d="M9 12.5c-1.2-.9-2.9-.6-3.8.9 1.4.5 2.8.4 3.8-.3 1 .7 2.4.8 3.8.3-.9-1.5-2.6-1.8-3.8-.9z" fill="#3a2717"/><path d="M8 14.9h2" stroke="#1b1b1f" stroke-width="1" stroke-linecap="round"/></g>'

/** A starburst with a word in it, slightly tilted, as a comic panel shouts. */
export const burst = (x: number, y: number, word: string, fill = 'var(--yellow)', live = false) => {
  const text = esc(word)
  const tw = word.length * 8.2
  const rx = tw / 2 + 16
  const ry = 15
  const cx = x + rx
  const pts: string[] = []
  const n = 18
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const r = i % 2 ? 0.74 : 1
    pts.push(`${(cx + Math.cos(a) * rx * r).toFixed(1)},${(y + Math.sin(a) * ry * r).toFixed(1)}`)
  }
  const wobble = live ? `<animateTransform attributeName="transform" type="rotate" values="-4 ${cx} ${y};-1 ${cx} ${y};-4 ${cx} ${y}" dur="1.4s" repeatCount="indefinite"/>` : ''
  return {
    w: rx * 2,
    out: `<g transform="rotate(-4 ${cx} ${y})">${wobble}<polygon points="${pts.join(' ')}" class="burst" style="fill:${fill}"/><text x="${cx}" y="${y + 4.6}" class="sfx" text-anchor="middle">${text}</text></g>`,
  }
}

/** A speech bubble with its tail pointing at (tx, ty): above it, or to one side. */
export const bubble = (x: number, y: number, w: number, h: number, tx: number, ty: number, at?: 'left' | 'right') => {
  const side = at ?? (ty < y ? 'top' : 'left')
  const ex = side === 'right' ? x + w : x
  const inset = side === 'left' ? 1.4 : side === 'right' ? -1.4 : 0
  const a = side === 'top' ? { x: Math.max(x + 12, Math.min(tx - 6, x + w - 24)), y } : { x: ex, y: y + 8 }
  const b = side === 'top' ? { x: a.x + 12, y } : { x: ex, y: y + 19 }
  return (
    `<rect class="bubble" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/>` +
    // Covers the bubble's own outline where the tail joins it.
    `<path d="M${a.x + inset} ${a.y + (side === 'top' ? 1.4 : 0)} L${tx} ${ty} L${b.x + inset} ${b.y + (side === 'top' ? 1.4 : 0)}Z" style="fill:var(--bubble)"/>` +
    `<path d="M${a.x} ${a.y} L${tx} ${ty} L${b.x} ${b.y}" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round"/>`
  )
}
