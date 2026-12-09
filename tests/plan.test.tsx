import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'agents-graph',
  component: 'Pane',
  requestId: 'agents-graph',
  surface: 'desktop',
  props: { title: 'Agents', isFocused: false, bodyColumns: 48, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
} as const
const PLAN = 'mcp__ccd_turn__update_plan'

const steps = (...names: string[]) => names.map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' }))
const engine = (on: any) => {
  on('tool.call', () => ({ result: {} }))
  on('clock.now', () => ({ value: 1_000_000 }))
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }))
}
const alt = async ($: any) => {
  const ui = await $.ui.mount(PANE)
  const said = String((await ui.findAll({ type: 'Svg' }))[0]?.props.alt ?? '')
  await ui.unmount()
  return said
}
const wrote = (id: string, input: object) =>
  ({ door: 'response', origin: { kind: 'model' }, uuid: id, message: { type: 'assistant', role: 'assistant', content: [{ type: 'tool_use', id, name: PLAN, input }] } }) as never
const submit = (text: string, kind: string) => ({ text, wait: false, origin: { kind } }) as never

test('the log follows done / start and advance calls', async ($, on) => {
  on('tool.call', () => ({ result: {} }))
  on('clock.now', () => ({ value: 1_000_000 }))
  const says = async () => {
    const ui = await $.ui.mount(PANE)
    const alt = String((await ui.findAll({ type: 'Svg' }))[0]?.props.alt ?? '')
    await ui.unmount()
    return alt
  }
  const steps = ['One', 'Two', 'Three', 'Four'].map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' }))
  await $.tool.call({ tool: PLAN, items: steps } as never)
  expect(await says()).toContain('now on "One"')
  await $.tool.call({ tool: PLAN, done: [1, 2], start: 3 } as never)
  expect(await says()).toContain('2 of 4 steps done, now on "Three"')
  await $.tool.call({ tool: PLAN, advance: true } as never)
  expect(await says()).toContain('3 of 4 steps done, now on "Four"')
})

test('a plan call shows as soon as it is written, and counts once', async ($, on) => {
  engine(on)
  await $.session.append(wrote('a', { items: steps('One', 'Two', 'Three') }))
  expect(await alt($)).toContain('now on "One"')
  await $.session.append(wrote('b', { advance: true }))
  expect(await alt($)).toContain('now on "Two"')
  await $.tool.call({ tool: PLAN, tool_use_id: 'b', advance: true } as never)
  expect(await alt($)).toContain('1 of 3 steps done, now on "Two"')
})

test('the last step is checked off when the turn ends', async ($, on) => {
  engine(on)
  await $.turn.start({ text: 'go', turnId: 't1' } as never)
  await $.tool.call({ tool: PLAN, items: steps('Only') } as never)
  await $.turn.complete({ turnId: 't1', reason: 'answer', text: 'done' } as never)
  const said = await alt($)
  expect(said).toContain('idle')
  expect(said).toContain('1 of 1 steps done')
})

test('a new request clears an old plan, a notice does not, and a later call can go on with it', async ($, on) => {
  engine(on)
  await $.tool.call({ tool: PLAN, items: steps('One', 'Two') } as never)
  await $.prompt.submit(submit('<task-notification><task-id>x</task-id><status>completed</status></task-notification>', 'task-notification'))
  expect(await alt($)).toContain('now on "One"')
  await $.prompt.submit(submit('something else', 'composer'))
  expect(await alt($)).not.toContain('steps done')
  await $.tool.call({ tool: PLAN, advance: true } as never)
  expect(await alt($)).toContain('1 of 2 steps done, now on "Two"')
})

test('agents are heard getting a job, talking and reporting back', async ($, on) => {
  engine(on)
  on('agent.spawn', () => ({ agentId: 'a1', model: 'claude-haiku-5-5' }) as never)
  await $.prompt.submit(submit('Please fix the <b>login</b> page', 'composer'))
  await $.agent.spawn({ description: 'Find the login bug', prompt: 'Look hard', subagentType: 'Explore' } as never)
  await $.tool.call({ tool: 'SendMessage', to: 'a1', message: 'Check the cookie code first.' } as never)
  await $.turn.complete({ agentId: 'a1', turnId: 'x', reason: 'answer', answer: ['## Findings', '', 'The cookie **expires** too early. More detail follows.'].join(String.fromCharCode(10)) } as never)
  const ui = await $.ui.mount(PANE)
  const said = (await ui.findAll({ type: 'Svg' })).map((p: any) => String(p.props.alt)).join(' | ')
  await ui.unmount()
  expect(said).toContain('Mastermind → Find the login bug: Find the login bug')
  expect(said).toContain('Mastermind → Find the login bug: Check the cookie code first.')
  expect(said).toContain('Find the login bug → Mastermind: Findings: The cookie expires too early.')
})

test('the crew uses the name you set', { options: { yourName: 'Captain Ada' } }, async ($, on) => {
  engine(on)
  await $.prompt.submit(submit('Please fix the login page', 'composer'))
  const ui = await $.ui.mount(PANE)
  const said = (await ui.findAll({ type: 'Svg' })).map((p: any) => String(p.props.alt)).join(' | ')
  await ui.unmount()
  expect(said).toContain('Captain Ada → Mastermind: Please fix the login page')
})

const reopened = (on: any, saved: string) => {
  engine(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'agents-graph' } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('clock.every', () => ({ value: undefined }))
  on('session.id', () => ({ value: 's1' }))
  on('env.get', () => ({ value: 'C:/Users/test' }))
  on('fs.exists', (_: unknown, e: any) => ({ value: JSON.stringify(e).includes('s1.json') }))
  on('fs.read', () => ({ value: saved }))
}
const start = { cwd: '/', surface: 'desktop', isInteractive: true } as never
const saved = {
  sessionId: 's1', title: 'Saved', updatedAt: 900_000, turnAt: 500_000, context: 0, contextPercent: 0, waitingAt: 0, activity: 'Building', skills: [],
  plan: [{ content: 'One', status: 'completed', startedAt: 1, endedAt: 2 }, { content: 'Two', status: 'in_progress', startedAt: 3 }, { content: 'Three', status: 'pending' }],
  agents: [{ id: 'a1', description: 'Helper', type: 'Explore', status: 'running', startedAt: 4, step: 'Two', busy: 1 }],
  talks: [{ id: 't1', at: 5, kind: 'job', from: 'main', to: 'a1', text: 'Help out' }],
  tasks: [{ id: 'b1', type: 'shell', description: 'Build', status: 'running', startedAt: 6 }],
}

test('a reopened chat gets its log back, paused, and can go on with it', async ($, on) => {
  reopened(on, JSON.stringify(saved))
  await $.session.start(start)
  const said = await alt($)
  expect(said).toContain('idle')
  expect(said).toContain('1 of 3 steps done, now on "Two"')
  expect(said).toContain('0 agents live')
  await $.tool.call({ tool: PLAN, advance: true } as never)
  expect(await alt($)).toContain('2 of 3 steps done, now on "Three"')
})

test('a mod reload does not bring an older log back', async ($, on) => {
  reopened(on, JSON.stringify(saved))
  await $.tool.call({ tool: PLAN, items: steps('Newer', 'Plan') } as never)
  await $.session.start(start)
  expect(await alt($)).toContain('now on "Newer"')
})

for (const [what, text] of [['cut short', '{"sessionId":"s1","plan":[{"con'], ['another chat', JSON.stringify({ ...saved, sessionId: 's2' })], ['odd', '{"sessionId":"s1","plan":[null,{"content":5}],"agents":"x"}']]) {
  test(`a saved log that is ${what} is left alone`, async ($, on) => {
    reopened(on, text!)
    await $.session.start(start)
    const said = await alt($)
    expect(said).toContain('0 agents live')
    expect(said).not.toContain('steps done')
  })
}

test('Mastermind is a brain, and a referee and a judge look the part', async ($, on) => {
  engine(on)
  let n = 0
  on('agent.spawn', () => ({ agentId: `r${++n}`, model: 'claude-haiku-5-5' }) as never)
  const drawn = async () => {
    const ui = await $.ui.mount(PANE)
    const src = (await ui.findAll({ type: 'Svg' })).map((p: any) => String(p.props.source)).join('')
    await ui.unmount()
    return src
  }
  const BRAIN = 'M9 3.2C7.8 1.5', CAP = 'M3 6.2C3.1 2.9', WIG = 'M2.4 13.6c-1.8-.4'
  await $.agent.spawn({ description: 'Adjust the hedge', prompt: 'x', subagentType: 'Explore' } as never)
  const plain = await drawn()
  expect(plain).toContain(BRAIN)
  expect(plain).not.toContain(CAP)
  expect(plain).not.toContain(WIG)
  await $.agent.spawn({ description: 'Referee the print', prompt: 'x', subagentType: 'Explore' } as never)
  await $.agent.spawn({ description: 'Pick a design', prompt: 'x', subagentType: 'design-judge' } as never)
  const dressed = await drawn()
  expect(dressed).toContain(CAP)
  expect(dressed).toContain(WIG)
})

test('the command replies with a summary, even where no pane can open', async ($, on) => {
  engine(on)
  on('ui.open', () => {
    throw new Error('no-surface')
  })
  on('agent.spawn', () => ({ agentId: 'a1', model: 'claude-haiku-5-5' }) as never)
  await $.turn.start({ text: 'go', turnId: 't1' } as never)
  await $.tool.call({ tool: PLAN, items: steps('Look around', 'Fix it') } as never)
  await $.agent.spawn({ description: 'Find the bug', prompt: 'x', subagentType: 'Explore' } as never)
  const reply = (await $.command.run({ command: 'agents-graph', args: '' } as never)) as { text?: string }
  expect(reply.text).toContain('This session: working, 0 of 2 steps done')
  expect(reply.text).toContain('Now: Look around')
  expect(reply.text).toContain('Agents: Find the bug (0:00)')
  expect(reply.text).not.toContain('$')
})

