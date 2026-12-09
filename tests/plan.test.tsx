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

