import type { Milestone, ProjectLog, WorkSpan } from '../types'
import { modelLook } from './models'
import { SHADOW, badge, cut, esc, fit, isComic, panel, shout, svg, wrap } from './theme'
import type { Picture } from './theme'

// The shooting schedule: the moments that shaped a project's design, over a
// Gantt chart of when its sessions and their agents were at work. Kept per
// project, privately, so it spans every session in that folder.

const MILESTONES_MAX = 60
const SPANS_MAX = 40
const AGENTS_PER_SPAN = 12
const ROWS = 6
const LISTED = 4
const MARKS = 9

export const KINDS: Record<Milestone['kind'], { comic: string; clean: string; fill: string }> = {
  release: { comic: 'Premiere', clean: 'Release', fill: 'var(--ok)' },
  decision: { comic: "Director's call", clean: 'Design decision', fill: 'var(--yellow)' },
  change: { comic: 'Plot twist', clean: 'Changed course', fill: 'var(--warn)' },
}

export const isKind = (v: unknown): v is Milestone['kind'] => v === 'release' || v === 'decision' || v === 'change'

export const emptyLog = (project: string): ProjectLog => ({ project, milestones: [], spans: [] })

/** A worktree's main project: work in `<project>/.claude/worktrees/<name>` belongs to `<project>`. */
export const mainProject = (dir: string) => dir.replace(/[\\/]\.claude[\\/]worktrees[\\/][^\\/]+[\\/]?$/, '')

/** A file name for a project folder, as Claude Code names its own project folders. */
export const slugOf = (dir: string) => dir.replace(/[^a-zA-Z0-9]/g, '-')

/** The folder's last part: what the panel calls the project. */
export const projectName = (dir: string) => dir.split(/[\\/]/).filter(Boolean).pop() ?? dir

/** A log read from disk, with anything malformed dropped. */
export const asLog = (raw: unknown, project: string): ProjectLog => {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProjectLog>
  const milestones = (Array.isArray(o.milestones) ? o.milestones : []).filter(
    (m): m is Milestone => !!m && typeof m.id === 'string' && isKind(m.kind) && typeof m.title === 'string' && typeof m.at === 'number',
  )
  const spans = (Array.isArray(o.spans) ? o.spans : []).filter(
    (s): s is WorkSpan => !!s && typeof s.sessionId === 'string' && typeof s.start === 'number' && typeof s.end === 'number',
  )
  return { project: typeof o.project === 'string' ? o.project : project, milestones, spans: spans.map(s => ({ ...s, agents: Array.isArray(s.agents) ? s.agents : [] })) }
}

export const addMilestone = (log: ProjectLog, m: Milestone): ProjectLog => ({
  ...log,
  milestones: [...log.milestones.filter(x => x.id !== m.id), m].sort((a, b) => a.at - b.at).slice(-MILESTONES_MAX),
})

/** The session's span, replacing its earlier one; the start is the earliest seen. */
export const upsertSpan = (log: ProjectLog, s: WorkSpan): ProjectLog => {
  const was = log.spans.find(x => x.sessionId === s.sessionId)
  const span: WorkSpan = { ...s, start: Math.min(s.start, was?.start ?? s.start), agents: s.agents.slice(-AGENTS_PER_SPAN) }
  return { ...log, spans: [...log.spans.filter(x => x.sessionId !== s.sessionId), span].sort((a, b) => a.start - b.start).slice(-SPANS_MAX) }
}

/**
 * `/agents-graph milestone Title - why`: the words after `milestone`, split at
 * the first ` - ` into a title and the reason. Null when the words are not that.
 */
export const parseMilestoneArgs = (args: string): { title: string; why: string } | null => {
  const m = /^\s*milestone\b\s*(.*)$/is.exec(args)
  if (!m) return null
  const text = m[1]!.trim()
  if (!text) return null
  const at = text.indexOf(' - ')
  return at < 0 ? { title: cut(text, 120), why: '' } : { title: cut(text.slice(0, at).trim(), 120), why: cut(text.slice(at + 3).trim(), 300) }
}

/** A release a shell command makes: `gh release create v1.2` or `git tag v1.2`. */
export const releaseOf = (command: string): { title: string; why: string } | null => {
  const gh = /\bgh\s+release\s+create\s+["']?([^\s"']+)/.exec(command)
  const tag = gh ? null : /\bgit\s+tag\s+(?:-[asf]\s+)*["']?(v?\d[\w.\-]*)/.exec(command)
  const name = gh?.[1] ?? tag?.[1]
  if (!name || name.startsWith('-')) return null
  const said = /(?:--title|-t|-m|--message)\s+(?:"([^"]+)"|'([^']+)')/.exec(command)
  return { title: name, why: cut(said?.[1] ?? said?.[2] ?? '', 300) }
}

// ---- drawing ----------------------------------------------------------------

const DAY = 86_400_000
const HOUR = 3_600_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayLabel = (t: number, withMonth: boolean) => {
  const d = new Date(t)
  return withMonth ? `${MONTHS[d.getMonth()]} ${d.getDate()}` : String(d.getDate())
}
const hourLabel = (t: number) => `${String(new Date(t).getHours()).padStart(2, '0')}:00`
const startOfDay = (t: number) => {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Ticks for the axis: days over a long range, hours over a short one. */
const ticks = (t0: number, t1: number): { at: number; label: string }[] => {
  const range = t1 - t0
  if (range > 2 * DAY) {
    const every = Math.max(1, Math.ceil(range / DAY / 5))
    const out: { at: number; label: string }[] = []
    for (let t = startOfDay(t0) + DAY, i = 0; t < t1; t += DAY * every, i++) out.push({ at: t, label: dayLabel(t, i === 0) })
    return out
  }
  const step = [1, 2, 3, 4, 6, 12].find(h => range / (h * HOUR) <= 5) ?? 24
  const out: { at: number; label: string }[] = []
  const first = Math.ceil(t0 / (step * HOUR)) * step * HOUR
  for (let t = first; t < t1; t += step * HOUR) out.push({ at: t, label: hourLabel(t) })
  return out
}

const starburst = (cx: number, cy: number, r: number, fill: string, n = 9) => {
  const pts: string[] = []
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2
    const rr = i % 2 ? r * 0.55 : r
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`)
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round"/>`
}
const diamond = (cx: number, cy: number, r: number, fill: string) =>
  `<path d="M${cx.toFixed(1)} ${(cy - r).toFixed(1)}L${(cx + r).toFixed(1)} ${cy.toFixed(1)}L${cx.toFixed(1)} ${(cy + r).toFixed(1)}L${(cx - r).toFixed(1)} ${cy.toFixed(1)}Z" fill="${fill}"/>`
const mark = (cx: number, cy: number, kind: Milestone['kind'], n: number) =>
  (isComic() ? starburst(cx, cy, 10, KINDS[kind].fill) : diamond(cx, cy, 7.5, KINDS[kind].fill)) +
  `<text x="${cx.toFixed(1)}" y="${(cy + 3.4).toFixed(1)}" class="b num" style="font-size:9.5px;text-anchor:middle;fill:#1b1b1f">${n}</text>`
const clapper = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><rect x="1" y="5" width="14" height="9" rx="1" fill="var(--paper)" stroke="var(--ink)" stroke-width="1.6"/><path d="M1 5l1-4 13 1.5-1 3.5z" fill="var(--ink)"/><path d="M5 1.6l-1.6 3.6M9.5 2.1l-1.6 3.4" stroke="var(--paper)" stroke-width="1.6"/></g>`
const colorOf = (id: string | undefined) => modelLook(id)?.color ?? 'var(--bar)'
const when = (t: number, now: number) => (now - t < DAY && new Date(t).getDate() === new Date(now).getDate() ? hourLabel(t).replace(':00', `:${String(new Date(t).getMinutes()).padStart(2, '0')}`) : dayLabel(t, true))

/**
 * The panel, or null while the project has no milestone: a lane of numbered
 * marks over a Gantt chart of the newest sessions, then the newest milestones
 * with why they were decided and who made the call.
 */
export const schedulePicture = (log: ProjectLog | null, now: number, W: number, liveSession?: string): Picture | null => {
  if (!log || !log.milestones.length) return null
  const comic = isComic()
  const pw = W - 13 - SHADOW()
  const x0 = 6.5 + 15.5
  const x1 = 6.5 + pw - 15.5
  const rows = log.spans.slice().sort((a, b) => b.end - a.end).slice(0, ROWS).sort((a, b) => a.start - b.start)
  const t0raw = Math.min(...rows.map(s => s.start), ...log.milestones.slice(-MARKS).map(m => m.at))
  const t1 = Math.max(now, ...rows.map(s => s.end))
  const t0 = Math.min(t0raw, t1 - HOUR)
  const marks = log.milestones.filter(m => m.at >= t0).slice(-MARKS)
  const first = log.milestones.length - marks.length

  let y = 28
  let out = (comic ? clapper(x0, y - 13) : '') + `<text x="${comic ? x0 + 22 : x0}" y="${y}" class="h4">${esc(shout(comic ? 'Shooting schedule' : 'Milestones'))}<tspan class="cnt"> (${log.milestones.length})</tspan></text>`
  y += 17
  out += `<text x="${x0}" y="${y}" class="sec sm">${esc(fit(comic ? `${log.project}: scenes, and the calls that shaped them.` : `${log.project}: work by session, and key decisions.`, x1 - x0, 6.2))}</text>`

  const L = x0 + 116
  const R = x1 - 6
  const X = (t: number) => L + ((Math.min(t1, Math.max(t0, t)) - t0) / (t1 - t0)) * (R - L)

  // The lane of marks, staggered so close ones don't cover each other.
  y += 31
  const lane = y
  const chartEnd = lane + 20 + Math.max(1, rows.length) * 22
  out += `<text x="${x0}" y="${lane + 4}" class="sm b">${esc(comic ? 'Big moments' : 'Milestones')}</text>`
  out += `<path d="M${L} ${lane} H${R}" stroke="var(--ink)" stroke-width="${comic ? 2 : 1}" opacity="${comic ? 1 : 0.35}"/>`
  marks.forEach(m => (out += `<path d="M${X(m.at).toFixed(1)} ${lane} V${chartEnd}" class="line"/>`))
  marks.forEach((m, i) => {
    const yy = lane + (i % 2 ? 10 : -10)
    out += `<path d="M${X(m.at).toFixed(1)} ${lane} V${yy}" stroke="var(--ink)" stroke-width="1.2"/>` + mark(X(m.at), yy, m.kind, first + i + 1)
  })

  // One row per session: a thick bar while it worked, thin ones for its agents.
  y += 20
  if (!rows.length) {
    y += 22
    out += `<text x="${x0}" y="${y}" class="sm sec">${esc(comic ? 'No scenes logged yet.' : 'No sessions recorded yet.')}</text>`
  }
  rows.forEach((s, i) => {
    y += 22
    if (i % 2 === 0) out += `<rect x="${x0 - 4}" y="${y - 14}" width="${x1 - x0 + 8}" height="20" rx="4" fill="var(--ink)" fill-opacity=".04"/>`
    out += `<text x="${x0}" y="${y}" class="sm">${esc(fit(s.title || 'Untitled', 112, 5.8))}</text>`
    const a = X(s.start)
    const w = Math.max(4, X(s.end) - a)
    const live = s.sessionId === liveSession
    out += comic
      ? `<rect x="${(a + 2).toFixed(1)}" y="${y - 9}" width="${w.toFixed(1)}" height="12" rx="6" style="fill:var(--shadow)"/><rect x="${a.toFixed(1)}" y="${y - 11}" width="${w.toFixed(1)}" height="12" rx="6" fill="${colorOf(s.model)}" stroke="var(--ink)" stroke-width="1.6"/>` +
        (live && w > 6 ? `<rect x="${(a + 1).toFixed(1)}" y="${y - 10}" width="${(w - 2).toFixed(1)}" height="10" rx="5" fill="url(#stripes)"/>` : '')
      : `<rect x="${a.toFixed(1)}" y="${y - 8}" width="${w.toFixed(1)}" height="6" rx="2" fill="${colorOf(s.model)}"/>`
    for (const g of s.agents) {
      const ga = X(g.start)
      const gw = Math.max(3, X(g.end) - ga)
      out += `<rect x="${ga.toFixed(1)}" y="${comic ? y - 2 : y - 1}" width="${gw.toFixed(1)}" height="${comic ? 5 : 4}" rx="2" fill="${colorOf(g.model)}"${comic ? ' stroke="var(--ink)" stroke-width="1"' : ''}/>`
    }
  })

  // The axis, with today's line.
  y += 18
  out += `<path d="M${L} ${y - 8} H${R}" class="line"/>`
  for (const k of ticks(t0, t1)) if (X(now) - X(k.at) > 46) out += `<text x="${X(k.at).toFixed(1)}" y="${y + 4}" class="sec sm num" style="text-anchor:middle">${esc(k.label)}</text>`
  out += `<path d="M${X(now).toFixed(1)} ${lane} V${y - 8}" stroke="var(--err)" stroke-width="1.4" stroke-dasharray="3 3"/>`
  out += `<text x="${(X(now) - 2).toFixed(1)}" y="${y + 4}" class="sm b end" style="fill:var(--err)">${comic ? 'NOW' : 'Now'}</text>`

  // The newest milestones, with their reasons.
  y += 14
  const listed = log.milestones.slice(-LISTED).reverse()
  listed.forEach((m, j) => {
    const n = log.milestones.length - j
    out += `<path class="line" d="M${x0} ${y + 6} H${x1}"/>`
    y += 26
    out += mark(x0 + 8, y - 4, m.kind, n)
    const label = comic ? KINDS[m.kind].comic : KINDS[m.kind].clean
    const b = badge(label, KINDS[m.kind].fill, x0 + 24, y - 13)
    const bw = b.w * (comic ? 1.12 : 1)
    const date = when(m.at, now)
    const room = x1 - x0 - 40 - bw - date.length * 6.4
    out += b.out + `<text x="${x1}" y="${y}" class="sec sm end num">${esc(date)}</text>`
    // A title too long to sit beside its badge gets a line of its own.
    if (m.title.length * (comic ? 7.4 : 6.9) <= room) out += `<text x="${(x0 + 32 + bw).toFixed(1)}" y="${y}" class="b">${esc(m.title)}</text>`
    else {
      y += 17
      out += `<text x="${x0 + 24}" y="${y}" class="b">${esc(fit(m.title, x1 - x0 - 24, comic ? 7.4 : 6.9))}</text>`
    }
    for (const l of m.why ? wrap(m.why, x1 - x0 - 24, 2, 6.2) : []) {
      y += 15
      out += `<text x="${x0 + 24}" y="${y}" class="sm sec">${esc(l)}</text>`
    }
    y += 14
    out += `<text x="${x0 + 24}" y="${y}" class="sm sec" style="font-style:italic">${esc(fit(`${comic ? 'Called by' : 'By'} ${m.by}`, x1 - x0 - 24, 6.2))}</text>`
  })
  const earlier = log.milestones.length - listed.length
  if (earlier > 0) {
    y += 22
    out += `<text x="${x0}" y="${y}" class="sec sm">${esc(`+ ${earlier} earlier milestone${earlier === 1 ? '' : 's'}`)}</text>`
  }
  const h = y + 16
  return svg(W, h + 3 + SHADOW(), panel(6.5, 0.5, pw, h, 16) + out)
}

/** One line for a surface without pictures, and for screen readers. */
export const scheduleLine = (log: ProjectLog | null) => {
  const m = log?.milestones ?? []
  if (!m.length) return ''
  const last = m[m.length - 1]!
  return `Milestones: ${m.length}, latest ${KINDS[last.kind].clean.toLowerCase()} "${last.title}"${last.why ? `: ${last.why}` : ''}`
}
