import type { Snapshot } from '../types'
import { personShort } from './fun'
import type { Mood } from './fun'
import { stateOf, tokens } from './graph'
import { avatar, icon, toolIcon } from './icons'
import type { Face, Icon } from './icons'
import { modelLook } from './models'
import { SHADOW, badge, esc, fit, isComic, panel, progressBar, shout, svg } from './theme'
import type { Picture } from './theme'

// The other sessions as one panel: a numbered row each, or the heading alone
// when folded. A picture cannot be pressed, so the numbers are what the buttons
// above the panel open.

const FACE: Record<Mood, Face> = { working: 'busy', waiting: 'think', idle: 'stall' }
const ICON: Record<Mood, Icon> = { working: 'spinner', waiting: 'warning', idle: 'stopped' }
const TAG: Record<Mood, [string, string]> = {
  working: ['Working', 'var(--info)'],
  waiting: ['Needs you', 'var(--err)'],
  idle: ['Napping', 'var(--badge-grey)'],
}

export const othersPicture = (list: Snapshot[], opened: string[], isUnfolded: boolean, now: number, W: number): Picture => {
  const comic = isComic()
  const x0 = 22
  const x1 = W - 22 - SHADOW()
  const needy = list.filter(o => stateOf(o, now) === 'waiting').length
  const working = list.filter(o => stateOf(o, now) === 'working').length
  let y = 28
  let out =
    (comic ? toolIcon('workflow', x0 + 8, y - 5, 15) : '') +
    `<text x="${comic ? x0 + 22 : x0}" y="${y}" class="h4">${esc(shout('Other sessions'))}<tspan class="cnt"> (${list.length})</tspan></text>`
  y += 18
  const quip =
    needy ? `${needy} ${needy > 1 ? 'need' : 'needs'} a word with you, ${personShort()}.`
    : working ? `${working} hard at work next door.`
    : 'All quiet next door.'
  out += `<text x="${x0}" y="${y}" class="sm" style="fill:${needy ? 'var(--err)' : 'var(--sec)'};font-weight:${needy ? 700 : 400}">${esc(fit(quip, x1 - x0, 6.2))}</text>`
  y += 10

  if (isUnfolded) {
    list.forEach((o, i) => {
      const mood = stateOf(o, now)
      const done = o.plan.filter(st => st.status === 'completed').length
      const live = o.agents.filter(a => a.status === 'running').length
      out += `<path class="line" d="M${x0} ${y} H${x1}"/>`
      // Its number (lit while it is open), its face, its name, its state.
      const n = badge(String(i + 1), opened.includes(o.sessionId) ? 'var(--info)' : 'var(--badge-grey)', x0, y + 13)
      out += n.out
      const fx = x0 + n.w + 20
      out += comic ? avatar(modelLook(o.model)?.color ?? 'var(--m-other)', fx, y + 23, FACE[mood], 26, 'mastermind') : icon(ICON[mood], fx - 4, y + 22, 15)
      const tx = fx + (comic ? 20 : 12)
      const [word, fill] = TAG[mood]
      const tag = badge(word, fill, x1, y + 8, 'end')
      out += tag.out
      out += `<text x="${tx}" y="${y + 21}" class="h4">${esc(fit(shout(o.title || 'Untitled session'), x1 - tag.w - 10 - tx, comic ? 8 : 7.3))}</text>`
      const facts = [
        o.plan.length ? `${done} of ${o.plan.length} steps` : 'No plan',
        live ? `${live} agent${live > 1 ? 's' : ''}` : '',
        o.context ? `${tokens(o.context)} context` : '',
      ].filter(Boolean).join(' · ')
      const barW = o.plan.length && x1 - tx > 250 ? 64 : 0
      out += `<text x="${tx}" y="${y + 38}" class="sec sm">${esc(fit(facts, x1 - tx - (barW ? barW + 12 : 0), 6.1))}</text>`
      if (barW) out += progressBar(x1 - barW, y + 33, barW, done / o.plan.length, 'var(--ok)', mood === 'working')
      y += 50
    })
  }
  y += 6
  return svg(W, y + 2 + SHADOW(), panel(6.5, 0.5, W - 13 - SHADOW(), y, 16) + out)
}
