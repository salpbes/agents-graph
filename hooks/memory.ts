import type { Memo, Snapshot } from '../types'
import { span } from './eta'
import { toolIcon } from './icons'
import { SHADOW, badge, cut, esc, fit, isComic, panel, shout, svg, wrap } from './theme'
import type { Picture } from './theme'

// What Claude saved to its memory during this chat: the notes it keeps for
// later conversations. Each note is a file in the project's memory folder,
// with its name, kind and a one-line description at the top.

const SHOWN = 5

/** The note's id (its file name) when the path is a note in a memory folder; the index is not a note. */
export const memoryNote = (path: unknown): string | null => {
  if (typeof path !== 'string') return null
  const m = /[\\/]\.claude[^\\/]*[\\/]projects[\\/][^\\/]+[\\/]memory[\\/]([^\\/]+)\.md$/i.exec(path)
  if (!m || /^MEMORY$/i.test(m[1]!)) return null
  return m[1]!
}

const KINDS = ['user', 'feedback', 'project', 'reference'] as const

/** The name, kind and description from a note's front matter. */
export const readNote = (text: string): Pick<Memo, 'name' | 'description' | 'kind'> => {
  const head = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
  const field = (key: string) => new RegExp(`^\\s*${key}:\\s*(.+)$`, 'm').exec(head)?.[1]?.trim().replace(/^["']|["']$/g, '') ?? ''
  const type = field('type').toLowerCase()
  const kind = KINDS.find(k => k === type)
  return { name: field('name'), description: field('description'), ...(kind ? { kind } : {}) }
}

const TAG: Record<NonNullable<Memo['kind']>, [string, string]> = {
  user: ['About you', 'var(--info)'],
  feedback: ['How to work', 'var(--m-opus)'],
  project: ['Project', 'var(--ok)'],
  reference: ['Where to look', 'var(--m-fable)'],
}

/** A note's words for people: its description, or its name made readable. */
export const memoText = (m: Memo) => m.description || m.name.replace(/[-_]+/g, ' ') || m.id.replace(/[-_]+/g, ' ')

/** The notes saved in this chat, newest first. */
export const memosPicture = (s: Snapshot, now: number, W: number): Picture | null => {
  const all = s.memos ?? []
  if (!all.length) return null
  const list = [...all].sort((a, b) => b.at - a.at).slice(0, SHOWN)
  const comic = isComic()
  const x0 = 22
  const x1 = W - 22 - SHADOW()
  let y = 28
  const more = all.length > list.length ? `, newest ${list.length}` : ''
  const title = "Next blockbuster film's scenario"
  const tx = comic ? x0 + 22 : x0
  const count = ` (${all.length} this chat${more})`
  // A narrow pane takes the title on two lines, the count on the second.
  const perChar = comic ? 7.9 : 6.4
  const isSplit = tx + title.length * perChar + count.length * 6.2 > x1
  const [first, second] = isSplit ? ['Next blockbuster', "film's scenario"] : [title, '']
  let out =
    (comic ? toolIcon('edit', x0 + 8, y - 5, 15) : '') +
    (isSplit
      ? `<text x="${tx}" y="${y}" class="h4">${esc(shout(first))}</text><text x="${tx}" y="${y + 20}" class="h4">${esc(shout(second))}<tspan class="cnt">${esc(count)}</tspan></text>`
      : `<text x="${tx}" y="${y}" class="h4">${esc(shout(first))}<tspan class="cnt">${esc(count)}</tspan></text>`)
  if (isSplit) y += 20
  y += 17
  out += `<text x="${x0}" y="${y}" class="sec sm">${esc(fit(comic ? 'Scripts Claude saved to its memory, for the sequels.' : 'What Claude saved to its memory in this chat.', x1 - x0, 6.2))}</text>`
  y += 4
  list.forEach((m, i) => {
    if (i) out += `<path class="line" d="M${x0} ${y + 7} H${x1}"/>`
    y += comic ? 29 : 25
    const [tag, fill] = TAG[m.kind ?? 'project']
    const b = m.kind ? badge(tag, fill, x0, y - 13) : { out: '', w: -8 }
    const when = `${m.action === 'updated' ? 'updated' : 'saved'} ${now - m.at < 5000 ? 'now' : `${span(now - m.at)} ago`}`
    out += b.out
    const nameX = x0 + b.w + 8
    out += `<text x="${nameX}" y="${y}" class="sm b">${esc(fit(m.name || m.id, x1 - nameX - when.length * 6.8 - 10))}</text>`
    out += `<text x="${x1}" y="${y}" class="sec sm end num">${esc(when)}</text>`
    wrap(memoText(m), x1 - x0, 2, 6.5).forEach((l, j) => {
      y += j ? 17 : comic ? 21 : 19
      out += `<text x="${x0}" y="${y}">${esc(l)}</text>`
    })
  })
  y += 16
  return svg(W, y + 2 + SHADOW(), panel(6.5, 0.5, W - 13 - SHADOW(), y, 16) + out)
}

/** One line for a surface without pictures. */
export const memoLine = (m: Memo) => `${m.action === 'updated' ? 'Updated' : 'Saved'}: ${cut(memoText(m), 110)}`
