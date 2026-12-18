export type AgentStatus = 'pending' | 'running' | 'waiting' | 'idle' | 'completed' | 'failed' | 'killed'

export type Agent = {
  id: string
  description: string
  type: string
  status: AgentStatus
  startedAt: number
  endedAt?: number
  /** The plan step in progress when it was spawned. */
  step?: string
  /** The agent that spawned it; absent for the main conversation. */
  parentId?: string
  tokens?: number
  /** Calls per tool name. */
  tools?: Record<string, number>
  /** When its recent tool calls started: the last minute's, at most 40. */
  calledAt?: number[]
  /** The tool it is running now. */
  lastTool?: string
  /** What that tool is at work on: a file's name, a search, a command's own description. */
  target?: string
  /** Tool calls in flight. */
  busy?: number
  /** When it last started or finished a tool call. */
  activeAt?: number
  /** The model it runs on, its effort, and what it has cost so far (USD, an estimate). */
  model?: string
  effort?: string
  cost?: number
  /** Its latest progress summary, as the engine keeps it (the agent's own words on what it is doing). */
  summary?: string
  /** The context window of its model, what `tokens` is a share of. */
  contextMax?: number
  /** Tool calls that came back as errors. */
  errors?: number
}

/** One exchange: a job given, a message, a report, a decision. `main` is the conversation itself, `you` the person. */
/** A file the crew changed in this chat. */
export type SetFile = {
  /** Relative to the project's folder where it is inside it, with forward slashes. */
  path: string
  edits: number
  /** Created in this chat. */
  isNew?: boolean
  /** Who changed it, 'main' for the main conversation, latest last. */
  by: string[]
  at: number
}

/** Something that went wrong: a failed call, a refused one, or an agent that crashed. */
export type Blooper = {
  id: string
  kind: 'flop' | 'miss' | 'cut' | 'crash'
  /** 'main', or the agent's id. */
  by: string
  tool: string
  /** What it was called on: a file name, a command's description. */
  target?: string
  /** Why, in a line. */
  why: string
  at: number
}

/** A moment critical for the project's design: a decision, a change of course, or a release. */
export type Milestone = {
  id: string
  kind: 'decision' | 'change' | 'release'
  title: string
  /** Why it was decided, for whoever builds on it later. */
  why: string
  /** Who made the call: the person's name, 'Mastermind', or an agent's description. */
  by: string
  at: number
  sessionId?: string
}

/** When one session of the project was at work, and its agents. */
export type WorkSpan = {
  sessionId: string
  title: string
  model?: string
  start: number
  end: number
  agents: { model?: string; start: number; end: number }[]
}

/** A project's milestones and work spans, kept privately in mods-data. */
export type ProjectLog = {
  project: string
  milestones: Milestone[]
  spans: WorkSpan[]
}

/** A note Claude saved to its memory during this chat. */
export type Memo = {
  /** The note's file name, without .md. */
  id: string
  name: string
  description: string
  /** What the note is about, as its front matter says. */
  kind?: 'user' | 'feedback' | 'project' | 'reference'
  action: 'saved' | 'updated'
  at: number
  /** The agent that wrote it; absent for the main conversation. */
  by?: string
}

export type Talk = {
  id: string
  at: number
  kind: 'order' | 'job' | 'chat' | 'report' | 'decision' | 'ask' | 'answer' | 'wrap' | 'fail' | 'stop'
  from: string
  to: string
  /** Their names then, for one no longer listed. */
  fromName?: string
  toName?: string
  text: string
}

/** A plan-usage window (`five_hour`, `seven_day`): how much is used, when it resets, and the pace. */
export type Limit = {
  kind: string
  percentUsed: number
  /** When it resets, in ms since the epoch. */
  resetsAt?: number
  /** Points used per hour lately; absent until there is enough to measure. */
  perHour?: number
}

/** Work running in the background: a shell command, a monitor, a workflow. */
export type BgTask = {
  id: string
  type: string
  description: string
  command?: string
  status: 'running' | 'completed' | 'stopped'
  startedAt: number
  endedAt?: number
}

export type Skill = {
  id: string
  name: string
  /** The subagent that called it; absent for the main conversation. */
  by?: string
  step?: string
  status: 'active' | 'used' | 'failed'
  /** When it was last called. */
  calledAt?: number
  count: number
}

export type Step = {
  content: string
  status: 'pending' | 'in_progress' | 'completed'
  startedAt?: number
  endedAt?: number
}

/** One session, as it publishes itself for the other sessions' panes. */
export type Snapshot = {
  sessionId: string
  title: string
  plan: Step[]
  agents: Agent[]
  skills: Skill[]
  /** Tokens in the main context window, and that as a share of it. */
  context: number
  contextPercent: number
  /** Since when a question or permission prompt has waited on the user; 0 when nothing does. */
  waitingAt: number
  /** What the turn is doing now, as the spinner says it; '' between turns. */
  activity: string
  /** When the latest message was sent: finished agents from before it fold away. */
  turnAt: number
  /** The main conversation's model, and the session's cost so far (USD, an estimate). */
  model?: string
  cost?: number
  /** Plan-usage windows; empty or absent off a subscription, where cost is the bill instead. */
  limits?: Limit[]
  /** Signed in to something that bills each request (an API key, a cloud provider): only then is `cost` money spent. */
  isMetered?: boolean
  tasks?: BgTask[]
  talks?: Talk[]
  memos?: Memo[]
  files?: SetFile[]
  bloopers?: Blooper[]
  /** No turn and no agent runs: a step still in progress is paused, not under way. */
  isPaused?: boolean
  updatedAt: number
  isEnded?: boolean
}

export type Self = { sessionId: string; title: string; topic: string }

declare module 'claude-code' {
  interface PluginState {
    'agents-graph': {
      self: Shaped<Self>
      plan: Shaped<Step[]>
      agents: Shaped<Agent[]>
      skills: Shaped<Skill[]>
      others: Shaped<Snapshot[]>
      /** Other sessions the viewer unfolded. */
      open: Shaped<string[]>
      context: number
      contextPercent: number
      waitingAt: number
      activity: string
      turnAt: number
      model: string
      cost: number
      isMetered: boolean
      limits: Shaped<Limit[]>
      tasks: Shaped<BgTask[]>
      talks: Shaped<Talk[]>
      memos: Shaped<Memo[]>
      files: Shaped<SetFile[]>
      bloopers: Shaped<Blooper[]>
      /** This project's milestones and work spans, as last read from its file. */
      schedule: Shaped<ProjectLog | null>
      /** The pane's look: 'comic' or 'clean'. */
      look: string
      /** Its colours: 'auto' (the system's), 'light' or 'dark'. */
      tone: string
      /** Whether the list of other sessions is unfolded. */
      showOthers: boolean
      /** Whether the main conversation is in a turn. */
      inTurn: boolean
      /** An unfinished plan put aside by a new request, in case a later call goes on with it. */
      parked: Shaped<Step[]>
      now: number
    }
  }
}
