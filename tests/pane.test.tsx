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
  // The header, the chatter and the mission log are one picture, with no gap between them.
  expect(pics).toHaveLength(1)
  // It names the plan's progress in its description for screen readers.
  expect(String(pics[0]?.props.alt ?? '')).toContain('1 of 2 steps done')
  const src = String(pics[0]?.props.source ?? '')
  expect(src).toMatch(/team chatter/i)
  expect(src).toMatch(/mission log/i)
  expect(src.search(/team chatter/i)).toBeLessThan(src.search(/mission log/i))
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


test('Team chatter keeps its height while talk comes in, and fits again once quiet', async ($, on) => {
  let now = 50_000_000
  let talks: object[] = []
  on('clock.now', () => ({ value: now }))
  on('state.get', { plugin: 'agents-graph', key: 'talks' } as never, () => ({ value: { value: { shape: 'talks-1', value: talks }, version: 1 } }) as never)
  const say = (id: string, text: string) => ({ id, kind: 'report', from: 'a', to: 'main', text, at: now })
  const height = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const pic = (await ui.findAll({ type: 'Svg' })).find(p => String(p.props.alt).includes('→'))
    await ui.unmount()
    return Number(/^<svg[^>]* height="([\d.]+)"/.exec(String(pic?.props.source))?.[1])
  }
  const long = 'A long report that runs on and on about everything the agent read and found, line after line, so that its bubble needs several lines.'
  talks = [1, 2, 3, 4, 5, 6].map(i => say(`t${i}`, i === 1 ? long : 'Done.'))
  const tall = await height()
  now += 2_000
  talks = [...talks.slice(1), say('t7', 'Done.')]
  expect(await height()).toBe(tall)
  now += 31_000
  expect(await height()).toBeLessThan(tall)
})

test("a working agent's card keeps its height as its text changes, and fits again once done", async ($, on) => {
  const now = 60_000_000
  let crew: object[] = []
  on('clock.now', () => ({ value: now }))
  on('state.get', { plugin: 'agents-graph', key: 'agents' } as never, () => ({ value: { value: { shape: 'agents-1', value: crew }, version: 1 } }) as never)
  const agent = (summary: string, x: object = {}) => ({ id: 'k', description: 'Keep still', type: 'Explore', status: 'running', startedAt: now - 60_000, activeAt: now, model: 'claude-haiku-5-5', summary, ...x })
  const height = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const pic = (await ui.findAll({ type: 'Svg' })).find(p => String(p.props.alt).includes('Plan, subagents'))
    await ui.unmount()
    return Number(/^<svg[^>]* height="([\d.]+)"/.exec(String(pic?.props.source))?.[1])
  }
  crew = [agent('Reading every file in the folder one at a time and noting what each of them is for, before writing it all up.')]
  const tall = await height()
  crew = [agent('Reading.')]
  expect(await height()).toBe(tall)
  crew = [agent('Reading.', { status: 'completed', endedAt: now })]
  expect(await height()).toBeLessThan(tall)
})

test('a heartbeat stands taller with more effort, and races when the agent makes many calls', async ($, on) => {
  const now = 70_000_000
  let crew: object[] = []
  on('clock.now', () => ({ value: now }))
  on('state.get', { plugin: 'agents-graph', key: 'agents' } as never, () => ({ value: { value: { shape: 'agents-1', value: crew }, version: 1 } }) as never)
  const beat = async (effort: string, calls: number) => {
    crew = [{ id: 'h', description: 'Pace', type: 'Explore', status: 'running', startedAt: now - 120_000, activeAt: now, model: 'claude-haiku-5-5', busy: 1, lastTool: 'Read', effort, calledAt: Array.from({ length: calls }, (_, i) => now - i * 2_000) }]
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const src = (await ui.findAll({ type: 'Svg' })).map(p => String(p.props.source)).join('')
    await ui.unmount()
    const trace = /class="pulse-busy" d="([^"]+)"/.exec(src)?.[1] ?? ''
    const ys = [...trace.matchAll(/L[\d.]+ ([\d.]+)/g)].map(m => Number(m[1]))
    return { height: Math.max(...ys) - Math.min(...ys), ms: Number(/ag-sweep-[\d-]+ (\d+)ms/.exec(src)?.[1]) }
  }
  const calm = await beat('low', 2)
  const hard = await beat('max', 25)
  expect(hard.height).toBeGreaterThan(calm.height)
  expect(hard.ms).toBeLessThan(calm.ms)
})

test('a note Claude saves to its memory shows in the pane, with its kind and description', async ($, on) => {
  const path = 'C:\\Users\\someone\\.claude\\projects\\C--code-app\\memory\\tabs-not-spaces.md'
  const note = '---\nname: tabs-not-spaces\ndescription: The user wants tabs, never spaces\nmetadata:\n  type: feedback\n---\n\nUse tabs.'
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'agents-graph' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('clock.now', () => ({ value: 2_000_000 }))
  on('clock.every', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'test-session' }))
  on('fs.exists', (_, e) => ({ value: !String((e as { path?: string }).path ?? '').endsWith('tabs-not-spaces.md') }) as never)
  on('fs.read', (_, e) => ({ value: String((e as { path?: string }).path ?? '').endsWith('tabs-not-spaces.md') ? note : '' }) as never)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // The index of the notes is not a note itself.
  await $.tool.call({ tool: 'Write', file_path: path.replace('tabs-not-spaces', 'MEMORY'), content: '- [Tabs](tabs-not-spaces.md)' } as never)
  await $.tool.call({ tool: 'Write', file_path: path, content: note } as never)

  const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const pic = (await desk.findAll({ type: 'Svg' }))[0]
  const src = String(pic?.props.source ?? '')
  expect(src).toMatch(/next blockbuster film's scenario/i)
  expect(src).toContain('The user wants tabs, never spaces')
  expect(src).toMatch(/how to work/i)
  expect(src).toContain('(1 this chat')
  expect(String(pic?.props.alt ?? '')).toContain('Saved: The user wants tabs, never spaces')
  await desk.unmount()
})

test('On set lists the files changed and Bloopers what failed, side by side; alone, either takes the full width', async ($, on) => {
  let src = ''
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'agents-graph' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 3_000_000 }))
  on('clock.every', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'test-session' }))
  on('fs.exists', () => ({ value: false }) as never)
  on('tool.call', (_, e) => {
    const call = e as unknown as { tool: string; command?: string }
    if (call.tool === 'Bash' && call.command === 'npm test') return { result: {}, text: 'Exit code 1\n3 tests failed in hud.test.ts', isError: true } as never
    if (call.tool === 'Bash') return { deny: "The user doesn't want to proceed with this tool use." } as never
    return { result: {} }
  })
  const draw = async () => {
    const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
    src = (await desk.findAll({ type: 'Svg' })).map(p => String(p.props.source)).join('')
    await desk.unmount()
  }

  await $.session.start({ cwd: 'C:\\code\\app', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Write', file_path: 'C:\\code\\app\\src\\ui\\hud.ts', content: 'x' } as never)
  await $.tool.call({ tool: 'Edit', file_path: 'C:\\code\\app\\src\\ui\\hud.ts', old_string: 'x', new_string: 'y' } as never)
  await draw()
  // Alone: the full width, with the folder beside the name.
  expect(src).toMatch(/on set/i)
  expect(src).toContain('(1 file, 1 new)')
  expect(src).toContain('hud.ts')
  expect(src).toContain('src/ui/')
  expect(src).toContain('×2')
  expect(src).not.toMatch(/bloopers/i)

  await $.tool.call({ tool: 'Bash', command: 'npm test', description: 'Run the tests' } as never)
  await $.tool.call({ tool: 'Bash', command: 'git push --force', description: 'Force push' } as never)
  await draw()
  // Together: one row, each half its own panel.
  expect(src).toMatch(/bloopers/i)
  expect(src).toContain('(2)')
  expect(src).toContain('Exit code 1: 3 tests')
  expect(src).toContain('hud.test.ts')
  expect(src).toContain('You said no')
  expect(src).toMatch(/flop/i)
  expect(src).toMatch(/cut!/i)
})

test('milestones from Claude, from a release and from the command show in the Shooting schedule, kept per project', async ($, on) => {
  const disk = new Map<string, string>()
  const pathOf = (e: unknown) => String((e as { path?: string }).path ?? '')
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'agents-graph' } }))
  on('tool.register', () => ({ value: { tool: 'mcp__agents-graph__milestone' } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('clock.now', () => ({ value: 4_000_000 }))
  on('clock.every', () => ({ value: undefined }))
  on('session.id', () => ({ value: 'test-session' }))
  on('env.get', (_, e) => ({ value: (e as { name?: string }).name === 'HOME' ? '/home/someone' : undefined }) as never)
  on('fs.exists', (_, e) => ({ value: disk.has(pathOf(e)) }) as never)
  on('fs.read', (_, e) => ({ value: disk.get(pathOf(e)) ?? '' }) as never)
  on('fs.write', (_, e) => (disk.set(pathOf(e), String((e as { text?: string; content?: string }).text ?? (e as { content?: string }).content ?? '')), { value: undefined }) as never)
  on('tool.call', () => ({ result: {} }))
  const draw = async () => {
    const desk = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const src = (await desk.findAll({ type: 'Svg' })).map(p => String(p.props.source)).join('')
    await desk.unmount()
    return src
  }

  // A worktree's schedule is its main project's.
  await $.session.start({ cwd: '/code/app/.claude/worktrees/feat-1', surface: 'desktop', isInteractive: true })
  expect(await draw()).not.toMatch(/shooting schedule/i)

  const said = await $.tool.call({ tool: 'mcp__agents-graph__milestone', title: 'Pictures get no fixed height', why: 'The app draws them narrower than asked.', kind: 'decision' } as never)
  expect(JSON.stringify(said)).toContain('Recorded milestone 1 for app')
  await $.tool.call({ tool: 'Bash', command: 'gh release create v0.2.0 --title "Shooting schedule"', description: 'Release' } as never)
  const typed = await $.command.run({ command: 'agents-graph', args: 'milestone Private by default - Nothing gets published' } as never)
  expect(JSON.stringify(typed)).toContain('Milestone 3 recorded')

  const src = await draw()
  expect(src).toMatch(/shooting schedule/i)
  expect(src).toContain('(3)')
  expect(src).toContain('Pictures get no fixed height')
  expect(src).toContain('The app draws them narrower than asked.')
  expect(src).toContain('v0.2.0')
  expect(src).toMatch(/premiere/i)
  expect(src).toMatch(/director&#39;s call|director's call/i)
  expect(src).toContain('Private by default')
  expect(src).toContain('Nothing gets published')

  // Kept in one private file per project, outside the project folder.
  const files = [...disk.keys()].filter(k => k.replace(/\\/g, '/').includes('/mods-data/agents-graph/projects/'))
  expect(files.map(k => k.replace(/\\/g, '/').split('/').pop())).toEqual(['-code-app.json'])
  expect(files[0]!.replace(/\\/g, '/')).toContain('/home/someone/.claude/')
  expect(JSON.parse(disk.get(files[0]!)!).milestones.length).toBe(3)
})
