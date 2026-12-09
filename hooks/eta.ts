import type { Agent, Limit, Step } from '../types'

// Estimates, from what this session (and the others) have already done. They
// are guesses and are always drawn as such ("~12 min left").

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

/** "2h 05m", "12 min", "45s". */
export const span = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  if (h >= 48) return `${Math.round(h / 24)} days`
  return `${h}h ${String(m % 60).padStart(2, '0')}m`
}

/** Time left on the plan: the average finished step, times the steps still to go. */
export const planEta = (plan: Step[], now: number) => {
  const timed = plan.filter(s => s.status === 'completed' && s.startedAt && s.endedAt && s.endedAt - s.startedAt > 5000)
  const open = plan.filter(s => s.status !== 'completed')
  if (!timed.length || !open.length) return null
  const avg = timed.reduce((n, s) => n + (s.endedAt! - s.startedAt!), 0) / timed.length
  const cur = plan.find(s => s.status === 'in_progress')
  const pending = plan.filter(s => s.status === 'pending').length
  // The step under way has at least a little left, even past the average.
  const curLeft = cur ? Math.max(avg * 0.15, avg - (now - (cur.startedAt ?? now))) : 0
  return { ms: pending * avg + curLeft, basis: timed.length }
}

/** A running agent against the median of finished agents of its type. */
export const agentEta = (a: Agent, peers: Agent[], now: number) => {
  if (a.status !== 'running') return null
  const done = peers
    .filter(p => p.id !== a.id && p.type === a.type && p.status === 'completed' && p.endedAt && p.endedAt - p.startedAt > 3000)
    .map(p => p.endedAt! - p.startedAt)
  if (!done.length) return null
  const typical = median(done)
  return { typical, left: typical - (now - a.startedAt), basis: done.length }
}

/** When a plan-usage window runs out at the recent pace, and whether that comes before it resets. */
export const limitEta = (l: Limit, now: number) => {
  if (!l.perHour || l.perHour <= 0.05 || l.percentUsed >= 100) return null
  const fullAt = now + ((100 - l.percentUsed) / l.perHour) * 3_600_000
  return { fullAt, beforeReset: l.resetsAt ? fullAt < l.resetsAt : true }
}

export const limitName = (kind: string) =>
  kind === 'five_hour' ? '5-hour limit' : kind === 'seven_day' ? 'Weekly limit' : kind === 'spend_limit' ? 'Spend limit' : kind.replace(/_/g, ' ')
