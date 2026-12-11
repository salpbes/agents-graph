import type { Blooper, SetFile, Snapshot } from '../types'
import { span } from './eta'
import { avatar, roleOf, toolIcon } from './icons'
import type { Face } from './icons'
import { modelLook } from './models'
import { SHADOW, badge, cut, esc, fit, isComic, panel, shout, svg, wrap } from './theme'
import type { Picture } from './theme'

// On set: the files the crew changed in this chat. Bloopers: what went wrong.
// Side by side in one row while both have something to show; alone, either
// takes the full width and a line per item.

const SHOWN = 5
const GAP = 8

/** Full paths are long and name the user's folders: their last part says enough. */
const shortPaths = (text: string) => text.replace(/(?:[a-z]:)?(?:[\\/][^\s'"`\\/:]+)+[\\/]([^\s'"`\\/:]+)/gi, '…/$1')

/** Why a call failed or was refused, in a line. */
export const whyOf = (text: string, refused: boolean) => {
  const plain = shortPaths(text.replace(/<\/?[\w-]+>/g, ' '))
  if (refused && /user (doesn't|does not) want|rejected|denied by (the )?user|declined/i.test(plain)) return 'You said no'
  const lines = plain.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(l => /[\p{L}\p{N}]/u.test(l))
  const first = lines[0] ?? ''
  // A shell's "Exit code 1" says little alone: add the first line of what it printed.
  const line = /^exit code \d+$/i.test(first) && lines[1] ? `${first}: ${lines[1]}` : first
  return cut(line.replace(/^error:\s*/i, ''), 120) || (refused ? 'Not allowed' : 'It failed')
}

const KIND: Record<Blooper['kind'], [string, string]> = {
  flop: ['Flop', 'var(--err)'],
  miss: ['Wrong line', 'var(--warn)'],
  cut: ['Cut!', 'var(--badge-grey)'],
  crash: ['Crash', 'var(--err)'],
}

const nameOf = (s: Snapshot, by: string) => (by === 'main' ? 'Mastermind' : s.agents.find(a => a.id === by)?.description || 'An agent')
const face = (s: Snapshot, by: string, cx: number, cy: number, size: number, mood: Face = 'busy') => {
  if (by === 'main') return avatar(modelLook(s.model)?.color ?? 'var(--m-other)', cx, cy, mood, size, 'mastermind')
  const a = s.agents.find(x => x.id === by)
  return avatar(modelLook(a?.model)?.color ?? 'var(--m-other)', cx, cy, mood, size, roleOf(a?.description, a?.type))
}
const split = (p: string): [string, string] => {
  const i = p.lastIndexOf('/')
  return i < 0 ? ['', p] : [p.slice(0, i + 1), p.slice(i + 1)]
}
/** A folder outside the project is long: its last part says enough. */
const shortDir = (dir: string) => {
  if (!/^([a-z]:)?\//i.test(dir)) return dir
  const parts = dir.split('/').filter(Boolean)
  return parts.length > 1 ? `…/${parts[parts.length - 1]}/` : dir
}
const ago = (now: number, at: number) => (now - at < 5000 ? 'now' : span(now - at))
const heading = (x0: number, y: number, icon: string, title: string, count: string) =>
  (isComic() ? icon : '') + `<text x="${isComic() ? x0 + 22 : x0}" y="${y}" class="h4">${esc(shout(title))}<tspan class="cnt"> ${esc(count)}</tspan></text>`
const newest = <T extends { at: number }>(list: T[]) => [...list].sort((a, b) => b.at - a.at).slice(0, SHOWN)

const CLAPPER = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><path d="M1 3h14l-1.5 11h-11z" fill="var(--yellow)" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round"/>` +
  `<path d="M1 3l2-2.4h10L15 3M4.5 6.5l1.5 5M11.5 6.5l-1.5 5" fill="none" stroke="var(--ink)" stroke-width="1.4" stroke-linecap="round"/></g>`

type Part = { out: string; h: number }

const onSetPanel = (s: Snapshot, now: number, px: number, pw: number, isHalf: boolean): Part => {
  const all = s.files ?? []
  const comic = isComic()
  const x0 = px + 15.5
  const x1 = px + pw - 15.5
  let y = 28
  const added = all.filter(f => f.isNew).length
  let out = heading(x0, y, toolIcon('edit', x0 + 8, y - 5, 15), 'On set', isHalf ? `(${all.length})` : `(${all.length} file${all.length === 1 ? '' : 's'}${added ? `, ${added} new` : ''})`)
  y += isHalf ? 4 : 17
  if (!isHalf) {
    out += `<text x="${x0}" y="${y}" class="sec sm">${esc(fit(comic ? 'Everything the crew built, painted or knocked down.' : 'Files changed in this chat.', x1 - x0, 6.2))}</text>`
    y += 4
  }
  newest(all).forEach((f: SetFile, i) => {
    if (i) out += `<path class="line" d="M${x0} ${y + 7} H${x1}"/>`
    y += isHalf ? (comic ? 27 : 25) : 27
    const [dir, name] = split(f.path)
    let x = x0
    if (f.isNew) {
      const b = badge('New', 'var(--ok)', x, y - 13)
      out += b.out
      x += b.w + 7
    }
    const who = f.by.slice(-3)
    const facesRight = x1 - (isHalf ? 6 : 88)
    out += who.map((by, j) => face(s, by, facesRight - (who.length - 1 - j) * 13, y - 4, 17)).join('')
    const room = facesRight - (who.length - 1) * 13 - 14 - x
    if (isHalf) {
      out += `<text x="${x}" y="${y}" class="b">${esc(fit(name, room))}</text>`
      y += comic ? 19 : 17
      out += `<text x="${x0}" y="${y}" class="sec sm">${esc(fit(`×${f.edits} · ${ago(now, f.at)}${dir ? ` · ${shortDir(dir)}` : ''}`, x1 - x0, 6.2))}</text>`
    } else {
      const shownName = fit(name, room)
      const dirRoom = room - shownName.length * 7.4 - 10
      out += `<text x="${x}" y="${y}"><tspan class="b">${esc(shownName)}</tspan>${dir && dirRoom > 30 ? `<tspan class="sec sm">  ${esc(fit(shortDir(dir), dirRoom, 6.2))}</tspan>` : ''}</text>`
      out += `<text x="${x1 - 50}" y="${y}" class="b end num">×${f.edits}</text><text x="${x1}" y="${y}" class="sec sm end num">${esc(ago(now, f.at))}</text>`
    }
  })
  return { out, h: y + 16 }
}

const bloopersPanel = (s: Snapshot, now: number, px: number, pw: number, isHalf: boolean): Part => {
  const all = s.bloopers ?? []
  const comic = isComic()
  const x0 = px + 15.5
  const x1 = px + pw - 15.5
  let y = 28
  let out = heading(x0, y, CLAPPER(x0, y - 13), 'Bloopers', `(${all.length})`)
  y += isHalf ? 4 : 17
  if (!isHalf) {
    out += `<text x="${x0}" y="${y}" class="sec sm">${esc(fit(comic ? 'Takes that went wrong. Nobody got hurt.' : 'What failed in this chat.', x1 - x0, 6.2))}</text>`
    y += 4
  }
  newest(all).forEach((b: Blooper, i) => {
    if (i) out += `<path class="line" d="M${x0} ${y + 7} H${x1}"/>`
    y += isHalf ? 26 : 29
    const [label, fill] = KIND[b.kind]
    const tag = badge(label, fill, x0, y - 13)
    out += tag.out
    const what = `${b.tool}${b.target ? `: ${b.target}` : ''}`
    if (isHalf) {
      out += face(s, b.by, x1 - 8, y - 4, 18, 'fail')
      y += comic ? 19 : 17
      out += `<text x="${x0}" y="${y}" class="sm b">${esc(fit(what, x1 - x0))}</text>`
      for (const l of wrap(shortPaths(b.why), x1 - x0, 2, 6.2)) {
        y += 15
        out += `<text x="${x0}" y="${y}" class="sm">${esc(l)}</text>`
      }
    } else {
      const when = `${ago(now, b.at)}${now - b.at < 5000 ? '' : ' ago'}`
      out += face(s, b.by, x0 + tag.w + 16, y - 4, 20, 'fail')
      const tx = x0 + tag.w + 32
      const room = x1 - tx - when.length * 6.8 - 10
      const name = fit(nameOf(s, b.by), Math.min(150, room * 0.55))
      out += `<text x="${tx}" y="${y}" class="sm b">${esc(name)}<tspan class="sec" style="font-weight:400"> · ${esc(fit(what, room - name.length * 7))}</tspan></text>`
      out += `<text x="${x1}" y="${y}" class="sec sm end num">${esc(when)}</text>`
      y += 18
      out += `<text x="${x0}" y="${y}">${esc(fit(shortPaths(b.why), x1 - x0, 6.6))}</text>`
    }
  })
  return { out, h: y + 16 }
}

/** On set and Bloopers: one row while both have something, else whichever has. */
export const setRowPicture = (s: Snapshot, now: number, W: number): Picture | null => {
  const hasSet = !!s.files?.length
  const hasFlops = !!s.bloopers?.length
  if (!hasSet && !hasFlops) return null
  const full = W - 13 - SHADOW()
  let body: string
  let h: number
  if (hasSet && hasFlops) {
    const pw = (full - GAP) / 2
    const a = onSetPanel(s, now, 6.5, pw, true)
    const b = bloopersPanel(s, now, 6.5 + pw + GAP, pw, true)
    h = hold(s, now, W, 'row', Math.max(a.h, b.h))
    body = panel(6.5, 0.5, pw, h, 16) + a.out + panel(6.5 + pw + GAP, 0.5, pw, h, 16) + b.out
  } else {
    const p = hasSet ? onSetPanel(s, now, 6.5, full, false) : bloopersPanel(s, now, 6.5, full, false)
    h = hold(s, now, W, hasSet ? 'set' : 'flops', p.h)
    body = panel(6.5, 0.5, full, h, 16) + p.out
  }
  return svg(W, h + 2 + SHADOW(), body)
}

// While files and bloopers keep coming the row only grows, so the panels under
// it hold still; once it has been quiet a while it fits itself again.
const QUIET_MS = 30_000
const held = new Map<string, number>()
const hold = (s: Snapshot, now: number, W: number, mode: string, h: number) => {
  const last = Math.max(0, ...(s.files ?? []).map(f => f.at), ...(s.bloopers ?? []).map(b => b.at))
  const key = `${s.sessionId}:${W}:${isComic()}:${mode}`
  const kept = held.get(key)
  const out = kept && now - last < QUIET_MS ? Math.max(h, kept) : h
  held.set(key, out)
  return out
}

/** One line for a surface without pictures, and for screen readers. */
export const setLine = (s: Snapshot) => {
  const f = s.files ?? []
  const b = s.bloopers ?? []
  const parts = [
    f.length ? `On set: ${f.length} file${f.length === 1 ? '' : 's'} changed, latest ${newest(f)[0]!.path}` : '',
    b.length ? `Bloopers: ${b.length}, latest ${newest(b)[0]!.tool}: ${newest(b)[0]!.why}` : '',
  ].filter(Boolean)
  return parts.join('. ')
}
