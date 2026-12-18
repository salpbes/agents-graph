import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Agent, AgentStatus, BgTask, Blooper, Limit, Memo, Milestone, ProjectLog, Self, SetFile, Skill, Snapshot, Step, Talk, WorkSpan } from '../types'
import { person, setPerson, targetOf } from './fun'
import { othersPicture } from './others'
import { stack } from './stack'
import { summaryText } from './summary'
import { gist, talkLine, talksPicture } from './talk'
import { memoLine, memoryNote, memosPicture, readNote } from './memory'
import { setLine, setRowPicture, whyOf } from './set'
import { addMilestone, asLog, emptyLog, isKind, mainProject, parseMilestoneArgs, projectName, releaseOf, scheduleLine, schedulePicture, slugOf, upsertSpan } from './milestones'
import { bodyPicture, clock, cut, describe, headerPicture, isLive, isStalled, stateOf, tasksPicture, tokens } from './graph'
import { backdrop, setLook, setTone } from './theme'
import { setBeatClock } from './vitals'
import type { Look, Tone } from './theme'

// A live graph of this session's plan, subagents and skills, with the other
// open sessions below it. Each session writes a small snapshot once a second
// when something changed; every pane reads the others'.

const PLUGIN = 'agents-graph'
const PANE = 'agents-graph'
const TITLE = 'Agents'

// Change a shape tag when that value's fields change: a reload then declines
// what the earlier version stored.
const self = atom({ plugin: 'agents-graph', key: 'self' } as const, { sessionId: '', title: '', topic: '' } as Self, { shape: 'self-1' })
const plan = atom({ plugin: 'agents-graph', key: 'plan' } as const, [] as Step[], { shape: 'plan-1' })
const agents = atom({ plugin: 'agents-graph', key: 'agents' } as const, [] as Agent[], { shape: 'agents-1' })
const skills = atom({ plugin: 'agents-graph', key: 'skills' } as const, [] as Skill[], { shape: 'skills-1' })
const others = atom({ plugin: 'agents-graph', key: 'others' } as const, [] as Snapshot[], { shape: 'others-1' })
const openOthers = atom({ plugin: 'agents-graph', key: 'open' } as const, [] as string[], { shape: 'open-1' })
const context = atom({ plugin: 'agents-graph', key: 'context' } as const, 0)
const contextPercent = atom({ plugin: 'agents-graph', key: 'contextPercent' } as const, 0)
const waitingAt = atom({ plugin: 'agents-graph', key: 'waitingAt' } as const, 0)
const activity = atom({ plugin: 'agents-graph', key: 'activity' } as const, '')
const turnAt = atom({ plugin: 'agents-graph', key: 'turnAt' } as const, 0)
const model = atom({ plugin: 'agents-graph', key: 'model' } as const, '')
const cost = atom({ plugin: 'agents-graph', key: 'cost' } as const, 0)
const isMetered = atom({ plugin: 'agents-graph', key: 'isMetered' } as const, false)
const limits = atom({ plugin: 'agents-graph', key: 'limits' } as const, [] as Limit[], { shape: 'limits-1' })
const tasks = atom({ plugin: 'agents-graph', key: 'tasks' } as const, [] as BgTask[], { shape: 'tasks-1' })
const talks = atom({ plugin: 'agents-graph', key: 'talks' } as const, [] as Talk[], { shape: 'talks-1' })
const memos = atom({ plugin: 'agents-graph', key: 'memos' } as const, [] as Memo[], { shape: 'memos-1' })
const files = atom({ plugin: 'agents-graph', key: 'files' } as const, [] as SetFile[], { shape: 'files-1' })
const bloopers = atom({ plugin: 'agents-graph', key: 'bloopers' } as const, [] as Blooper[], { shape: 'bloopers-1' })
const lookAtom = atom({ plugin: 'agents-graph', key: 'look' } as const, 'comic')
const showOthers = atom({ plugin: 'agents-graph', key: 'showOthers' } as const, true)
const inTurn = atom({ plugin: 'agents-graph', key: 'inTurn' } as const, false)
const parked = atom({ plugin: 'agents-graph', key: 'parked' } as const, [] as Step[], { shape: 'parked-1' })
const toneAtom = atom({ plugin: 'agents-graph', key: 'tone' } as const, 'auto')
const now = atom({ plugin: 'agents-graph', key: 'now' } as const, 0)
const schedule = atom({ plugin: 'agents-graph', key: 'schedule' } as const, null as ProjectLog | null, { shape: 'schedule-1' })

const PLAN_TOOL: string = 'mcp__ccd_turn__update_plan'
const WRAP_TOOL: string = 'mcp__ccd_turn__wrap_up'
const TODO_TOOL: string = 'TodoWrite'
const QUESTION_TOOLS = ['AskUserQuestion', 'ExitPlanMode']
const INTERNAL_TOOLS = ['SubagentHandback']
const STALE_MS = 90_000
const HEARTBEAT_MS = 30_000
const AGENTS_MAX = 80
const SKILLS_MAX = 40
const TASKS_MAX = 30
const TALKS_MAX = 40
const SHELL_TOOLS = ['Bash', 'PowerShell']
const MILESTONE_TOOL = 'mcp__agents-graph__milestone'
const SPAN_EVERY_MS = 30_000

let spinnerText = ''

// ---- small helpers ----------------------------------------------------------

const quiet = async (p: Promise<unknown>) => {
  try {
    await p
  } catch {
    // the pane is a view: a failed write never holds up the work it watches
  }
}

const home = async ($: EngineInterface) => {
  const profile = await $.env.get('USERPROFILE')
  const h = await $.env.get('HOME')
  // On Windows a Git Bash HOME (/c/Users/x) is no path the engine can write to.
  return ((profile && (!h || h.startsWith('/')) ? profile : h || profile) || '').replace(/\\/g, '/')
}

// Why sharing last failed, shown dim in the pane; '' when it works.
let problem = ''

const isStatus = (v: unknown): v is Step['status'] => v === 'pending' || v === 'in_progress' || v === 'completed'

// Strips what the app wraps around a prompt (reminders, notices) before it names a session.
const topicFrom = (s: string) =>
  cut(s.replace(/<([\w-]+)\b[^>]*>[\s\S]*?<\/\1>/g, ' ').replace(/<\/?[a-zA-Z][\w-]*[^>]*>/g, ' '), 60)

// Replays one plan call onto the steps.
const applyPlanCall = (steps: Step[], tool: string, args: Record<string, unknown>): Step[] => {
  if (tool === WRAP_TOOL) return steps.map(s => ({ ...s, status: 'completed' as const }))
  const list = tool === TODO_TOOL ? args.todos : args.items
  if (Array.isArray(list)) {
    return list.flatMap(item => {
      const it = item as { content?: unknown; status?: unknown }
      return typeof it.content === 'string' ? [{ content: it.content, status: isStatus(it.status) ? it.status : 'pending' }] : []
    })
  }
  let next = steps.map(s => ({ ...s }))
  if (args.advance === true) {
    const cur = next.findIndex(s => s.status === 'in_progress')
    if (cur >= 0) next[cur]!.status = 'completed'
    const nxt = next.findIndex((s, i) => i > cur && s.status === 'pending')
    if (nxt >= 0) next[nxt]!.status = 'in_progress'
  }
  if (Array.isArray(args.done)) for (const n of args.done) if (typeof n === 'number' && next[n - 1]) next[n - 1]!.status = 'completed'
  if (typeof args.start === 'number' && next[args.start - 1]) {
    next = next.map(s => (s.status === 'in_progress' ? { ...s, status: 'pending' as const } : s))
    next[args.start - 1]!.status = 'in_progress'
  }
  return next
}

// Carries each step's times across a plan call and stamps what changed now.
const stamp = (old: Step[], steps: Step[], t: number): Step[] =>
  steps.map((st, i) => {
    const was = old[i]?.content === st.content ? old[i] : old.find(o => o.content === st.content)
    const out: Step = { content: st.content, status: st.status }
    const startedAt = was?.startedAt ?? (st.status !== 'pending' ? t : undefined)
    if (startedAt && st.status !== 'pending') out.startedAt = startedAt
    if (st.status === 'completed') out.endedAt = was?.endedAt ?? t
    return out
  })

// One line of the team's talk. Said twice in a row, it is kept once.
let talkCount = 0
const say = async ($: EngineInterface, kind: Talk['kind'], from: string, to: string, text: string, names: { fromName?: string; toName?: string } = {}) => {
  const words = gist(text)
  if (!words) return
  const at = await $.clock.now()
  const id = `${at}-${++talkCount}`
  await quiet(
    update($, talks, list => {
      const last = list[list.length - 1]
      if (last && last.kind === kind && last.from === from && last.to === to && last.text === words) return list
      return [...list, { id, at, kind, from, to, text: words, ...names }].slice(-TALKS_MAX)
    }),
  )
}

// On set: the files the crew changed. A path inside the project's folder is
// kept relative to it.
let projectDir = ''
const EDIT_TOOLS = ['Write', 'Edit', 'MultiEdit', 'NotebookEdit']
const relative = (path: string) => {
  const p = path.replace(/\\/g, '/')
  const home = projectDir.replace(/\\/g, '/').replace(/\/$/, '')
  return home && p.toLowerCase().startsWith(home.toLowerCase() + '/') ? p.slice(home.length + 1) : p
}
const onSet = async ($: EngineInterface, path: string, isNew: boolean, by: string, at: number) => {
  const rel = relative(path)
  await update($, files, list => {
    const before = list.find(f => f.path === rel)
    const file: SetFile = {
      path: rel,
      edits: (before?.edits ?? 0) + 1,
      ...(before?.isNew || (!before && isNew) ? { isNew: true } : {}),
      by: [...(before?.by ?? []).filter(b => b !== by), by].slice(-4),
      at,
    }
    return [...list.filter(f => f.path !== rel), file].slice(-40)
  })
}

// Bloopers: what went wrong, in a line each.
let blooperCount = 0
const blooper = async ($: EngineInterface, b: Omit<Blooper, 'id'>) => {
  await update($, bloopers, list => [...list, { id: `${b.at}-${++blooperCount}`, ...b }].slice(-20))
}
// A refusal from these is part of how they work, not a blooper.
const QUIET_DENY = ['AskUserQuestion', 'ExitPlanMode', 'EnterPlanMode']

// A note Claude wrote to its memory: what the file says at the top, read after
// the write; where it cannot be read, what the call itself wrote.
const WRITE_TOOLS = ['Write', 'Edit', 'MultiEdit']
const saveNote = async ($: EngineInterface, id: string, path: string, args: Record<string, unknown>, existed: boolean, at: number, by?: string) => {
  const text = await $.fs.read(path).catch(() => (typeof args.content === 'string' ? args.content : ''))
  const said = readNote(text)
  await update($, memos, list => {
    const before = list.find(m => m.id === id)
    const memo: Memo = {
      id,
      name: said.name || before?.name || id,
      description: said.description || before?.description || '',
      ...(said.kind ?? before?.kind ? { kind: said.kind ?? before?.kind } : {}),
      action: before?.action === 'saved' || !existed ? 'saved' : 'updated',
      at,
      ...(by ? { by } : {}),
    }
    return [...list.filter(m => m.id !== id), memo].slice(-30)
  })
}

// A plan call counts once, whichever event brings it first: the model's response
// as it is written, or the call as it runs. The second can come minutes later,
// when the call waits its turn behind a long command in the same response.
const PLAN_TOOLS = [PLAN_TOOL, WRAP_TOOL, TODO_TOOL]
const seenPlanCalls = new Set<string>()
const planCall = async ($: EngineInterface, id: string | undefined, tool: string, args: Record<string, unknown>) => {
  if (id) {
    if (seenPlanCalls.has(id)) return
    seenPlanCalls.add(id)
  }
  const t = await $.clock.now()
  const cur = await read($, plan)
  // A call that only moves steps along goes on with the plan a new request put aside.
  const base = cur.length ? cur : tool === PLAN_TOOL && !Array.isArray(args.items) ? await read($, parked) : cur
  const after = stamp(base, applyPlanCall(base, tool, args), t)
  await update($, plan, () => after)
  // A new plan, or the next step of it, is Mastermind deciding.
  const was = base.find(st => st.status === 'in_progress')?.content
  const is = after.find(st => st.status === 'in_progress')?.content
  if (is && is !== was) await say($, 'decision', 'main', 'you', Array.isArray(args.items) && after.length > 1 ? `${after.length} steps, starting with "${is}"` : is)
  if (tool === WRAP_TOOL && typeof args.ask === 'string') await say($, 'ask', 'main', 'you', args.ask)
  if ((await read($, parked)).length) await update($, parked, () => [])
}

// The person's own message, not a notice the app or another session delivers.
const MACHINE_TEXT = /^\s*(?:<system-reminder>\s*)?(?:\[SYSTEM NOTIFICATION|<task-notification|<ci-monitor-event|<side-sessions-event)/
const isPerson = (e: { origin: { kind: string }; isMeta?: true; text: string }) =>
  ['composer', 'bridge', 'sdk', 'unclassified'].includes(e.origin?.kind) && !e.isMeta && !MACHINE_TEXT.test(e.text)

const stepNow = async ($: EngineInterface) => (await read($, plan)).find(st => st.status === 'in_progress')?.content

const patch = ($: EngineInterface, id: string, fn: (a: Agent) => Agent) =>
  quiet(update($, agents, list => list.map(a => (a.id === id ? fn(a) : a))))

const markWaiting = async ($: EngineInterface) => {
  const t = await $.clock.now()
  await quiet(update($, waitingAt, cur => cur || t))
}

// ---- the engine's own view, once a second -----------------------------------

const syncAgents = async ($: EngineInterface, t: number) => {
  const listed = await $.agent.list()
  const before = await read($, agents)
  const byId = new Map(before.map(a => [a.id, a]))
  let changed = false
  for (const info of listed) {
    if (info.teammateId) continue
    const known = byId.get(info.id)
    const tok = typeof info.tokenCount === 'number' && info.tokenCount > 0 ? info.tokenCount : undefined
    const aModel = info.model ?? info.lastRequest?.model
    const aEffort = info.effort ?? info.lastRequest?.effort
    const aCost = info.cost?.usd
    // The engine's progress summary, unless it is only the description again.
    const label = typeof info.label === 'string' ? info.label.replace(/\s+/g, ' ').trim() : ''
    const aSummary = label && label !== info.description ? label.slice(0, 300) : undefined
    const aMax = typeof info.contextWindowSize === 'number' && info.contextWindowSize > 0 ? info.contextWindowSize : undefined
    if (!known) {
      byId.set(info.id, {
        id: info.id,
        description: info.description,
        type: info.type,
        status: info.status as AgentStatus,
        startedAt: info.startTime || t,
        ...(info.parentId ? { parentId: info.parentId } : {}),
        ...(tok ? { tokens: tok } : {}),
        ...(aModel ? { model: aModel } : {}),
        ...(aEffort !== undefined ? { effort: String(aEffort) } : {}),
        ...(aCost ? { cost: aCost } : {}),
        ...(aSummary ? { summary: aSummary } : {}),
        ...(aMax ? { contextMax: aMax } : {}),
      })
      changed = true
      continue
    }
    let next = known
    if (known.status !== info.status) {
      next = { ...next, status: info.status as AgentStatus, endedAt: isLive({ status: info.status } as Agent) ? undefined : (known.endedAt ?? t) }
    }
    if (tok && tok !== known.tokens) next = { ...next, tokens: tok, activeAt: t }
    if (aModel && aModel !== known.model) next = { ...next, model: aModel }
    if (aEffort !== undefined && String(aEffort) !== known.effort) next = { ...next, effort: String(aEffort) }
    if (aCost && aCost !== known.cost) next = { ...next, cost: aCost }
    if (aSummary && aSummary !== known.summary) next = { ...next, summary: aSummary }
    if (aMax && aMax !== known.contextMax) next = { ...next, contextMax: aMax }
    if (next !== known) {
      byId.set(info.id, next)
      changed = true
    }
  }
  // Still live here but gone from the engine's list: its end was missed (a restart, say).
  const ids = new Set(listed.map(i => i.id))
  for (const a of byId.values()) {
    if (isLive(a) && !ids.has(a.id) && t - Math.max(a.startedAt, a.activeAt ?? 0) > 30_000) {
      byId.set(a.id, { ...a, status: 'killed', endedAt: a.activeAt ?? t, busy: 0 })
      changed = true
    }
  }
  if (changed) await update($, agents, () => [...byId.values()].slice(-AGENTS_MAX))
}

// The sign-ins that bill by the request. Any other, or one not known, shows no dollars.
const METERED = /^(?:console|api-key|bedrock|vertex|foundry|mantle|anthropic-?aws)/i
let lastContextRead = 0
const readContext = async ($: EngineInterface, t: number) => {
  if (t - lastContextRead < 5000) return
  lastContextRead = t
  const usage = await $.session.usage()
  const c = usage.context
  const usd = usage.cost?.usd ?? 0
  if (usd !== (await read($, cost))) await update($, cost, () => usd)
  await readLimits($, usage.rateLimits ?? [], t)
  const signIn = await $.session.identity().then(i => i?.kind ?? '', () => '')
  if (METERED.test(signIn) !== (await read($, isMetered))) await update($, isMetered, () => METERED.test(signIn))
  const m = await $.session.model().catch(() => '')
  if (m && m !== (await read($, model))) await update($, model, () => m)
  if ((c.tokens ?? 0) !== (await read($, context))) await update($, context, () => c.tokens ?? 0)
  if ((c.percent ?? 0) !== (await read($, contextPercent))) await update($, contextPercent, () => c.percent ?? 0)
}

// Plan usage. The pace is the rise over the last half hour of readings; a
// reading lower than the one before means the window reset, and starts over.
const paceSamples = new Map<string, { t: number; pct: number }[]>()
const readLimits = async ($: EngineInterface, raw: { kind: string; percentUsed: number; resetsAt?: string }[], t: number) => {
  const next: Limit[] = raw.map(r => {
    let list = paceSamples.get(r.kind) ?? []
    if (list.length && r.percentUsed < list[list.length - 1]!.pct) list = []
    if (!list.length || list[list.length - 1]!.pct !== r.percentUsed || t - list[list.length - 1]!.t > 60_000) list.push({ t, pct: r.percentUsed })
    list = list.filter(x => t - x.t <= 30 * 60_000)
    paceSamples.set(r.kind, list)
    const first = list[0]!
    const hours = (t - first.t) / 3_600_000
    const perHour = hours >= 0.05 && list.length >= 2 ? (r.percentUsed - first.pct) / hours : undefined
    const resetsAt = r.resetsAt ? Date.parse(r.resetsAt) : NaN
    return {
      kind: r.kind,
      percentUsed: r.percentUsed,
      ...(Number.isFinite(resetsAt) ? { resetsAt } : {}),
      ...(perHour !== undefined ? { perHour: Math.round(perHour * 10) / 10 } : {}),
    }
  })
  if (JSON.stringify(next) !== JSON.stringify(await read($, limits))) await update($, limits, () => next)
}

// Background work: added as a shell command goes to the background, reconciled
// with the engine's own list each time a turn ends, closed when it is stopped.
const addTask = ($: EngineInterface, task: BgTask) =>
  quiet(update($, tasks, list => [...list.filter(k => k.id !== task.id), task].slice(-TASKS_MAX)))
const endTask = ($: EngineInterface, id: string, status: BgTask['status'], t: number) =>
  quiet(update($, tasks, list => list.map(k => (k.id === id && k.status === 'running' ? { ...k, status, endedAt: t } : k))))

// The chat's name, kept by the app next to its transcript.
const titleFiles = new Map<string, string>()
const titles = new Map<string, { title: string; at: number }>()
const titleOf = async ($: EngineInterface, sessionId: string, t: number) => {
  const cached = titles.get(sessionId)
  if (cached && t - cached.at < 15_000) return cached.title
  let title = cached?.title ?? ''
  try {
    let file = titleFiles.get(sessionId) ?? ''
    if (!file) {
      const projects = `${await home($)}/.claude/projects`
      for (const dir of await $.fs.list(projects)) {
        const candidate = `${projects}/${dir.name}/${sessionId}/custom-title.json`
        if (dir.kind === 'dir' && (await $.fs.exists(candidate))) {
          file = candidate
          titleFiles.set(sessionId, file)
          break
        }
      }
    }
    if (file) {
      const row = JSON.parse(await $.fs.read(file)) as { customTitle?: unknown }
      if (typeof row.customTitle === 'string' && row.customTitle.trim()) title = row.customTitle.trim()
    }
  } catch {
    // keep what was known
  }
  titles.set(sessionId, { title, at: t })
  return title
}

// ---- sharing between sessions -----------------------------------------------

const sharedDir = async ($: EngineInterface) => `${await home($)}/.claude/mods-data/${PLUGIN}/sessions`

const snapshotOf = async ($: EngineInterface, t: number): Promise<Snapshot> => {
  const me = await read($, self)
  return {
    sessionId: me.sessionId,
    title: me.title || me.topic,
    plan: await read($, plan),
    agents: (await read($, agents)).slice(-40),
    skills: (await read($, skills)).slice(-30),
    context: await read($, context),
    contextPercent: await read($, contextPercent),
    waitingAt: await read($, waitingAt),
    activity: await read($, activity),
    turnAt: await read($, turnAt),
    ...((await read($, model)) ? { model: await read($, model) } : {}),
    ...((await read($, cost)) > 0 ? { cost: await read($, cost) } : {}),
    limits: await read($, limits),
    isMetered: await read($, isMetered),
    tasks: (await read($, tasks)).slice(-15),
    talks: (await read($, talks)).slice(-8),
    memos: (await read($, memos)).slice(-12),
    files: (await read($, files)).slice(-40),
    bloopers: (await read($, bloopers)).slice(-20),
    isPaused: !(await read($, inTurn)) && !(await read($, agents)).some(isLive),
    updatedAt: t,
  }
}

let lastJson = ''
let lastWrite = 0
const publish = async ($: EngineInterface, t: number, isEnded = false) => {
  const snap = await snapshotOf($, t)
  if (!snap.sessionId) {
    const id = (await $.process.hookEnv()).CLAUDE_CODE_SESSION_ID
    if (!id) throw new Error('no session id')
    await update($, self, me => ({ ...me, sessionId: id }))
    snap.sessionId = id
  }
  const json = JSON.stringify({ ...snap, updatedAt: 0 })
  if (!isEnded && json === lastJson && t - lastWrite < HEARTBEAT_MS) return
  await $.fs.write(`${await sharedDir($)}/${snap.sessionId}.json`, JSON.stringify(isEnded ? { ...snap, isEnded } : snap))
  lastJson = json
  lastWrite = t
}

// A restart empties the session's state, but its last snapshot is still on disk:
// the log goes on from there. What was running then is not running now.
const restore = async ($: EngineInterface, sessionId: string) => {
  // A reload of the mod keeps the state, which is newer than the file.
  if ((await read($, turnAt)) > 0 || (await read($, plan)).length || (await read($, agents)).length || (await read($, talks)).length || (await read($, memos)).length || (await read($, files)).length) return
  const file = `${await sharedDir($)}/${sessionId}.json`
  if (!(await $.fs.exists(file))) return
  const snap = JSON.parse(await $.fs.read(file)) as Partial<Snapshot> | null
  if (!snap || snap.sessionId !== sessionId) return
  const listOf = <T extends object>(v: readonly T[] | undefined, isGood: (x: T) => boolean): T[] =>
    Array.isArray(v) ? v.filter(x => !!x && typeof x === 'object' && isGood(x)) : []
  const endedAt = typeof snap.updatedAt === 'number' ? snap.updatedAt : await $.clock.now()
  const steps = listOf(snap.plan, st => typeof st.content === 'string' && isStatus(st.status))
  const crew = listOf(snap.agents, a => typeof a.id === 'string' && typeof a.description === 'string' && typeof a.startedAt === 'number')
  const used = listOf(snap.skills, k => typeof k.id === 'string' && typeof k.name === 'string')
  const said = listOf(snap.talks, k => typeof k.id === 'string' && typeof k.text === 'string' && typeof k.at === 'number')
  const notes = listOf(snap.memos, k => typeof k.id === 'string' && typeof k.at === 'number')
  const jobs = listOf(snap.tasks, k => typeof k.id === 'string' && typeof k.description === 'string' && typeof k.startedAt === 'number')
  if (steps.length) await update($, plan, () => steps)
  if (crew.length) await update($, agents, () => crew.map(a => (isLive(a) ? { ...a, status: 'killed' as const, endedAt, busy: 0 } : a)))
  if (used.length) await update($, skills, () => used.map(k => (k.status === 'active' ? { ...k, status: 'used' as const } : k)))
  if (said.length) await update($, talks, () => said)
  if (notes.length) await update($, memos, () => notes)
  const touched = listOf(snap.files, k => typeof k.path === 'string' && typeof k.edits === 'number' && Array.isArray(k.by))
  const flops = listOf(snap.bloopers, k => typeof k.id === 'string' && typeof k.why === 'string' && typeof k.at === 'number')
  if (touched.length) await update($, files, () => touched)
  if (flops.length) await update($, bloopers, () => flops)
  if (jobs.length) await update($, tasks, () => jobs.map(k => (k.status === 'running' ? { ...k, status: 'stopped' as const, endedAt } : k)))
  if (typeof snap.turnAt === 'number') await update($, turnAt, () => snap.turnAt!)
}

const RANK = { waiting: 0, working: 1, idle: 2 }
const gather = async ($: EngineInterface, t: number) => {
  const dir = await sharedDir($)
  if (!(await $.fs.exists(dir))) return
  const me = (await read($, self)).sessionId
  const found: Snapshot[] = []
  for (const entry of await $.fs.list(dir)) {
    if (!entry.name.endsWith('.json') || entry.name === `${me}.json` || t - entry.mtimeMs > STALE_MS) continue
    try {
      const snap = JSON.parse(await $.fs.read(`${dir}/${entry.name}`)) as Snapshot
      if (snap.isEnded || t - snap.updatedAt > STALE_MS || !Array.isArray(snap.plan)) continue
      found.push({ ...snap, agents: snap.agents ?? [], skills: snap.skills ?? [], title: (await titleOf($, snap.sessionId, t)) || snap.title })
    } catch {
      // a file mid-write: next round
    }
  }
  found.sort((a, b) => RANK[stateOf(a, t)] - RANK[stateOf(b, t)] || a.title.localeCompare(b.title))
  if (JSON.stringify(found) !== JSON.stringify(await read($, others))) await update($, others, () => found)
}

// A toast when another session starts waiting on the person.
const toasted = new Map<string, number>()
const tellOthers = async ($: EngineInterface, t: number) => {
  for (const o of await read($, others)) {
    if (stateOf(o, t) !== 'waiting' || toasted.get(o.sessionId) === o.waitingAt) continue
    toasted.set(o.sessionId, o.waitingAt)
    $.ui.toast(`${cut(o.title || 'A session', 50)} is waiting for you`, { timeoutMs: 8000 })
  }
}

// The look and colours are one choice for every session: kept in a small file
// beside the snapshots, which each pane re-reads every few seconds.
const asLook = (v: unknown): Look => (v === 'clean' ? 'clean' : 'comic')
const asTone = (v: unknown): Tone => (v === 'light' || v === 'dark' ? v : 'auto')
const prefsFile = async ($: EngineInterface) => `${await home($)}/.claude/mods-data/${PLUGIN}/prefs.json`
let lastPrefsRead = 0
const readPrefs = async ($: EngineInterface, t: number) => {
  if (t - lastPrefsRead < 3000) return
  lastPrefsRead = t
  const file = await prefsFile($)
  if (!(await $.fs.exists(file))) return
  const p = JSON.parse(await $.fs.read(file)) as { look?: unknown; tone?: unknown; others?: unknown }
  // A pick made while this was reading is newer than what it read.
  if (lastPrefsRead !== t) return
  if (asLook(p.look) !== (await read($, lookAtom))) await update($, lookAtom, () => asLook(p.look))
  if (asTone(p.tone) !== (await read($, toneAtom))) await update($, toneAtom, () => asTone(p.tone))
  if ((p.others !== false) !== (await read($, showOthers))) await update($, showOthers, () => p.others !== false)
}
const savePrefs = async ($: EngineInterface, next: { look?: Look; tone?: Tone; others?: boolean }) => {
  lastPrefsRead = await $.clock.now()
  if (next.look) await update($, lookAtom, () => next.look!)
  if (next.tone) await update($, toneAtom, () => next.tone!)
  if (next.others !== undefined) await update($, showOthers, () => next.others!)
  const all = {
    look: asLook(next.look ?? (await read($, lookAtom))),
    tone: asTone(next.tone ?? (await read($, toneAtom))),
    others: next.others ?? (await read($, showOthers)),
  }
  await $.fs.write(await prefsFile($), JSON.stringify(all))
}

const tick = async ($: EngineInterface) => {
  const t = await $.clock.now()
  await quiet(readPrefs($, t))
  if (spinnerText !== (await read($, activity))) await quiet(update($, activity, () => spinnerText))
  await quiet(syncAgents($, t))
  await quiet(readContext($, t))
  const me = await read($, self)
  if (me.sessionId) {
    const title = await titleOf($, me.sessionId, t)
    if (title && title !== me.title) await quiet(update($, self, m => ({ ...m, title })))
  }
  try {
    await publish($, t)
    problem = ''
  } catch (err) {
    problem = `Not shared with other sessions: ${err instanceof Error ? err.message : String(err)}`
  }
  await quiet(gather($, t))
  await quiet(tellOthers($, t))
  // Redraw every second while anything runs (its clocks move); every 15 s otherwise.
  const live =
    (await read($, agents)).some(isLive) ||
    (await read($, waitingAt)) > 0 ||
    !!(await read($, activity)) ||
    (await read($, plan)).some(st => st.status === 'in_progress') ||
    (await read($, tasks)).some(k => k.status === 'running') ||
    (await read($, others)).some(o => stateOf(o, t) !== 'idle')
  // This session's own work, not the other sessions', extends its span.
  const working =
    (await read($, agents)).some(isLive) ||
    !!(await read($, activity)) ||
    (await read($, plan)).some(st => st.status === 'in_progress') ||
    (await read($, tasks)).some(k => k.status === 'running')
  if (working) await quiet(writeSpan($, t))
  else if (t - logReadAt > SPAN_EVERY_MS) {
    logReadAt = t
    await quiet(loadLog($))
  }
  if (live || t - (await read($, now)) > 15_000) await update($, now, () => t)
}
let logReadAt = 0

// ---- milestones ---------------------------------------------------------------

// Each project keeps its milestones and work spans in one private file, shared
// by all its sessions: read again every half minute, written read-modify-write.
const logFile = async ($: EngineInterface) => {
  if (!projectDir) projectDir = (await $.process.hookEnv().catch(() => ({}) as Record<string, string | undefined>)).CLAUDE_PROJECT_DIR ?? ''
  return projectDir ? `${await home($)}/.claude/mods-data/${PLUGIN}/projects/${slugOf(mainProject(projectDir))}.json` : ''
}
const readLog = async ($: EngineInterface): Promise<ProjectLog | null> => {
  const file = await logFile($)
  if (!file) return null
  const name = projectName(mainProject(projectDir))
  if (!(await $.fs.exists(file))) return emptyLog(name)
  return asLog(JSON.parse(await $.fs.read(file)), name)
}
const changeLog = async ($: EngineInterface, change: (log: ProjectLog) => ProjectLog) => {
  const file = await logFile($)
  const was = await readLog($)
  if (!file || !was) throw new Error('no project folder')
  const log = change(was)
  await $.fs.write(file, JSON.stringify(log))
  await update($, schedule, () => log)
  return log
}
const loadLog = async ($: EngineInterface) => {
  const log = await readLog($)
  if (JSON.stringify(log) !== JSON.stringify(await read($, schedule))) await update($, schedule, () => log)
}
const byOf = async ($: EngineInterface, agentId: string | undefined) =>
  agentId ? (await read($, agents)).find(a => a.id === agentId)?.description || 'an agent' : 'Mastermind'
const recordMilestone = async ($: EngineInterface, m: Omit<Milestone, 'id' | 'at' | 'sessionId'>) => {
  const t = await $.clock.now()
  const sessionId = (await read($, self)).sessionId
  const span = await spanOf($, t)
  return changeLog($, log => {
    const marked = addMilestone(log, { ...m, id: `${t.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, at: t, ...(sessionId ? { sessionId } : {}) })
    return span ? upsertSpan(marked, span) : marked
  })
}
let sessionStart = 0
let spanAt = 0
/** This session's span so far, or null before it has an id. */
const spanOf = async ($: EngineInterface, t: number): Promise<WorkSpan | null> => {
  const me = await read($, self)
  if (!me.sessionId) return null
  const main = await read($, model)
  return {
    sessionId: me.sessionId,
    title: me.title || me.topic,
    ...(main ? { model: main } : {}),
    start: sessionStart || t,
    end: t,
    agents: (await read($, agents)).map(a => ({ ...(a.model ? { model: a.model } : {}), start: a.startedAt, end: a.endedAt ?? t })),
  }
}
// Work is logged only for a project with a milestone: the schedule starts with
// the first one, and folders nobody marks get no file.
const writeSpan = async ($: EngineInterface, t: number) => {
  if (t - spanAt < SPAN_EVERY_MS) return
  spanAt = t
  const log = await readLog($)
  if (!log?.milestones.length) return loadLog($)
  const span = await spanOf($, t)
  if (span) await changeLog($, l => upsertSpan(l, span))
}

// ---- hooks ------------------------------------------------------------------

export const register: Register = (on, options) => {
  setPerson(options.yourName)
  on('session.start', async ($, e, next) => {
    projectDir = (e as { cwd?: string }).cwd ?? projectDir
    await $.command.register({ name: 'agents-graph', description: 'Show what your agents are doing: the pane, and a short summary' })
    sessionStart = await $.clock.now()
    await quiet(
      $.tool.register({
        name: 'milestone',
        description:
          "Records a milestone critical to this project's design in the Agents pane's schedule, kept privately per project folder. " +
          'Call it when a design decision is made or confirmed that later work must respect (kind "decision"), when the work changes course (kind "change"), ' +
          'or for a release the shell did not make with git tag or gh release (kind "release"). Not for routine steps or small fixes. ' +
          'Give a short title and why, in a sentence, so someone building on it later understands the reason.',
        inputSchema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'What was decided or released, in a few words.' },
            why: { type: 'string', description: 'Why, in one or two sentences.' },
            kind: { type: 'string', enum: ['decision', 'change', 'release'] },
          },
          required: ['title', 'why', 'kind'],
        },
        isDeferred: false,
      }),
    )
    await quiet(loadLog($))
    try {
      const sessionId = await $.session.id()
      await update($, self, me => ({ ...me, sessionId }))
      // Before the first tick, which writes the file anew.
      await quiet(restore($, sessionId))
    } catch {
      // without an id this session is not shared
    }
    void $.ui.open({ id: PANE, title: TITLE }).catch(() => {})
    $.clock.every(1000, () => void tick($).catch(() => {}))
    return next(e)
  })

  on('tool.call', { tool: MILESTONE_TOOL }, async ($, e) => {
    const args = e as unknown as Record<string, unknown>
    const title = typeof args.title === 'string' ? cut(args.title.trim(), 120) : ''
    if (!title) return { result: 'Nothing recorded: the milestone needs a title.', isError: true }
    const kind = isKind(args.kind) ? args.kind : 'decision'
    const why = typeof args.why === 'string' ? cut(args.why.trim(), 300) : ''
    try {
      const log = await recordMilestone($, { kind, title, why, by: await byOf($, e.agentId) })
      return { result: `Recorded milestone ${log.milestones.length} for ${log.project}: ${title}` }
    } catch (err) {
      return { result: `Not recorded: ${err instanceof Error ? err.message : String(err)}`, isError: true }
    }
  })

  on('command.run', { command: 'agents-graph' }, async ($, e) => {
    const asked = parseMilestoneArgs(e.args)
    if (asked) {
      try {
        const log = await recordMilestone($, { kind: 'decision', title: asked.title, why: asked.why, by: person() })
        await quiet($.ui.open({ id: PANE, title: TITLE, focus: true }))
        return { text: `Milestone ${log.milestones.length} recorded for ${log.project}: ${asked.title}` }
      } catch (err) {
        return { text: `Not recorded: ${err instanceof Error ? err.message : String(err)}` }
      }
    }
    if (/^\s*milestone\b/i.test(e.args)) return { text: 'Usage: /agents-graph milestone <title> - <why>' }
    // Where no surface draws panes the reply is all there is to see.
    await quiet($.ui.open({ id: PANE, title: TITLE, focus: true }))
    const t = await $.clock.now()
    const sched = scheduleLine(await read($, schedule))
    return { text: summaryText(await snapshotOf($, t), await read($, others), t) + (sched ? `\n${sched}` : '') }
  })

  on('session.end', async ($, e, next) => {
    await quiet(publish($, await $.clock.now(), true))
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const t = await $.clock.now()
    await quiet(update($, waitingAt, () => 0))
    // A new request starts a new log; a message typed into a running turn only steers it.
    if (isPerson(e) && !e.turnId) {
      await quiet(update($, turnAt, () => t))
      const old = await read($, plan)
      if (old.length) {
        await quiet(update($, parked, () => (old.every(st => st.status === 'completed') ? [] : old)))
        await quiet(update($, plan, () => []))
      }
    }
    if (isPerson(e)) await say($, 'order', 'you', 'main', e.text)
    // A background task's notice says how it ended.
    if (e.origin?.kind === 'task-notification' || MACHINE_TEXT.test(e.text)) {
      const id = /<task-id>([^<]+)<\/task-id>/.exec(e.text)?.[1]
      const ended = /<status>([^<]+)<\/status>/.exec(e.text)?.[1]
      if (id && ended && ended !== 'running') await endTask($, id, ended === 'completed' ? 'completed' : 'stopped', t)
    }
    const me = await read($, self)
    if (!me.topic) {
      const topic = topicFrom(e.text)
      if (topic) await quiet(update($, self, m => ({ ...m, topic })))
    }
    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    if ('agentId' in result && result.agentId && e.subagentType !== 'teammate') {
      const id = result.agentId
      const t = await $.clock.now()
      // A spawn inside a subagent hangs under it; one from the main loop under the step in progress.
      const parentId = (e as { parentAgentId?: string }).parentAgentId
      const step = parentId ? undefined : await stepNow($)
      await quiet(
        update($, agents, list => {
          if (list.some(a => a.id === id)) {
            return list.map(a => (a.id === id ? { ...a, status: 'running' as const, endedAt: undefined, activeAt: t } : a))
          }
          const fresh: Agent = {
            id,
            description: e.description,
            type: e.subagentType || 'general-purpose',
            status: 'running',
            startedAt: t,
            activeAt: t,
            ...(step ? { step } : {}),
            ...(parentId ? { parentId } : {}),
          }
          return [...list, fresh].slice(-AGENTS_MAX)
        }),
      )
      await say($, 'job', parentId ?? 'main', id, e.description || e.prompt, { toName: cut(e.description, 60) })
    }
    return result
  })

  // The response as it is written: plan calls show at once, not when they get to run.
  on('session.append', { door: 'response' }, async ($, e, next) => {
    const kept = await next(e)
    if (!e.agentId) {
      for (const b of e.message.content as readonly { type: string; id?: unknown; name?: unknown; input?: unknown }[]) {
        if (b.type !== 'tool_use' || typeof b.name !== 'string' || !PLAN_TOOLS.includes(b.name)) continue
        await quiet(planCall($, typeof b.id === 'string' ? b.id : undefined, b.name, (b.input ?? {}) as Record<string, unknown>))
      }
    }
    return kept
  })

  on('turn.start', async ($, e, next) => {
    if (!e.agentId) await quiet(update($, inTurn, () => true))
    if (e.agentId) {
      const t = await $.clock.now()
      await patch($, e.agentId, a => ({ ...a, status: 'running', endedAt: undefined, activeAt: t }))
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (!e.agentId) {
      spinnerText = ''
      await quiet(update($, activity, () => ''))
      await quiet(update($, inTurn, () => false))
      if (e.reason === 'answer') await say($, 'wrap', 'main', 'you', e.answer ?? '')
      // A turn that ends with an answer has finished its current step, as the app's
      // own list has it, unless agents are still out working on it.
      if (e.reason === 'answer' && !(await read($, agents)).some(isLive)) {
        const t = await $.clock.now()
        await quiet(update($, plan, list => (list.some(st => st.status === 'in_progress') ? list.map(st => (st.status === 'in_progress' ? { ...st, status: 'completed' as const, endedAt: t } : st)) : list)))
      }
    }
    // The skills a caller worked under are done with when its turn ends.
    await quiet(
      update($, skills, list =>
        list.some(k => k.status === 'active' && k.by === e.agentId)
          ? list.map(k => (k.status === 'active' && k.by === e.agentId ? { ...k, status: 'used' as const } : k))
          : list,
      ),
    )
    if (e.agentId) {
      const t = await $.clock.now()
      const status: AgentStatus = e.reason === 'answer' ? 'completed' : e.reason === 'aborted' ? 'killed' : 'failed'
      const who = (await read($, agents)).find(a => a.id === e.agentId)
      await patch($, e.agentId, a => ({ ...a, status, endedAt: t, busy: 0 }))
      if (status === 'failed') {
        const err = (e as { error?: unknown }).error
        await quiet(blooper($, { kind: 'crash', by: e.agentId, tool: 'Agent', why: typeof err === 'string' && err ? whyOf(err, false) : 'An error ended its run.', at: t }))
      }
      // Its report, and with it the end of the talk.
      if (who) {
        const kind = status === 'completed' ? 'report' : status === 'killed' ? 'stop' : 'fail'
        const words = kind === 'report' ? e.answer || 'Done.' : kind === 'stop' ? 'I was stopped before I could finish.' : 'An error ended my run.'
        await say($, kind, who.id, who.parentId ?? 'main', words, { fromName: cut(who.description, 60) })
      }
    }
    return next(e)
  })

  on('turn.abort', async ($, e, next) => {
    spinnerText = ''
    await quiet(update($, activity, () => ''))
    return next(e)
  })

  // The spinner says what the turn is doing; noted here, stored by the tick
  // (a drawing may not write state).
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    const word = e.props.message || e.props.word
    spinnerText = word && word !== 'Working' ? word : ''
    return next(e)
  })

  on('classic.Stop', async ($, e, next) => {
    try {
      const t = await $.clock.now()
      const inFlight = (e.background_tasks ?? []).filter(b => b.type !== 'subagent')
      const ids = new Set(inFlight.map(b => b.id))
      await update($, tasks, list => {
        const known = new Map(list.map(k => [k.id, k]))
        for (const b of inFlight) {
          const was = known.get(b.id)
          known.set(b.id, {
            id: b.id,
            type: b.type,
            description: cut(b.description || b.name || b.tool || b.type, 200),
            ...(b.command ? { command: cut(b.command, 300) } : {}),
            status: 'running',
            startedAt: was?.startedAt ?? t,
          })
        }
        // Running before, not in flight now (and not only just started): it finished.
        for (const k of known.values()) {
          if (k.status === 'running' && !ids.has(k.id) && t - k.startedAt > 5000) known.set(k.id, { ...k, status: 'completed', endedAt: t })
        }
        return [...known.values()].slice(-TASKS_MAX)
      })
    } catch {
      // the pane misses this reading; the next turn's end brings another
    }
    return next(e)
  })

  on('classic.PermissionRequest', async ($, e, next) => {
    await markWaiting($)
    return next(e)
  })
  on('classic.Elicitation', async ($, e, next) => {
    await markWaiting($)
    return next(e)
  })

  on('tool.call', { tool: 'Skill' }, async ($, e, next) => {
    let id = ''
    try {
      const by = e.agentId
      const calledAt = await $.clock.now()
      const step = by ? (await read($, agents)).find(a => a.id === by)?.step : await stepNow($)
      await update($, skills, list => {
        const same = list.find(k => k.name === e.skill && k.by === by && k.step === step)
        if (same) {
          id = same.id
          return list.map(k => (k === same ? { ...k, count: k.count + 1, status: 'active' as const, calledAt } : k))
        }
        id = e.tool_use_id
        const fresh: Skill = { id, name: e.skill, status: 'active', count: 1, calledAt, ...(by ? { by } : {}), ...(step ? { step } : {}) }
        return [...list, fresh].slice(-SKILLS_MAX)
      })
    } catch {
      // the pane misses this call; the skill goes on
    }
    const ran = await next(e)
    const ok = !('deny' in ran && ran.deny) && (ran.result as { success?: boolean } | undefined)?.success !== false
    if (!ok && id) await quiet(update($, skills, list => list.map(k => (k.id === id ? { ...k, status: 'failed' as const } : k))))
    return ran
  })

  on('tool.call', async ($, e, next) => {
    if (QUESTION_TOOLS.includes(e.tool)) await markWaiting($)
    const args = e as unknown as Record<string, unknown>
    if (!e.agentId && PLAN_TOOLS.includes(e.tool)) await quiet(planCall($, e.tool_use_id, e.tool, args))
    if (e.tool === 'SendMessage' && typeof args.message === 'string' && args.message) {
      const to = typeof args.to === 'string' ? args.to : ''
      const known = (await read($, agents)).find(a => a.id === to)
      await say($, 'chat', e.agentId ?? 'main', known?.id ?? (to || 'main'), args.message, { toName: known ? known.description : cut(to, 40) })
    }
    if (e.tool === 'AskUserQuestion') {
      const first = (args.questions as { question?: unknown }[] | undefined)?.[0]?.question
      if (typeof first === 'string') await say($, 'ask', e.agentId ?? 'main', 'you', first)
    }
    const note = WRITE_TOOLS.includes(e.tool) ? memoryNote(args.file_path) : null
    const filePath = typeof args.file_path === 'string' ? args.file_path : typeof args.notebook_path === 'string' ? args.notebook_path : ''
    const setPath = EDIT_TOOLS.includes(e.tool) && filePath && !note ? filePath : ''
    const wasThere = setPath && e.tool === 'Write' ? await $.fs.exists(setPath).catch(() => true) : true
    if (setPath && !projectDir) projectDir = (await $.process.hookEnv().catch(() => ({}) as Record<string, string | undefined>)).CLAUDE_PROJECT_DIR ?? ''
    const existed = note ? await $.fs.exists(String(args.file_path)).catch(() => false) : false
    const counted = !!e.agentId && !INTERNAL_TOOLS.includes(e.tool)
    if (counted) {
      const t = await $.clock.now()
      await patch($, e.agentId!, a => ({
        ...a,
        activeAt: t,
        busy: (a.busy ?? 0) + 1,
        lastTool: e.tool,
        target: targetOf(e.tool, args),
        tools: { ...(a.tools ?? {}), [e.tool]: ((a.tools ?? {})[e.tool] ?? 0) + 1 },
        calledAt: [...(a.calledAt ?? []).filter(at => t - at < 60_000), t].slice(-40),
      }))
    }
    let ran: Awaited<ReturnType<typeof next>>
    try {
      ran = await next(e)
    } finally {
      if (counted) {
        const t = await $.clock.now().catch(() => 0)
        await patch($, e.agentId!, a => ({ ...a, busy: Math.max(0, (a.busy ?? 1) - 1), ...(t ? { activeAt: t } : {}) }))
      }
    }
    try {
      const t = await $.clock.now()
      const failed = (ran as { isError?: boolean }).isError === true
      const refused = 'deny' in ran && typeof ran.deny === 'string' && !QUIET_DENY.includes(e.tool) && !INTERNAL_TOOLS.includes(e.tool)
      if (setPath && !failed && !('deny' in ran && ran.deny)) await quiet(onSet($, setPath, !wasThere, e.agentId ?? 'main', t))
      const release = SHELL_TOOLS.includes(e.tool) && !failed && !('deny' in ran && ran.deny) && typeof args.command === 'string' ? releaseOf(args.command) : null
      if (release) await quiet(recordMilestone($, { kind: 'release', ...release, by: await byOf($, e.agentId) }))
      if (failed || refused) {
        const said = refused ? String((ran as { deny: string }).deny) : String((ran as { text?: unknown }).text ?? '')
        const miss = failed && EDIT_TOOLS.includes(e.tool) && /not found|string to replace|no match|has been modified|read it first/i.test(said)
        await quiet(blooper($, { kind: refused ? 'cut' : miss ? 'miss' : 'flop', by: e.agentId ?? 'main', tool: e.tool, target: targetOf(e.tool, args) || cut(typeof args.command === 'string' ? args.command : '', 50) || undefined, why: whyOf(said, refused), at: t }))
      }
      if (note && !(ran as { isError?: boolean }).isError && !('deny' in ran && ran.deny)) await quiet(saveNote($, note, String(args.file_path), args, existed, t, e.agentId))
      if (counted && (ran as { isError?: boolean }).isError === true) {
        await patch($, e.agentId!, a => ({ ...a, errors: (a.errors ?? 0) + 1 }))
      }
      if (SHELL_TOOLS.includes(e.tool) && args.run_in_background === true) {
        const id = (('result' in ran ? ran.result : undefined) as { backgroundTaskId?: string } | undefined)?.backgroundTaskId
        if (id) {
          const command = typeof args.command === 'string' ? args.command : ''
          const description = typeof args.description === 'string' && args.description ? args.description : command
          await addTask($, { id, type: 'shell', description: cut(description, 200), ...(command ? { command: cut(command, 300) } : {}), status: 'running', startedAt: t })
        }
      }
      if (e.tool === 'AskUserQuestion' && 'result' in ran) {
        const given = (ran.result as { answers?: Record<string, unknown> } | undefined)?.answers
        const words = given ? Object.values(given).filter(v => typeof v === 'string').join('; ') : ''
        if (words) await say($, 'answer', 'you', e.agentId ?? 'main', words)
      }
      if (e.tool === 'TaskStop') {
        const id = typeof args.task_id === 'string' ? args.task_id : typeof args.shell_id === 'string' ? args.shell_id : ''
        if (id) await endTask($, id, 'stopped', t)
      }
    } catch {
      // bookkeeping only
    }
    // Answered: nothing waits any more, unless the turn ended on a question.
    if (!e.agentId && e.tool === WRAP_TOOL && args.blocked === true) await markWaiting($)
    else if ((await read($, waitingAt)) > 0) await quiet(update($, waitingAt, () => 0))
    return ran
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const drawnNow = await $.clock.now()
    setBeatClock(drawnNow)
    const t = (await read($, now)) || (await $.clock.now())
    const mine = await snapshotOf($, t)
    mine.agents = await read($, agents)
    mine.skills = await read($, skills)
    const list = await read($, others)
    const opened = await read($, openOthers)
    const toggle = (id: string) => () =>
      void update($, openOthers, cur => (cur.includes(id) ? cur.filter(k => k !== id) : [...cur, id])).catch(() => {})

    if (e.surface === 'desktop' || e.surface === 'mobile') {
      const { Svg } = $.ui.resolve(e)
      const look = asLook(await read($, lookAtom))
      const tone = asTone(await read($, toneAtom))
      setLook(look)
      setTone(tone)
      // With a tone forced, the pane's own ground and text follow it too.
      const ground = backdrop()
      const quietText = ground?.text ?? 'subtle'
      const pick = (key: string, text: string, isOn: boolean, next: { look?: Look; tone?: Tone }) => (
        <Button key={key} plain onPress={() => void savePrefs($, next).catch(() => {})}>
          <Text size="caption" color={isOn ? (ground?.on ?? 'claude') : quietText} bold={isOn}>
            {text}
          </Text>
        </Button>
      )
      const W = Math.max(240, Math.round((e.props.bodyColumns || 48) * 9) - 6)
      // Finished agents of every session are what the time estimates learn from.
      const peers = [...mine.agents, ...list.flatMap(o => o.agents)]
      const bg = tasksPicture(mine, t, W)
      const chatter = talksPicture(mine, t, W)
      const notes = memosPicture(mine, t, W)
      const onSetRow = setRowPicture(mine, t, W)
      const log = await read($, schedule)
      const sched = schedulePicture(log, t, W, mine.sessionId)
      const pic = (p: { svg: string; width: number; height: number }, key: string, alt: string) => (
        // No height: the app may draw a picture narrower than asked, to fit the pane,
        // and with a fixed height it would leave empty bands above and below it.
        <Svg key={key} source={p.svg} width={p.width} alt={alt} />
      )
      // This session's panels, as one picture where they fit in one: the app
      // leaves a wide gap between pictures.
      const parts = [
        { key: 'own-head', picture: headerPicture(mine, t, W, true), alt: describe(mine, t) },
        ...(bg ? [{ key: 'own-tasks', picture: bg, alt: 'Background work of this session' }] : []),
        ...(chatter ? [{ key: 'own-talks', picture: chatter, alt: (mine.talks ?? []).slice(-6).map(k => talkLine(k, mine.agents)).join('. ') }] : []),
        ...(notes ? [{ key: 'own-memos', picture: notes, alt: (mine.memos ?? []).map(memoLine).join('. ') }] : []),
        ...(onSetRow ? [{ key: 'own-set', picture: onSetRow, alt: setLine(mine) }] : []),
        ...(sched ? [{ key: 'own-schedule', picture: sched, alt: scheduleLine(log) }] : []),
        { key: 'own-body', picture: bodyPicture(mine, t, W, true, peers), alt: 'Plan, subagents and skills of this session' },
      ]
      const joined = stack(parts)
      const own = joined ? [{ key: 'own', ...joined }] : parts
      // The other sessions: one drawn panel, and a single row of buttons above it
      // that folds the list and opens a session by its number.
      const unfolded = await read($, showOthers)
      const control = (key: string, text: string, isOn: boolean, onPress: () => void) => (
        <Button key={key} plain onPress={onPress}>
          <Text size="caption" color={isOn ? (ground?.on ?? 'claude') : quietText} bold={isOn}>
            {text}
          </Text>
        </Button>
      )
      return (
        <Box flexDirection="column" {...(ground ? { backgroundColor: ground.bg } : {})}>
          <Box key="looks" flexDirection="row" justifyContent="space-between" paddingX={1}>
            <Box key="look-row" flexDirection="row" gap={2}>
              {pick('look-comic', 'Comic', look === 'comic', { look: 'comic' })}
              {pick('look-clean', 'Clean', look === 'clean', { look: 'clean' })}
            </Box>
            <Box key="tone-row" flexDirection="row" gap={2}>
              {pick('tone-auto', 'Auto', tone === 'auto', { tone: 'auto' })}
              {pick('tone-light', 'Light', tone === 'light', { tone: 'light' })}
              {pick('tone-dark', 'Dark', tone === 'dark', { tone: 'dark' })}
            </Box>
          </Box>
          {problem ? (
            <Box key="problem" paddingX={1}>
              <Text size="caption" color="warning">
                {problem}
              </Text>
            </Box>
          ) : null}
          {own.map(part => pic(part.picture, part.key, part.alt))}
          {list.length ? (
            <Box key="others-bar" flexDirection="row" justifyContent="space-between" paddingX={1} paddingTop={1}>
              {control('others', unfolded ? '▾ Hide other sessions' : '▸ Show other sessions', false, () => void savePrefs($, { others: !unfolded }).catch(() => {}))}
              {unfolded ? (
                <Box key="others-open" flexDirection="row" flexWrap="wrap" gap={2}>
                  <Text size="caption" color={quietText}>
                    Open:
                  </Text>
                  {list.map((o, i) => control(`b-${o.sessionId}`, String(i + 1), opened.includes(o.sessionId), toggle(o.sessionId)))}
                </Box>
              ) : null}
            </Box>
          ) : null}
          {list.length ? pic(othersPicture(list, opened, unfolded, t, W), 'others-list', list.map((o, i) => `${i + 1}: ${describe(o, t)}`).join(' ')) : null}
          {(unfolded ? list : []).filter(o => opened.includes(o.sessionId)).map(o => (
            <Box key={`o-${o.sessionId}`} flexDirection="column">
              {pic(headerPicture(o, t, W, false), `h-${o.sessionId}`, describe(o, t))}
              {pic(bodyPicture(o, t, W), `g-${o.sessionId}`, `Plan and agents of ${o.title}`)}
            </Box>
          ))}
        </Box>
      )
    }

    // The terminal: the same content as text.
    const glyph = { completed: '✓', in_progress: '◐', pending: '○' } as const
    const agentLine = (a: Agent, depth: number) => {
      const color = a.status === 'running' ? (isStalled(a, t, mine.agents) ? 'warning' : 'claude') : a.status === 'failed' ? 'error' : 'subtle'
      return (
        <Text key={`a-${a.id}`} color={color}>
          {'  '.repeat(depth + 1)}
          {isLive(a) ? '●' : a.status === 'completed' ? '✓' : '✗'} {cut(a.description, 40)}{' '}
          <Text dimColor>
            {a.type} · {clock((a.endedAt ?? t) - a.startedAt)}
            {a.tokens ? ` · ${tokens(a.tokens)}` : ''}
          </Text>
        </Text>
      )
    }
    const tree = (parent: string | undefined, all: Agent[], depth: number): ReturnType<typeof agentLine>[] =>
      all.filter(a => a.parentId === parent).flatMap(a => [agentLine(a, depth), ...tree(a.id, all, depth + 1)])
    const top = mine.agents.filter(a => !a.parentId)
    const state = stateOf(mine, t)
    return (
      <Box flexDirection="column">
        <Text bold>
          {mine.title || 'This session'}{' '}
          <Text color={state === 'waiting' ? 'warning' : state === 'working' ? 'claude' : 'subtle'}>{state}</Text>
        </Text>
        {mine.plan.map((st, i) => (
          <Box key={`s-${i}`} flexDirection="column">
            <Text color={st.status === 'in_progress' ? 'claude' : st.status === 'completed' ? 'success' : 'subtle'}>
              {glyph[st.status]} {st.content}
            </Text>
            {top.filter(a => a.step === st.content).flatMap(a => [agentLine(a, 0), ...tree(a.id, mine.agents, 1)])}
          </Box>
        ))}
        {top.filter(a => !a.step || !mine.plan.some(st => st.content === a.step)).filter(a => isLive(a) || (a.endedAt ?? t) >= mine.turnAt).flatMap(a => [agentLine(a, 0), ...tree(a.id, mine.agents, 1)])}
        {(mine.talks ?? []).slice(-4).map(k => (
          <Text key={`k-${k.id}`} dimColor>
            {talkLine(k, mine.agents)}
          </Text>
        ))}
        {setLine(mine) ? <Text dimColor>{setLine(mine)}</Text> : null}
        {[...(mine.memos ?? [])].sort((x, y) => y.at - x.at).slice(0, 3).map(m => (
          <Text key={`m-${m.id}`} dimColor>
            {memoLine(m)}
          </Text>
        ))}
        {list.map(o => (
          <Text key={`o-${o.sessionId}`} dimColor>
            {stateOf(o, t) === 'waiting' ? '● waiting · ' : stateOf(o, t) === 'working' ? '◐ ' : '○ '}
            {cut(o.title || 'Session', 40)}
            {o.plan.length ? ` ${o.plan.filter(s => s.status === 'completed').length}/${o.plan.length}` : ''}
          </Text>
        ))}
      </Box>
    )
  })
}
