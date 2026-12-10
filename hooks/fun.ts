import type { Agent, Snapshot } from '../types'

// The voice of the pane: what each agent is up to, in words a person enjoys
// reading. Every pick is stable for half a minute (by id and time), so the
// lines change now and then, never on every redraw.

/** What the team calls the person in charge: in full, and to their face. */
let name = 'Inspector'
export const setPerson = (n: unknown) => {
  name = typeof n === 'string' && n.trim() ? n.replace(/\s+/g, ' ').trim().slice(0, 40) : 'Inspector'
}
export const person = () => name
export const personShort = () => name.split(' ')[0]!

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
export const pick = <T>(list: readonly T[], seed: string, now: number, everyMs = 30_000): T =>
  list[(hash(seed) + Math.floor(now / everyMs)) % list.length]!

const TOOL: Record<string, readonly [string, readonly string[]]> = {
  Grep: ['🔍', ['sniffing through files', 'grepping like a bloodhound', 'hunting for strings']],
  Glob: ['🗺️', ['mapping the territory', 'counting files', 'surveying the land']],
  Read: ['📖', ['speed-reading', 'reading the fine print', 'absorbing knowledge']],
  Edit: ['🪄', ['performing surgery on code', 'nudging some lines', 'tidying up']],
  Write: ['✍️', ['writing fresh code', 'drafting a masterpiece', 'typing furiously']],
  Bash: ['⌨️', ['poking the terminal', 'running commands', 'living in the shell']],
  PowerShell: ['⌨️', ['poking the terminal', 'running commands', 'wrangling PowerShell']],
  WebSearch: ['🌐', ['googling furiously', 'asking the internet', 'down a search rabbit hole']],
  WebFetch: ['📡', ['downloading the internet', 'reading a web page', 'fetching the goods']],
  Agent: ['🧬', ['spawning minions', 'delegating like a pro', 'hiring help']],
  Skill: ['🎓', ['consulting the manual', 'loading a skill', 'reading the playbook']],
  NotebookEdit: ['📓', ['scribbling in a notebook']],
}
// The same, when it is known what the tool is at work on ({x}).
const ON: Record<string, readonly string[]> = {
  Grep: ['sniffing out "{x}"', 'on the trail of "{x}"', 'turning every file over for "{x}"'],
  Glob: ['rounding up {x}', 'counting heads: {x}'],
  Read: ['nose-deep in {x}', 'interrogating {x}', 'reading {x} cover to cover'],
  Edit: ['operating on {x}. Scalpel!', 'giving {x} a makeover', 'teaching {x} new tricks'],
  Write: ['bringing {x} to life', 'penning {x}, a thriller', 'typing up {x} at full speed'],
  NotebookEdit: ['scribbling in {x}'],
  Bash: ['at the controls: {x}', 'pushing buttons: {x}', 'making the terminal sweat: {x}'],
  PowerShell: ['at the controls: {x}', 'wrangling PowerShell: {x}'],
  WebSearch: ['asking the internet: "{x}"', 'down the rabbit hole: "{x}"'],
  WebFetch: ['raiding {x} for answers', 'knocking on the door of {x}'],
  Agent: ['hiring help: {x}', 'passing the buck: {x}'],
  SendMessage: ['whispering to {x}', 'on the phone with {x}'],
  Skill: ['cramming the {x} manual', 'channelling {x}'],
}
const PONDER = ['still digesting {x}', 'having thoughts about {x}', 'squinting at {x}', 'plotting the next move after {x}']
const FILE_TOOLS = ['Read', 'Edit', 'Write', 'NotebookEdit']

const base = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p
/** What a call is at work on, in a few words; never a command line, which may hold secrets. */
export const targetOf = (tool: string, args: Record<string, unknown>): string => {
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string).replace(/\s+/g, ' ').trim() : '')
  const t = shortTool(tool)
  const raw =
    FILE_TOOLS.includes(t) ? base(str('file_path') || str('notebook_path'))
    : t === 'Grep' || t === 'Glob' ? str('pattern')
    : t === 'WebSearch' ? str('query')
    : t === 'WebFetch' ? (/^https?:\/\/([^/?#:@]+)(?=[/?#:]|$)/.exec(str('url'))?.[1] ?? '')
    : t === 'Skill' ? str('skill')
    : t === 'SendMessage' ? (str('to') === 'main' ? 'Mastermind' : '')
    : t === 'Bash' || t === 'PowerShell' || t === 'Agent' ? str('description')
    : ''
  return raw.length > 60 ? raw.slice(0, 59).trimEnd() + '…' : raw
}

const THINKING = ['thinking very hard', 'staring at the ceiling', 'consulting the vibes', 'having a little think', 'chewing on it']
const DONE = ['nailed it', 'mic drop', 'shipped it', 'done and dusted', 'clocked out']
const FAILED = ['faceplanted', 'tripped over something', 'had a bad day']
const KILLED = ['got the hook', 'was sent home early']
const WAITING = ['waiting for a reply', 'twiddling thumbs']

export const shortTool = (t: string) => t.replace(/^mcp__[^_]+__/, '')

/** An agent's line: an emoji and what it is doing. */
export const agentDoing = (a: Agent, now: number, stalled: boolean, quiet: string): [string, string] => {
  if (a.status === 'completed') return ['✅', pick(DONE, a.id, now, 3_600_000)]
  if (a.status === 'failed') return ['💥', pick(FAILED, a.id, now, 3_600_000)]
  if (a.status === 'killed') return ['🛑', pick(KILLED, a.id, now, 3_600_000)]
  if (a.status === 'waiting') return ['⏳', pick(WAITING, a.id, now)]
  if (stalled) return ['🫠', `quiet for ${quiet}… blink twice if OK`]
  if ((a.busy ?? 0) > 0 && a.lastTool) {
    const tool = shortTool(a.lastTool)
    const [emoji, verbs] = TOOL[tool] ?? ['⚙️', [`using ${tool}`]]
    if (a.target && ON[tool]) return [emoji, pick(ON[tool]!, a.id + tool + a.target, now).replace('{x}', () => a.target!)]
    const n = a.tools?.[a.lastTool]
    return [emoji, `${pick(verbs, a.id + tool, now)}${n && n > 1 ? ` · ${tool} #${n}` : ''}`]
  }
  // Between tools: the card's tool counts already say what it has been using.
  if (a.target && a.lastTool && FILE_TOOLS.includes(shortTool(a.lastTool))) return ['🧠', pick(PONDER, a.id + a.target, now).replace('{x}', () => a.target!)]
  return ['🧠', pick(THINKING, a.id, now)]
}

/** Its busiest tools, `Bash 17 · Read 6`. */
export const topTools = (a: Agent, n = 3) =>
  Object.entries(a.tools ?? {})
    .filter(([t]) => t !== 'SubagentHandback' && !t.endsWith('update_plan') && t !== 'ToolSearch')
    .sort((p, q) => q[1] - p[1])
    .slice(0, n)
    .map(([t, c]) => `${shortTool(t)} ${c}`)
    .join(' · ')

export type Mood = 'working' | 'waiting' | 'idle'
const MOOD_WORD: Record<Mood, readonly string[]> = {
  working: ['COOKING', 'FORGING', 'IN THE ZONE', 'GRINDING', 'ON A ROLL'],
  waiting: ['YOUR MOVE', 'NEEDS YOU', 'PSST, {you}'],
  idle: ['NAPPING', 'IDLE', 'CHILLING'],
}
export const moodWord = (mood: Mood, seed: string, now: number) => pick(MOOD_WORD[mood], seed, now, 60_000).replace('{you}', () => personShort().toUpperCase())

/** One line on the whole session, the pane's running commentary. */
export const ticker = (s: Snapshot, mood: Mood, now: number, clock: (ms: number) => string): string => {
  const running = s.agents.filter(a => a.status === 'running')
  const total = s.plan.length
  const done = s.plan.filter(st => st.status === 'completed').length
  if (mood === 'waiting') {
    const t = clock(now - s.waitingAt)
    return pick(
      [`🔔 Waiting on you for ${t}. The agents are getting restless.`, `🔔 ${t} and counting. Your move, ${personShort()}.`, `🔔 Paused for your call (${t}).`],
      s.sessionId, now,
    )
  }
  if (s.contextPercent >= 85) return `🔥 Context at ${Math.round(s.contextPercent)}%: compaction is coming for us all.`
  if (running.length >= 3) return pick([`🏭 ${running.length} agents on the clock. It's a whole factory in here.`, `🐝 ${running.length} agents buzzing at once.`, `🚀 ${running.length} agents in parallel. Full throttle.`], s.sessionId, now)
  if (running.length) {
    const a = running[0]!
    return `🛠️ ${a.description || a.type} is on it.`
  }
  if (total && done === total) return pick(['🎉 Plan complete. Take a bow.', '🏁 Every step done. Snacks?', '🎉 All green. Ship it.'], s.sessionId, now, 3_600_000)
  if (s.activity) return `💭 ${s.activity}`
  if (mood === 'working') return pick(['⚒️ Hammering away.', '🧑‍🍳 Something is cooking.', '⚙️ Gears are turning.'], s.sessionId, now)
  return pick(['😴 Quiet in here. Nobody is burning tokens.', '🌙 All quiet on the session front.', '☕ On a coffee break.'], s.sessionId, now, 120_000)
}
