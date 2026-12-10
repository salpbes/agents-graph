import type { Agent, Limit, Skill, Snapshot, Step } from '../types'
import { agentEta, limitEta, limitName, planEta, span } from './eta'
import { agentDoing, moodWord, ticker, topTools } from './fun'
import type { Mood } from './fun'
import { avatar, bubble, burst, icon, roleOf, toolIcon, toolKind } from './icons'
import type { Face, Icon } from './icons'
import { modelLook, money } from './models'
import { SHADOW, badge, cut, esc, fit, isComic, modelBadge, panel, progressBar, shout, svg, wrap } from './theme'
import type { Picture } from './theme'
import { callsInLastMinute, cups, heartbeat } from './vitals'
import type { Pulse } from './vitals'

// The pictures. A session is a header (title, model, mood, commentary, plan
// progress, key figures, plan usage), its background work, and a body: the plan
// as steps, each subagent a card under the step it was spawned in, each skill a
// token, and the central casting: who did the work. Every part draws in both looks.

export type { Picture }
export { cut, esc }
export type SessionState = Mood

const PAD = 14
const RAIL = PAD + 14
const TEXT = RAIL + 17
const DONE_KEPT = 3
const FINISHED_SHOWN = 3
export const STALL_MS = 3 * 60_000

const LIVE = new Set(['pending', 'running', 'waiting', 'idle'])
export const isLive = (a: Agent) => LIVE.has(a.status)
export const isStalled = (a: Agent, now: number, all: Agent[] = []) =>
  a.status === 'running' &&
  (a.busy ?? 0) === 0 &&
  now - (a.activeAt ?? a.startedAt) > STALL_MS &&
  !all.some(k => k.parentId === a.id && isLive(k))

export const stateOf = (s: Snapshot, now: number): SessionState => {
  if (s.waitingAt > 0 && now - s.waitingAt > 1500) return 'waiting'
  if (s.agents.some(a => a.status === 'running') || (!s.isPaused && s.plan.some(st => st.status === 'in_progress')) || s.activity) return 'working'
  return 'idle'
}

// The commentary keeps its jokes; its emoji give way to drawn icons.
const plain = (s: string) => s.replace(/^[^\p{L}\p{N}"'(]+/u, '')
const sentence = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()

export const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}
export const tokens = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(n >= 100_000 ? 0 : 1)}k` : String(n)

const stepTime = (st: Step, now: number) =>
  !st.startedAt || st.status === 'pending' ? '' : clock((st.status === 'completed' ? (st.endedAt ?? now) : now) - st.startedAt)

const MOOD_ICON: Record<Mood, Icon> = { working: 'spinner', waiting: 'warning', idle: 'stopped' }
const MOOD_TEXT: Record<Mood, string> = { working: 'var(--info)', waiting: 'var(--warn)', idle: 'var(--inactive)' }
const MOOD_BURST: Record<Mood, string> = { working: 'var(--yellow)', waiting: '#ff9a8a', idle: '#d9d4c7' }

/** A container heading, with an icon in front of it in comic. */
const heading = (x: number, y: number, text: string, counter: string, kind?: Parameters<typeof toolIcon>[0]) => {
  const comic = isComic() && kind
  return (
    (comic ? toolIcon(kind, x + 8, y - 5, 15) : '') +
    `<text x="${comic ? x + 22 : x}" y="${y}" class="h4">${esc(shout(text))}<tspan class="cnt">${esc(counter)}</tspan></text>`
  )
}

// ---- plan usage ---------------------------------------------------------------------

// Dollars show only where each request is billed. No limits yet says nothing: a
// subscription has none either until the first answer after a start.
export const onPlan = (s: Snapshot) => (s.limits?.length ?? 0) > 0 || !s.isMetered
const ORDER = ['five_hour', 'seven_day']
const sortedLimits = (s: Snapshot) => [...(s.limits ?? [])].sort((a, b) => (ORDER.indexOf(a.kind) + 1 || 9) - (ORDER.indexOf(b.kind) + 1 || 9))
const limitFill = (pct: number) => (pct >= 95 ? 'var(--err)' : pct >= 80 ? 'var(--warn)' : 'var(--bar)')
const resetIn = (l: Limit, now: number) => (l.resetsAt ? `resets in ${span(l.resetsAt - now)}` : '')

const forecast = (s: Snapshot, now: number): [Icon, string, string] | null => {
  const l = sortedLimits(s)[0]
  if (!l) return null
  if (l.percentUsed >= 100) return ['error', 'var(--err)', `Limit reached: extra usage is billed until it ${resetIn(l, now) || 'resets'}.`]
  const eta = limitEta(l, now)
  if (eta && eta.beforeReset) {
    return ['warning', 'var(--warn)', `At this pace the ${limitName(l.kind).toLowerCase()} runs out in ~${span(eta.fullAt - now)}${l.resetsAt ? `, ${span(l.resetsAt - eta.fullAt)} before it resets` : ''}. Maybe let the agents nap.`]
  }
  if (eta && l.resetsAt) return ['success', 'var(--ok)', `On pace: it resets ${span(eta.fullAt - l.resetsAt)} before you would run out.`]
  if (l.perHour !== undefined) return ['success', 'var(--ok)', 'Barely moving. Plenty of room.']
  return ['info', 'var(--sec)', 'Measuring your pace…']
}

// ---- header -----------------------------------------------------------------------

export const headerPicture = (s: Snapshot, now: number, W: number, isOwn: boolean): Picture => {
  const comic = isComic()
  const mood = stateOf(s, now)
  const x0 = 22
  const x1 = W - 22 - SHADOW()
  const done = s.plan.filter(st => st.status === 'completed').length
  const live = s.agents.filter(a => a.status === 'running').length
  let out = ''

  // Title, counter, model.
  const mb = modelBadge(s.model, x1, 14, 'end')
  out += mb.out
  const counter = s.plan.length ? ` (${done}/${s.plan.length})` : ''
  const room = x1 - x0 - (mb.w ? mb.w + 10 : 0)
  const title = fit(shout(s.title || 'Untitled session'), room - counter.length * 7.6, comic ? 9.4 : 8.4)
  out += `<text x="${x0}" y="${comic ? 32 : 28}" class="h">${esc(title)}<tspan class="cnt">${counter}</tspan></text>`
  let y = comic ? 40 : 47

  const extra = [live ? `${live} agent${live > 1 ? 's' : ''} running` : '', !isOwn && s.updatedAt && now - s.updatedAt > 45_000 ? 'quiet' : ''].filter(Boolean).join(' · ')
  const said = plain(ticker(s, mood, now, clock))
  if (comic) {
    // A burst that shouts the mood, and the commentary in a speech bubble under it.
    const word = mood === 'idle' ? 'ZZZ…' : `${moodWord(mood, s.sessionId, now)}!`
    const b = burst(x0 - 2, y + 18, word, MOOD_BURST[mood], mood !== 'idle')
    out += b.out
    if (extra) out += `<text x="${x0 + b.w + 6}" y="${y + 22}" class="sec sm">${esc(fit(extra, x1 - x0 - b.w - 6, 5.4))}</text>`
    y += 42
    const lines = wrap(said, x1 - x0 - 20, 2, 6.5)
    const h = lines.length * 16 + 12
    out += bubble(x0, y, x1 - x0, h, x0 + b.w / 2 - 6, y - 8)
    lines.forEach((l, i) => (out += `<text x="${x0 + 10}" y="${y + 19 + i * 16}">${esc(l)}</text>`))
    y += h + 16
  } else {
    const desc = wrap(said, x1 - x0, 2, 6.5)
    desc.forEach((l, i) => (out += `<text x="${x0}" y="${y + i * 16}" class="sec">${esc(l)}</text>`))
    y += desc.length * 16
    out += icon(MOOD_ICON[mood], x0 + 7, y + 2)
    out += `<text x="${x0 + 20}" y="${y + 6.5}" style="fill:${MOOD_TEXT[mood]}">${esc(sentence(moodWord(mood, s.sessionId, now)))}${extra ? `<tspan class="sec"> · ${esc(extra)}</tspan>` : ''}</text>`
    y += 22
  }

  if (!isOwn) {
    if (s.plan.length) {
      out += progressBar(x0, y, x1 - x0, done / s.plan.length, 'var(--bar)', mood === 'working')
      y += 16
    }
    const five = sortedLimits(s)[0]
    const running = (s.tasks ?? []).filter(k => k.status === 'running').length
    const facts = [
      s.context ? `${tokens(s.context)} context` : '',
      onPlan(s) ? (five ? `${limitName(five.kind)} ${Math.round(five.percentUsed)}%` : '') : s.cost ? money(s.cost) : '',
      running ? `${running} in background` : '',
    ].filter(Boolean).join(' · ')
    if (facts) {
      out += `<text x="${x0}" y="${y + 6}" class="sec sm">${esc(fit(facts, x1 - x0, 6.1))}</text>`
      y += 18
    }
    y += 4
  } else {
    out += `<path class="line" d="M6.5 ${y} H${W - 6.5 - SHADOW()}"/>`
    y += 18
    if (s.plan.length) {
      const cur = s.plan.find(st => st.status === 'in_progress')
      const pct = Math.round((done / s.plan.length) * 100)
      out += `<text x="${x0}" y="${y}" class="lab">${esc(shout('Plan'))}</text>`
      out += `<text x="${x1}" y="${y + 14}" class="sec sm end num">${pct}%</text>`
      out += progressBar(x0, y + 9, x1 - x0 - 40, done / s.plan.length, comic ? 'var(--ok)' : 'var(--bar)', !!cur)
      const eta = planEta(s.plan, now)
      const left = eta ? ` · ~${span(eta.ms)} left` : ''
      out += `<text x="${x0}" y="${y + 32}" class="sec sm">${esc(fit(`${done} of ${s.plan.length} steps${left}${cur ? ` · ${cur.content}` : done === s.plan.length ? ' · all done' : ''}`, x1 - x0, 6.1))}</text>`
      y += 56
    }
    // Key figures; two to a row when narrow; with an icon each in comic.
    const crew = s.agents.length ? `${live}/${s.agents.length} live` : 'Flying solo'
    const hot = s.contextPercent >= 80
    const running = (s.tasks ?? []).filter(k => k.status === 'running').length
    const pairs: [string, string, Parameters<typeof toolIcon>[0], boolean?][] = [
      ['Context', s.context ? `${tokens(s.context)} (${Math.round(s.contextPercent)}%)` : '-', 'think', hot],
      onPlan(s) ? ['Background', running ? `${running} running` : 'Nothing', 'gear'] : ['Cost', s.cost !== undefined ? money(s.cost) : '-', 'gear'],
      ['Agents', crew, 'agent'],
      ['Model', modelLook(s.model)?.name ?? '-', 'skill'],
    ]
    const perRow = x1 - x0 >= 460 ? 4 : 2
    const gap = 12
    const cw = (x1 - x0 - gap * (perRow - 1)) / perRow
    pairs.forEach(([label, value, kind, warn], i) => {
      const lx = x0 + (i % perRow) * (cw + gap)
      const cy = y + Math.floor(i / perRow) * 40
      const ix = comic ? 20 : 0
      if (comic) out += toolIcon(kind, lx + 8, cy + 6, 15)
      out += `<text x="${lx + ix}" y="${cy}" class="lab">${esc(shout(label))}</text>`
      if (warn) {
        out += icon('warning', lx + ix + 6, cy + 13, 12)
        out += `<text x="${lx + ix + 17}" y="${cy + 17}" style="fill:var(--warn);font-weight:700" class="num">${esc(fit(value, cw - ix - 18, 7))}</text>`
      } else out += `<text x="${lx + ix}" y="${cy + 17}" class="num">${esc(fit(value, cw - ix, 7))}</text>`
    })
    y += Math.ceil(pairs.length / perRow) * 40 - 6

    // Plan usage: a bar per window, and the forecast.
    const ls = sortedLimits(s)
    if (ls.length) {
      out += `<path class="line" d="M6.5 ${y + 4} H${W - 6.5 - SHADOW()}"/>`
      y += 24
      out += `<text x="${x0}" y="${y}" class="lab">${esc(shout('Plan usage'))}</text>`
      out += `<text x="${x1}" y="${y}" class="sec sm end">Billed only past these limits</text>`
      for (const l of ls) {
        y += 20
        const pace = l.perHour !== undefined && l.perHour > 0.05 ? ` · +${l.perHour}%/h` : ''
        out += `<text x="${x0}" y="${y}" class="sm">${esc(limitName(l.kind))}</text>`
        out += `<text x="${x1}" y="${y}" class="sec sm end num">${esc(`${Math.round(l.percentUsed)}%${pace}${resetIn(l, now) ? ` · ${resetIn(l, now)}` : ''}`)}</text>`
        out += progressBar(x0, y + 7, x1 - x0, l.percentUsed / 100, limitFill(l.percentUsed), !!pace)
        y += comic ? 13 : 10
      }
      const f = forecast(s, now)
      if (f) {
        const lines = wrap(f[2], x1 - x0 - 22, 2, 6.2)
        y += 20
        out += icon(f[0], x0 + 7, y - 4.5, 13)
        lines.forEach((l, i) => (out += `<text x="${x0 + 22}" y="${y + i * 16}" class="sm" style="fill:${f[1]};font-weight:${comic ? 700 : 400}">${esc(l)}</text>`))
        y += (lines.length - 1) * 16 + 4
      }
      y += 10
    }
  }

  const box = panel(6.5, 0.5, W - 13 - SHADOW(), y, 16, 'box', isOwn)
  return svg(W, y + 2 + SHADOW(), box + out)
}

// ---- agents ---------------------------------------------------------------------

type CardOpts = { peers: Agent[]; plan: boolean }
// A working agent's text changes length all the time, and a card that grew and
// shrank with it moved everything under it. While it works, each text keeps
// the most lines it has needed; the card fits itself again once it is done.
const kept = new Map<string, number>()
const keepLines = (a: Agent, part: string, n: number) => {
  const key = `${a.id}:${part}`
  if (!isLive(a)) {
    kept.delete(key)
    return n
  }
  const most = Math.max(n, kept.get(key) ?? 0)
  kept.set(key, most)
  return most
}

const agentCard = (a: Agent, x: number, y: number, w: number, now: number, all: Agent[], opts: CardOpts) => {
  const comic = isComic()
  const stalled = isStalled(a, now, all)
  const running = a.status === 'running'
  const busy = running && (a.busy ?? 0) > 0
  const kind: Icon =
    a.status === 'completed' ? 'success'
    : a.status === 'failed' ? 'error'
    : a.status === 'killed' ? 'stopped'
    : a.status === 'waiting' || stalled ? 'warning'
    : running ? (busy ? 'spinner' : 'progress')
    : 'pending'
  const face: Face =
    a.status === 'completed' ? 'done' : a.status === 'failed' || a.status === 'killed' ? 'fail' : stalled ? 'stall' : busy ? 'busy' : running ? 'think' : 'idle'
  const tone = kind === 'success' ? 'var(--ok)' : kind === 'error' ? 'var(--err)' : kind === 'warning' ? 'var(--warn)' : busy ? 'var(--info)' : 'var(--sec)'
  const eta = agentEta(a, opts.peers, now)
  const elapsed = clock((a.endedAt ?? now) - a.startedAt)
  const time = eta ? (eta.left > 0 ? `${elapsed} · ~${span(eta.left)} left` : `${elapsed} · over by ${span(-eta.left)}`) : elapsed
  const cw = w - SHADOW()
  const tx = comic ? x + 40 : x + 12
  let body = ''
  let y1 = y + 21

  // Avatar (comic), title and time.
  const look = modelLook(a.model)
  if (comic) body += avatar(look?.color ?? 'var(--m-other)', x + 20, y + 17, face, 25, roleOf(a.description, a.type))
  const timeW = time.length * 6.4 + 6
  body += `<text x="${tx}" y="${y1}" class="h4">${esc(fit(shout(a.description || a.type), x + cw - 12 - timeW - tx, comic ? 8 : 7.3))}</text>`
  body += `<text x="${x + cw - 12}" y="${y1}" class="sm num end" style="fill:${eta && eta.left <= 0 ? 'var(--warn)' : 'var(--sec)'}">${esc(time)}</text>`

  // What it says it is doing, in its own words (a speech bubble in comic).
  if (a.summary && isLive(a)) {
    const lines = wrap(a.summary, x + cw - 12 - tx - (comic ? 20 : 0), 2, 6.3)
    const roomFor = keepLines(a, 'summary', lines.length)
    if (comic) {
      const by = y1 + 9
      const bh = roomFor * 16 + 10
      body += bubble(tx - 2, by, x + cw - 10 - (tx - 2), bh, x + 30, y + 28)
      lines.forEach((l, i) => (body += `<text x="${tx + 8}" y="${by + 17 + i * 16}" class="sm">${esc(l)}</text>`))
      y1 = by + bh
    } else {
      for (const l of lines) {
        y1 += 17
        body += `<text x="${tx}" y="${y1}">${esc(l)}</text>`
      }
      y1 += (roomFor - lines.length) * 17
    }
  }

  // The tool in hand (or the last one), and its busiest tools.
  const [, doing] = agentDoing(a, now, stalled, clock(now - (a.activeAt ?? a.startedAt)))
  const counts = topTools(a)
  y1 += comic ? 22 : 19
  const lx = comic ? x + 12 : tx
  if (comic) body += toolIcon(busy ? toolKind(a.lastTool) : a.status === 'completed' || a.status === 'failed' ? 'skill' : stalled ? 'sleep' : 'think', lx + 7, y1 - 4.5, 14, tone)
  else body += icon(kind, tx + 6, y1 - 4.5, 13)
  const line = doing.charAt(0).toUpperCase() + doing.slice(1)
  const room = x + cw - 12 - (lx + 18)
  // Up to two lines for what it is doing; its busiest tools where there is room after it.
  const said = wrap(line, room, 2, 6.4)
  const last = said[said.length - 1] ?? ''
  const tail = counts ? fit(counts, room - last.length * 7 - 14, 6) : ''
  said.forEach((l, i) => {
    if (i) y1 += 15
    const more = i === said.length - 1 && tail.length > 5 ? `<tspan class="sec"> · ${esc(tail)}</tspan>` : ''
    body += `<text x="${lx + 18}" y="${y1}" class="sm"><tspan style="fill:${tone};font-weight:${comic ? 700 : 400}">${esc(l)}</tspan>${more}</text>`
  })
  y1 += (keepLines(a, 'doing', said.length) - said.length) * 15

  // Model badge, then its health.
  y1 += comic ? 9 : 8
  const mb = modelBadge(a.model, lx, y1)
  body += mb.out
  // Its vital signs: a row of their own while it lives (comic); else its cups, or in
  // clean its heartbeat, at the end of this one.
  const pulse: Pulse | null = stalled ? 'flat' : busy ? 'busy' : running || a.status === 'waiting' ? 'calm' : null
  const right = x + cw - 12
  const how = { effort: a.effort, rate: callsInLastMinute(a.calledAt, now) }
  const hasRow = comic && pulse !== null
  const drunk = hasRow ? { out: '', w: 0 } : cups(a.tokens, right, y1 - 2, 54)
  const beatW = !comic && pulse && cw > 290 ? 44 : 0
  const aside = drunk.w || beatW
  const calls = Object.entries(a.tools ?? {}).reduce((n, [t, c]) => (t === 'SubagentHandback' ? n : n + c), 0)
  const fill = a.tokens && a.contextMax ? Math.min(100, Math.round((a.tokens / a.contextMax) * 100)) : 0
  const facts = [
    a.tokens ? `${tokens(a.tokens)} tok${fill ? ` · ${fill}% ctx` : ''}` : '',
    calls ? `${calls} call${calls > 1 ? 's' : ''}` : '',
    a.errors ? `${a.errors} err` : '',
    !opts.plan && a.cost ? money(a.cost) : '',
    a.effort ? `${a.effort} effort` : '',
    a.type,
  ].filter(Boolean).join(' · ')
  const fx = lx + (mb.w ? mb.w + 8 : 0)
  body += `<text x="${fx}" y="${y1 + 13.5}" class="sec sm">${esc(fit(facts, x + cw - 12 - (aside ? aside + 10 : 0) - fx, 6.1))}</text>`
  body += drunk.out
  if (beatW && pulse) body += heartbeat(pulse, right - beatW, y1 - 2, beatW, how)
  if (hasRow && pulse) {
    y1 += 26
    const w = Math.min(130, Math.round((right - lx) * 0.45))
    body += heartbeat(pulse, lx, y1, w, how) + cups(a.tokens, right, y1 + 1, right - lx - w - 12).out
  }
  const h = y1 + 27 - y

  const out = `<g${isLive(a) ? '' : ' opacity="0.82"'}>${panel(x, y, cw, h, 12, 'card')}${body}</g>`
  return { out, h: h + SHADOW() }
}

// Skills as tokens: a diamond in clean, a star sticker in comic.
const skillTokens = (list: Skill[], x: number, y: number, maxW: number) => {
  const comic = isComic()
  let out = ''
  let cx = x
  for (const k of list) {
    const label = `${k.name.replace(/^[^:]+:/, '')}${k.count > 1 ? ` ×${k.count}` : ''}`
    const w = label.length * (comic ? 7 : 6.3) + 30
    if (cx + w > x + maxW) break
    const cls = k.status === 'active' ? 'tok on' : k.status === 'failed' ? 'tok x' : 'tok'
    const color = comic ? 'var(--body)' : k.status === 'active' ? 'var(--info)' : k.status === 'failed' ? 'var(--err)' : 'var(--sec)'
    out += `<rect class="${cls}" x="${cx}" y="${y}" width="${w}" height="22" rx="${comic ? 11 : 8}"/>`
    out += comic ? toolIcon('skill', cx + 12, y + 11, 12) : `<path d="M${cx + 10} ${y + 7} l4 4 -4 4 -4 -4 z" fill="${k.status === 'active' ? color : 'none'}" stroke="${color}" stroke-width="1.4"/>`
    out += `<text x="${cx + 22}" y="${y + 15}" class="sm" style="fill:${color}">${esc(label)}</text>`
    cx += w + 6
  }
  return out
}

const agentTree = (list: Agent[], all: Agent[], x: number, y: number, w: number, now: number, ticks: number[], opts: CardOpts) => {
  let out = ''
  for (const a of list) {
    const card = agentCard(a, x, y, w, now, all, opts)
    out += card.out
    ticks.push(y + Math.min(card.h / 2, 22))
    y += card.h + 8
    const kids = all.filter(k => k.parentId === a.id)
    if (kids.length) {
      const inner: number[] = []
      const sub = agentTree(kids, all, x + 16, y, w - 16, now, inner, opts)
      out += `<path class="conn" d="M${x + 8} ${y - 8} V${inner[inner.length - 1]}"/>`
      out += inner.map(t => `<path class="conn" d="M${x + 8} ${t} H${x + 16}"/>`).join('')
      out += sub.out
      y = sub.y
    }
  }
  return { out, y }
}

// ---- crew ---------------------------------------------------------------------------

const crew = (s: Snapshot, W: number, y0: number) => {
  type Row = { id: string; main: boolean; agents: number; tokens: number; cost: number }
  const comic = isComic()
  const rows = new Map<string, Row>()
  const row = (id: string) => rows.get(id) ?? rows.set(id, { id, main: false, agents: 0, tokens: 0, cost: 0 }).get(id)!
  const agentCost = s.agents.reduce((n, a) => n + (a.cost ?? 0), 0)
  if (s.model) {
    const r = row(s.model)
    r.main = true
    r.cost += Math.max(0, (s.cost ?? 0) - agentCost)
    r.tokens += s.context
  }
  for (const a of s.agents) {
    if (!a.model) continue
    const r = row(a.model)
    r.agents++
    r.tokens += a.tokens ?? 0
    r.cost += a.cost ?? 0
  }
  const byTokens = onPlan(s)
  const list = [...rows.values()].sort((a, b) => (byTokens ? b.tokens - a.tokens : b.cost - a.cost) || b.agents - a.agents)
  if (!list.length) return { out: '', y: y0 }
  const x0 = 6 + 16
  const x1 = W - 6 - 16 - SHADOW()
  const top = y0 + 6
  let y = top + 26
  const total = byTokens ? 0 : list.reduce((n, r) => n + r.cost, 0)
  const allTokens = list.reduce((n, r) => n + r.tokens, 0)
  const title = 'The central casting'
  const counter = ` (${list.length})`
  let out = heading(x0, y, title, counter, 'agent')
  // The total sits beside the heading only where both fit; the bar below says it too.
  const totalText = byTokens ? (allTokens ? `${tokens(allTokens)} tokens` : '') : total ? `${money(total)} total` : ''
  const headW = (comic ? 22 : 0) + shout(title).length * (comic ? 8.6 : 7.8) + counter.length * 6.6
  if (totalText && x0 + headW + 12 + totalText.length * 6.4 <= x1) out += `<text x="${x1}" y="${y}" class="sec sm end num">${esc(totalText)}</text>`
  y += 17
  out += `<text x="${x0}" y="${y}" class="sec sm">${byTokens ? 'Who did the heavy lifting, by tokens.' : 'Who did the work, and who sent the bill.'}</text>`
  y += 12
  const weight = (r: Row) => (byTokens ? r.tokens : total ? r.cost : r.agents + (r.main ? 1 : 0))
  const sum = list.reduce((n, r) => n + weight(r), 0) || 1
  let bx = x0
  for (const r of list) {
    const w = ((x1 - x0) * weight(r)) / sum
    if (w > 0.5) out += `<rect x="${bx.toFixed(1)}" y="${y}" width="${Math.max(1, w - 2).toFixed(1)}" height="${comic ? 10 : 8}" rx="${comic ? 3 : 2}" fill="${modelLook(r.id)!.color}"${comic ? ' stroke="var(--ink)" stroke-width="1.6"' : ''}/>`
    bx += w
  }
  y += comic ? 18 : 16
  for (const r of list) {
    const role = [r.main ? 'Mastermind' : '', r.agents ? `${r.agents} agent${r.agents > 1 ? 's' : ''}` : ''].filter(Boolean).join(' + ')
    out += `<path class="line" d="M${x0} ${y} H${x1}"/>`
    let rx = x0
    if (comic) {
      out += avatar(modelLook(r.id)!.color, x0 + 10, y + 17, r.main ? 'busy' : 'idle', 20, r.main ? 'mastermind' : undefined)
      rx = x0 + 24
    }
    const b = modelBadge(r.id, rx, y + 8)
    out += b.out
    const share = byTokens && allTokens ? `${Math.round((r.tokens / allTokens) * 100)}%` : ''
    const right = [r.tokens ? `${tokens(r.tokens)} tokens` : '', byTokens ? share : r.cost ? money(r.cost) : ''].filter(Boolean).join(' · ')
    out += `<text x="${rx + b.w + 8}" y="${y + 21}" class="sm">${esc(fit(role, x1 - right.length * 6.1 - 10 - (rx + b.w + 8), 6.3))}</text>`
    out += `<text x="${x1}" y="${y + 21}" class="sec sm end num">${esc(right)}</text>`
    y += 34
  }
  y += 4
  return { out: panel(6.5, top, W - 13 - SHADOW(), y - top, 16) + out, y: y + 2 + SHADOW() }
}

// ---- body -----------------------------------------------------------------------------

type RowT =
  | { kind: 'step'; step: Step; agents: Agent[]; skills: Skill[]; hidden: number }
  | { kind: 'folded'; label: string }
  | { kind: 'now'; label: string; agents: Agent[]; skills: Skill[]; hidden: number }

// Live agents, and the last few finished ones; the rest are counted, not drawn.
const shown = (list: Agent[]) => {
  const live = list.filter(isLive)
  const finished = list.filter(a => !isLive(a))
  const kept = finished.slice(-FINISHED_SHOWN)
  return { agents: [...kept, ...live], hidden: finished.length - kept.length }
}

export const bodyPicture = (s: Snapshot, now: number, W: number, withCrew = true, peers: Agent[] = s.agents): Picture => {
  const comic = isComic()
  const opts: CardOpts = { peers, plan: onPlan(s) }
  const top = s.agents.filter(a => !a.parentId || !s.agents.some(p => p.id === a.parentId))
  const ownSkills = s.skills.filter(k => !k.by)
  const steps = new Set(s.plan.map(st => st.content))
  const rows: RowT[] = []

  const firstOpen = s.plan.findIndex(st => st.status !== 'completed')
  const doneBefore = firstOpen < 0 ? s.plan.length : firstOpen
  const fold = Math.max(0, doneBefore - DONE_KEPT)
  if (fold > 1) {
    const hidden = s.plan.slice(0, fold)
    const nAgents = top.filter(a => hidden.some(h => h.content === a.step)).length
    rows.push({ kind: 'folded', label: `${fold} steps done${nAgents ? ` · ${nAgents} agent${nAgents > 1 ? 's' : ''}` : ''}` })
  }
  s.plan.forEach((st, i) => {
    if (fold > 1 && i < fold) return
    rows.push({ kind: 'step', step: st, ...shown(top.filter(a => a.step === st.content)), skills: ownSkills.filter(k => k.step === st.content) })
  })

  const loose = top.filter(a => !a.step || !steps.has(a.step))
  const recent = loose.filter(a => isLive(a) || (a.endedAt ?? now) >= s.turnAt)
  const older = loose.length - recent.length
  const looseSkills = ownSkills.filter(k => !k.step || !steps.has(k.step)).filter(k => k.status === 'active' || (!s.plan.length && (k.calledAt ?? 0) >= s.turnAt))
  const busyStep = s.plan.some(st => st.status === 'in_progress')
  if (older > 0) rows.push({ kind: 'folded', label: `${older} earlier agent${older > 1 ? 's' : ''}, retired with honours` })
  if (recent.length || looseSkills.length || (s.activity && !busyStep)) {
    rows.push({ kind: 'now', label: !busyStep && s.activity ? s.activity : s.plan.length ? 'Side quests' : 'This turn', ...shown(recent), skills: looseSkills })
  }

  const live = s.agents.filter(isLive).length
  let out = heading(22, 28, 'Mission log', ` (${s.agents.length} agent${s.agents.length === 1 ? '' : 's'}${live ? `, ${live} live` : ''})`, 'plan')
  let y = 44
  const nodes: number[] = []
  const textW = W - TEXT - PAD - 8 - SHADOW()
  if (!rows.length) {
    out += comic ? toolIcon('sleep', PAD + 14, y + 8, 14) : icon('info', PAD + 14, y + 8)
    const blank = wrap('No plan, no agents. A blank canvas, full of potential.', W - PAD * 2 - 40, 2, 6.6)
    blank.forEach((l, i) => (out += `<text x="${PAD + 28}" y="${y + 12 + i * 17}" class="sec">${esc(l)}</text>`))
    y += 28 + (blank.length - 1) * 17
  }
  for (const row of rows) {
    const cy = y + 9
    nodes.push(cy)
    if (row.kind === 'folded') {
      out += `<circle cx="${RAIL}" cy="${cy}" r="8" style="fill:var(--paper)"/>` + icon('success', RAIL, cy, 13)
      out += `<text x="${TEXT}" y="${cy + 4}" class="sec">${esc(row.label)}</text>`
      y += 28
      continue
    }
    let label: string[]
    let cls: string
    let time = ''
    let ic: Icon
    if (row.kind === 'step') {
      const st = row.step
      time = stepTime(st, now)
      const timeW = time ? time.length * 6.4 + 10 : 0
      label = wrap(st.content, textW - timeW)
      cls = st.status === 'in_progress' ? 'b' : st.status === 'completed' ? '' : 'ina'
      ic = st.status === 'completed' ? 'success' : st.status === 'in_progress' ? (s.isPaused ? 'progress' : 'spinner') : 'pending'
    } else {
      label = wrap(row.label, textW)
      cls = 'b'
      ic = row.agents.some(isLive) || s.activity ? 'spinner' : 'info'
    }
    out += `<circle cx="${RAIL}" cy="${cy}" r="9" style="fill:var(--paper)"/>` + icon(ic, RAIL, cy, 15)
    label.forEach((l, i) => (out += `<text x="${TEXT}" y="${cy + 4.5 + i * 17}" class="${cls}">${esc(l)}</text>`))
    if (time) out += `<text x="${W - PAD - 8 - SHADOW()}" y="${cy + 4.5}" class="sec sm num end">${time}</text>`
    y += 9 + label.length * 17
    if (row.skills.length) {
      y += 2
      out += skillTokens(row.skills, TEXT, y, textW)
      y += 28
    }
    if (row.agents.length) {
      y += 4
      const ticks: number[] = []
      const tree = agentTree(row.agents, s.agents, TEXT, y, textW, now, ticks, opts)
      // Down from the step to its last agent, and across to each.
      out += `<path class="conn" d="M${RAIL} ${cy + 10} V${ticks[ticks.length - 1]}"/>` + ticks.map(t => `<path class="conn" d="M${RAIL} ${t} H${TEXT}"/>`).join('')
      out += tree.out
      y = tree.y
    }
    if (row.hidden) {
      out += `<text x="${TEXT}" y="${y + 6}" class="sec sm">+ ${row.hidden} more finished agent${row.hidden > 1 ? 's' : ''}</text>`
      y += 16
    }
    y += 10
  }
  const rail = nodes.length > 1 ? `<path class="conn" d="M${RAIL} ${nodes[0]} V${nodes[nodes.length - 1]}"/>` : ''
  y += 4
  out = panel(6.5, 0.5, W - 13 - SHADOW(), y, 16) + rail + out
  y += 2 + SHADOW()
  // The central casting comes first, and the log below it.
  const c = withCrew ? crew(s, W, -5.5) : { out: '', y: 0 }
  if (!c.out) return svg(W, y, out)
  const below = c.y + 8
  return svg(W, below + y, c.out + `<g transform="translate(0 ${below})">${out}</g>`)
}

export const describe = (s: Snapshot, now: number) => {
  const done = s.plan.filter(st => st.status === 'completed').length
  const cur = s.plan.find(st => st.status === 'in_progress')
  const model = modelLook(s.model)?.name
  return `${s.title || 'Session'}: ${stateOf(s, now)}${model ? ` on ${model}` : ''}${s.plan.length ? `, ${done} of ${s.plan.length} steps done` : ''}${
    cur ? `, now on "${cur.content}"` : ''
  }, ${s.agents.filter(isLive).length} agents live.`
}

// ---- background work --------------------------------------------------------

const TASK_LABEL: Record<string, string> = { shell: 'Shell', monitor: 'Monitor', workflow: 'Workflow', subagent: 'Agent' }
const TASK_ICON: Record<string, Parameters<typeof toolIcon>[0]> = { shell: 'shell', monitor: 'monitor', workflow: 'workflow', subagent: 'agent' }

/** What runs in the background: running first, then what finished in the last ten minutes. */
export const tasksPicture = (s: Snapshot, now: number, W: number): Picture | null => {
  const comic = isComic()
  const all = s.tasks ?? []
  const running = all.filter(k => k.status === 'running').sort((a, b) => a.startedAt - b.startedAt)
  const recent = all.filter(k => k.status !== 'running' && k.endedAt && now - k.endedAt < 10 * 60_000).sort((a, b) => b.endedAt! - a.endedAt!).slice(0, 3)
  if (!running.length && !recent.length) return null
  const x0 = 6 + 16
  const x1 = W - 6 - 16 - SHADOW()
  let y = 28
  let out = heading(x0, y, 'Background', ` (${running.length} running)`, 'gear')
  y += 17
  const quip = running.length ? (running.length > 2 ? 'A whole team working while you chat.' : 'Ticking away while you chat.') : 'All done back here. Nothing left simmering.'
  out += `<text x="${x0}" y="${y}" class="sec sm">${quip}</text>`
  y += 8
  for (const k of [...running, ...recent]) {
    out += `<path class="line" d="M${x0} ${y + 6} H${x1}"/>`
    y += 26
    const live = k.status === 'running'
    out += icon(live ? 'spinner' : k.status === 'stopped' ? 'stopped' : 'success', x0 + 7, y - 4.5, 13)
    let tx: number
    if (comic) {
      out += toolIcon(TASK_ICON[k.type] ?? 'gear', x0 + 28, y - 4.5, 14)
      tx = x0 + 44
    } else {
      const b = badge(TASK_LABEL[k.type] ?? k.type, 'var(--badge-grey)', x0 + 20, y - 13.5)
      out += b.out
      tx = x0 + 20 + b.w + 8
    }
    const time = live ? clock(now - k.startedAt) : `${k.status === 'stopped' ? 'stopped' : 'done'} ${span(now - k.endedAt!)} ago`
    out += `<text x="${x1}" y="${y}" class="sec sm end num">${esc(time)}</text>`
    out += `<text x="${tx}" y="${y}"${live ? ' class="b"' : ' class="sec"'}>${esc(fit(k.description, x1 - tx - time.length * 6.2 - 12, 6.8))}</text>`
    if (k.command && k.command !== k.description) {
      y += 16
      out += `<text x="${x0 + 20}" y="${y}" class="sec sm" style="font-family:Monaco,Menlo,Consolas,monospace;font-size:10.5px">${esc(fit(k.command, x1 - x0 - 20, 6.3))}</text>`
    }
    y += 4
  }
  y += 12
  return svg(W, y + 2 + SHADOW(), panel(6.5, 0.5, W - 13 - SHADOW(), y, 16) + out)
}
