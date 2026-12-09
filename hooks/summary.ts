import type { Snapshot } from '../types'
import { limitName, planEta, span } from './eta'
import { clock, stateOf } from './graph'
import { money } from './models'
import { cut } from './theme'

// The pane in a few lines of plain text: the command's reply, for wherever the
// pane itself is not drawn (a phone following the chat, say).

const WORD = { working: 'working', waiting: 'waiting for you', idle: 'idle' } as const
const SHOWN = 4

const progress = (s: Snapshot) =>
  s.plan.length ? `${s.plan.filter(st => st.status === 'completed').length} of ${s.plan.length} steps done` : ''
const some = (list: string[]) => list.slice(0, SHOWN).join(', ') + (list.length > SHOWN ? ` and ${list.length - SHOWN} more` : '')

export const summaryText = (s: Snapshot, others: Snapshot[], now: number): string => {
  const eta = planEta(s.plan, now)
  const step = s.plan.find(st => st.status === 'in_progress')
  const running = s.agents.filter(a => a.status === 'running')
  const tasks = (s.tasks ?? []).filter(k => k.status === 'running')
  const limits = [...(s.limits ?? [])].sort((a, b) => a.kind.localeCompare(b.kind))
  const lines = [
    `${cut(s.title || 'This session', 60)}: ${[WORD[stateOf(s, now)], progress(s), eta && !s.isPaused ? `~${span(eta.ms)} left` : ''].filter(Boolean).join(', ')}`,
    step ? `${s.isPaused ? 'Paused at' : 'Now'}: ${cut(step.content, 100)}` : '',
    running.length ? `Agents: ${some(running.map(a => `${cut(a.description || a.type, 40)} (${clock(now - a.startedAt)})`))}` : '',
    tasks.length ? `In the background: ${some(tasks.map(k => cut(k.description, 40)))}` : '',
    limits.length
      ? `Plan usage: ${limits.map(l => `${limitName(l.kind)} ${Math.round(l.percentUsed)}%`).join(', ')}`
      : s.isMetered && s.cost ? `Estimated cost: ${money(s.cost)}` : '',
    others.length
      ? `Other sessions: ${some(others.map(o => `${cut(o.title || 'Untitled', 40)} (${[WORD[stateOf(o, now)], progress(o)].filter(Boolean).join(', ')})`))}`
      : '',
  ]
  return lines.filter(Boolean).join('\n')
}
