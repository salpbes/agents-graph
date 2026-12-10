import type { Agent, Snapshot, Talk } from '../types'
import { span } from './eta'
import { person, personShort } from './fun'
import { avatar, bubble, inspector, roleOf, toolIcon } from './icons'
import { modelLook } from './models'
import { SHADOW, badge, cut, esc, fit, isComic, panel, shout, svg, wrap } from './theme'
import type { Picture } from './theme'

// Team chatter: who gave whom a job, who said what, what was decided, who
// signed off. The words after each opener are real (a job's title, the first
// sentence of a message or report); only the opener is the comic's.

const SHOWN = 6

const OPENERS: Record<Talk['kind'], readonly string[]> = {
  order: ['Listen up, team:', 'I have a case for you:', 'New quest:'],
  job: ['Got a job for you:', 'You, yes you:', 'Drop everything:', 'Your mission:'],
  chat: ['Psst:', 'Quick word:', 'Hey, listen:'],
  report: ['Reporting in:', "Here's the scoop:", 'Back from the field:'],
  decision: ['Decision made:', 'Right, next up:', 'I have decided:'],
  ask: ['Your call, {you}:', 'We need a ruling:', 'Help us out here:'],
  answer: ['I have spoken:', 'My verdict:', 'Go with this:'],
  wrap: ["That's a wrap:", 'Over to you:', 'And scene:'],
  fail: ['Mayday!', 'Well, that went badly:', 'Ouch:'],
  stop: ['Cut!', 'Pulled off stage:'],
}
const TAG: Record<Talk['kind'], [string, string]> = {
  order: ['New quest', 'var(--m-fable)'],
  job: ['Job', 'var(--info)'],
  chat: ['Psst', 'var(--m-sonnet)'],
  report: ['Report, over', 'var(--ok)'],
  decision: ['Decision', 'var(--m-opus)'],
  ask: ['Your call', 'var(--err)'],
  answer: ['Verdict', 'var(--m-fable)'],
  wrap: ['The end', 'var(--ok)'],
  fail: ['Kaboom', 'var(--err)'],
  stop: ['Cut', 'var(--badge-grey)'],
}

const pickBy = (list: readonly string[], id: string) => {
  let h = 7
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return list[h % list.length]!
}

/** The gist of a longer text: markup dropped, its first sentence or so. */
export const gist = (text: string, max = 170) => {
  const lines = text
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/<([\w-]+)\b[^>]*>[\s\S]*?<\/\1>/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .split('\n')
    .map(l => l.replace(/^\s*(?:#+|[-*>]|\d+\.)\s+/, '').replace(/\*\*|__|`/g, '').trim())
    .filter(l => /[\p{L}\p{N}]/u.test(l) && !/^\|/.test(l))
  let out = lines[0] ?? ''
  // A bare heading says little: take the line under it too.
  if (out.length < 28 && lines[1]) out = `${out.replace(/[:.]$/, '')}: ${lines[1]}`
  const end = /^.{24,}?[.!?](?=\s|$)/.exec(out)
  return cut(end ? end[0] : out, max)
}

const nameOf = (id: string, name: string | undefined, agents: Agent[]) =>
  id === 'main' ? 'Mastermind' : id === 'you' ? person() : agents.find(a => a.id === id)?.description || name || 'An agent'

/** The latest of it, newest at the bottom, as a conversation reads. */
export const talksPicture = (s: Snapshot, now: number, W: number): Picture | null => {
  const all = s.talks ?? []
  if (!all.length) return null
  const list = all.slice(-SHOWN)
  const comic = isComic()
  const x0 = 22
  const x1 = W - 22 - SHADOW()
  let y = 28
  let out =
    (comic ? toolIcon('chat', x0 + 8, y - 5, 15) : '') +
    `<text x="${comic ? x0 + 22 : x0}" y="${y}" class="h4">${esc(shout('Team chatter'))}<tspan class="cnt"> (last ${list.length})</tspan></text>`
  y += 14
  for (const t of list) {
    const isBoss = t.from === 'main'
    const from = nameOf(t.from, t.fromName, s.agents)
    const to = nameOf(t.to, t.toName, s.agents)
    const opener = pickBy(OPENERS[t.kind], t.id).replace('{you}', () => personShort())
    const [tag, fill] = TAG[t.kind]
    const ago = now - t.at < 5000 ? 'now' : `${span(now - t.at)} ago`

    // Who to whom, what kind of talk, and when.
    y += 18
    const b = badge(tag, fill, x0, y - 13)
    const names = x1 - x0 - b.w - 8 - ago.length * 6.8 - 8
    const half = Math.max(8, Math.floor(names / 7.4) - 3)
    const short = cut(from, Math.max(8, half - Math.min(to.length, Math.floor(half / 2))))
    out += b.out
    out += `<text x="${x0 + b.w + 8}" y="${y}" class="sm b">${esc(short)}<tspan class="sec" style="font-weight:400"> → ${esc(cut(to, Math.max(6, half - short.length)))}</tspan></text>`
    out += `<text x="${x1}" y="${y}" class="sec sm end num">${esc(ago)}</text>`
    y += 10

    if (!comic) {
      for (const l of wrap(t.text, x1 - x0, 3, 6.5)) {
        y += 16
        out += `<text x="${x0}" y="${y}">${esc(l)}</text>`
      }
      y += 10
      out += `<path class="line" d="M${x0} ${y} H${x1}"/>`
      continue
    }

    // Mastermind talks from the right, everyone else from the left.
    const bx = isBoss ? x0 : x0 + 38
    const bw = x1 - x0 - 38
    const lines = wrap(`${opener} ${t.text}`, bw - 22, 4, 6.5)
    const h = Math.max(30, lines.length * 16 + 12)
    const fx = isBoss ? x1 - 14 : x0 + 14
    const who = s.agents.find(a => a.id === t.from)
    const look = modelLook(isBoss ? s.model : who?.model)
    out += t.from === 'you' ? inspector(fx, y + 16, 30) : avatar(look?.color ?? 'var(--m-other)', fx, y + 17, t.kind === 'fail' || t.kind === 'stop' ? 'fail' : t.kind === 'report' || t.kind === 'wrap' ? 'done' : 'busy', isBoss ? 32 : 30, isBoss ? 'mastermind' : roleOf(who?.description ?? t.fromName, who?.type))
    out += bubble(bx, y, bw, h, isBoss ? bx + bw + 9 : bx - 9, y + 14, isBoss ? 'right' : 'left')
    lines.forEach((l, i) => {
      const isOpener = i === 0 && l.startsWith(opener)
      out += `<text x="${bx + 11}" y="${y + 19 + i * 16}">${isOpener ? `<tspan class="b">${esc(opener)}</tspan>${esc(l.slice(opener.length))}` : esc(l)}</text>`
    })
    y += h + 6
  }
  y += 10
  // Each bubble is as tall as its text, so a new message that pushes an old one
  // out changes the panel's height and moves everything under it. While talk
  // keeps coming the panel only grows; it fits itself again once it is quiet.
  const last = list[list.length - 1]!.at
  const key = `${s.sessionId}:${W}:${comic}`
  const kept = held.get(key)
  if (kept && now - last < QUIET_MS) y = Math.max(y, kept)
  held.set(key, y)
  return svg(W, y + 2 + SHADOW(), panel(6.5, 0.5, W - 13 - SHADOW(), y, 16) + out)
}

/** How long talk must pause before the panel shrinks to fit again. */
const QUIET_MS = 30_000
const held = new Map<string, number>()

/** One line for a surface without pictures. */
export const talkLine = (t: Talk, agents: Agent[]) =>
  `${fit(nameOf(t.from, t.fromName, agents), 160)} → ${fit(nameOf(t.to, t.toName, agents), 160)}: ${cut(t.text, 90)}`
