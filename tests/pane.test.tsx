import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'agents-graph',
  component: 'Pane',
  requestId: 'agents-graph',
  props: {
    title: 'Agents',
    isFocused: false,
    bodyColumns: 48,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

test('the pane draws the graph on desktop and a list on the terminal', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'agents-graph' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('clock.now', () => ({ value: 1_000_000 }))
  on('clock.every', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'test-session' }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: 'mcp__ccd_turn__update_plan',
    items: [
      { content: 'Look around', status: 'completed' },
      { content: 'Build it', status: 'in_progress' },
    ],
  } as never)

  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const pics = await desk.findAll({ type: 'Svg' })
  expect(pics).toHaveLength(3)
  // The header names the plan's progress in its description for screen readers.
  expect(String(pics[0]?.props.alt ?? '')).toContain('1 of 2 steps done')
  // The pictures carry the new look: the chatter and the mission log.
  expect(String(pics[1]?.props.source ?? '')).toMatch(/team chatter/i)
  expect(String(pics[2]?.props.source ?? '')).toMatch(/mission log/i)
  await desk.unmount()

  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await term.find({ type: 'Text', text: /Build it/ }))?.text).toContain('Build it')
  await term.unmount()
})

test('text that looks like markup never breaks a picture', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'agents-graph' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 1_000_000 }))
  on('clock.every', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'test-session' }))
  // A plan step with markup in it: everything drawn from it must be escaped.
  on('tool.call', () => ({ result: {} }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: 'mcp__ccd_turn__update_plan',
    items: [{ content: 'Check a < b && <tag> "quotes"', status: 'in_progress' }],
  } as never)
  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  for (const pic of await desk.findAll({ type: 'Svg' })) {
    const src = String(pic.props.source ?? '')
    // Every '<' opens a tag, a comment or a closing tag; '&' starts an entity.
    expect(src.match(/<(?![a-zA-Z/!?])/g)).toBeNull()
    expect(src.match(/&(?!amp;|lt;|gt;|quot;|#)/g)).toBeNull()
  }
  await desk.unmount()
})

test('the Comic / Clean switch changes the look', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'agents-graph' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 1_000_000 }))
  on('clock.every', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'test-session' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const comic = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String((await comic.findAll({ type: 'Svg' }))[0]?.props.source ?? '')).toContain('Comic Sans MS')
  await comic.press({ key: 'look-clean' })
  await comic.unmount()

  const clean = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const src = String((await clean.findAll({ type: 'Svg' }))[0]?.props.source ?? '')
  expect(src).toContain('Open Sans')
  expect(src).not.toContain('Comic Sans MS')
  await clean.unmount()
})

test('Light stays light on a dark system, and the pick is saved for every session', async ($, on) => {
  const written: string[] = []
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'agents-graph' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 1_000_000 }))
  on('clock.every', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'test-session' }))
  on('env.get', () => ({ value: 'C:/Users/test' }))
  on('fs.write', (_, e) => {
    written.push(JSON.stringify(e))
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const source = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const src = String((await ui.findAll({ type: 'Svg' }))[0]?.props.source ?? '')
    await ui.unmount()
    return src
  }
  expect(await source()).toContain('prefers-color-scheme:dark')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tone-light' })
  await ui.unmount()
  const light = await source()
  expect(light).toContain('@media not all')
  expect(light).not.toContain('prefers-color-scheme')
  expect(written.some(w => w.includes('prefs.json') && w.includes('light'))).toBe(true)
})

test('other sessions are drawn as a list, open by number, fold away, and fit the pane', async ($, on) => {
  const now = 1_000_000
  const other = { sessionId: 'o1', title: 'Landing page', plan: [{ content: 'Draft', status: 'completed' }, { content: 'Ship', status: 'pending' }], agents: [], skills: [], context: 1000, contextPercent: 1, waitingAt: 10, activity: '', turnAt: 0, updatedAt: now }
  on('clock.now', () => ({ value: now }))
  on('env.get', () => ({ value: 'C:/Users/test' }))
  on('fs.write', () => ({ value: undefined }))
  on('state.get', { plugin: 'agents-graph', key: 'others' }, () => ({ value: { value: { shape: 'others-1', value: [other] }, version: 1 } }) as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const svgs = async () => (await ui.findAll({ type: 'Svg' })).map(p => Number(p.props.width))
  const before = (await svgs()).length
  const drawn = async () => (await ui.findAll({ type: 'Svg' })).map(p => String(p.props.source)).join('')
  expect(await drawn()).toContain('LANDING PAGE')
  expect((await ui.find({ type: 'Button', key: 'b-o1' }))?.text).toBe('1')
  await ui.press({ key: 'b-o1' })
  const widths = await svgs()
  expect(widths).toHaveLength(before + 2)
  expect(new Set(widths).size).toBe(1)
  await ui.press({ key: 'b-o1' })
  await ui.press({ key: 'others' })
  expect(await ui.find({ type: 'Button', key: 'b-o1' })).toBeUndefined()
  expect((await ui.find({ type: 'Button', key: 'others' }))?.text).toContain('Show other sessions')
  expect(await drawn()).not.toContain('LANDING PAGE')
  expect(await svgs()).toHaveLength(before)
  await ui.unmount()
})

for (const [isMetered, word] of [[false, 'no dollars on a subscription, even before its limits are known'], [true, 'the cost where each request is billed']] as const) {
  test(`the pane shows ${word}`, async ($, on) => {
    const held = (key: string, value: unknown) => on('state.get', { plugin: 'agents-graph', key } as never, () => ({ value: { value, version: 1 } }) as never)
    on('clock.now', () => ({ value: 1_000_000 }))
    held('cost', 49.75)
    held('model', 'claude-opus-5-5')
    held('isMetered', isMetered)
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const drawn = (await ui.findAll({ type: 'Svg' })).map(p => String(p.props.source)).join('')
    await ui.unmount()
    expect(/>[^<]*\$\d/.test(drawn)).toBe(isMetered)
  })
}

test('each agent shows a heartbeat that fits its state, and its cups', async ($, on) => {
  const now = 10_000_000
  const agent = (id: string, x: object) => ({ id, description: id, type: 'Explore', status: 'running', startedAt: now - 600_000, activeAt: now, model: 'claude-haiku-5-5', ...x })
  let crew: object[] = []
  on('clock.now', () => ({ value: now }))
  on('state.get', { plugin: 'agents-graph', key: 'agents' } as never, () => ({ value: { value: { shape: 'agents-1', value: crew }, version: 1 } }) as never)
  const draw = async (...list: object[]) => {
    crew = list
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const src = (await ui.findAll({ type: 'Svg' })).map(p => String(p.props.source)).join('')
    await ui.unmount()
    return { pulse: (src.match(/class="pulse-\w+"/g) ?? []).join(), cups: (src.match(/class="cup"/g) ?? []).length, src }
  }
  expect(await draw(agent('a', { busy: 1, lastTool: 'Read', tokens: 30_000 }))).toMatchObject({ pulse: 'class="pulse-busy"', cups: 1 })
  expect(await draw(agent('b', { tokens: 90_000 }))).toMatchObject({ pulse: 'class="pulse-calm"', cups: 3 })
  expect(await draw(agent('c', { activeAt: now - 300_000 }))).toMatchObject({ pulse: 'class="pulse-flat"', cups: 0 })
  const done = await draw(agent('d', { status: 'completed', endedAt: now, tokens: 900_000 }))
  expect(done).toMatchObject({ pulse: '', cups: 1 })
  expect(done.src).toContain('×23')
})

