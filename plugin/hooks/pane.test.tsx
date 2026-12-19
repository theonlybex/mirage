// SPDX-License-Identifier: MIT
import { expect, test } from 'claude-code/testing'

const E = 'mcp__plugin_mirage_engine__'
const PANE = {
  plugin: 'mirage',
  component: 'Pane',
  requestId: 'mirage-progress',
  props: { title: 'Mirage', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const

test('before anything happened the pane lists the six stages, first to last', async $ => {
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    for (const name of ['○ 1. Footage', '○ 2. Timeline', '○ 3. Rough cut', '○ 4. Narration', '○ 5. Final video', '○ 6. Thumbnail and forecast']) {
      expect((await ui.find({ type: 'Text', text: name }))?.text).toBe(name)
    }
    expect(await ui.find({ type: 'Text', text: 'Render at full quality, with captions' })).toBeDefined()
    await ui.unmount()
  }
})

test('the pane opens at the first step, fills each stage as tools run, and shows what Claude said beside its stage', async ($, on) => {
  const opened: string[] = []
  on('ui.open', (_, e) => {
    opened.push(e.id)
    return { value: { isPlaced: true } }
  })
  // Stands for the engine: the rough cut fails, everything else works.
  on('tool.call', (_, e) => (String(e.tool) === `${E}cut` ? { result: {}, isError: true } : { result: {} }))

  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(opened).toEqual([])
  await $.tool.call({ tool: `${E}ingest`, folder: '/clips' })
  expect(opened).toEqual(['mirage-progress'])
  await $.tool.call({ tool: `${E}log`, video: 2, kind: 'comment', text: '14 clips. The failed first test opens the video.' })
  await $.tool.call({ tool: 'Write', file_path: '/p/episodes/2/episode.json', content: '{}' })
  await $.tool.call({ tool: `${E}check`, video: 2 })
  await $.tool.call({ tool: `${E}log`, video: 2, kind: 'question', text: 'Should the price be on screen?' })
  await $.tool.call({ tool: `${E}cut`, video: 2 })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const has = async (text: string) => expect((await ui.find({ type: 'Text', text }))?.text, text).toBe(text)
    await has('Video 2, from first stage to last')
    await has('✓ 1. Footage')
    await has('Clips catalogued')
    await has('14 clips. The failed first test opens the video.')
    await has('✓ 2. Timeline')
    await has('Timeline written')
    await has('Timeline checked')
    await has('Question for you: Should the price be on screen?')
    await has('✖ 3. Rough cut')
    await has('Rendering the rough cut: didn’t work')
    await has('○ 4. Narration')
    await ui.unmount()
  }
})

test('a step that is still running shows as going on', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  let finish: () => void = () => {}
  // Stands for the engine: the render has started and has not ended.
  const started = new Promise<void>(begun => {
    on('tool.call', () => {
      begun()
      return new Promise(done => (finish = () => done({ result: {} })))
    })
  })
  const running = $.tool.call({ tool: `${E}render`, video: 1 })
  await started
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: '● 5. Final video' }))?.text).toBe('● 5. Final video')
  expect(await ui.find({ text: 'Rendering the final video' })).toBeDefined()
  await ui.unmount()
  finish()
  await running
})

test('an edit kept by an earlier version of the pane is declined, not drawn wrong', async ($, on) => {
  on('state.get', () => ({ value: { value: { rows: 'old' }, version: 1 } }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: '○ 1. Footage' }))?.text).toBe('○ 1. Footage')
  await ui.unmount()
})

test('the Timeline tab lists the video’s shots top down, first at the top, each with what goes with it', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('tool.call', () => ({ result: {} }))
  const episode = {
    title: 'Lamp',
    output: { fps: 30 },
    items: [
      { id: 'i1', beat: 'cold-open', clip: 'c001', src: { in: 0, out: 10 } },
      { id: 'i2', beat: 'title', card: { style: 'title', text: 'THE LAMP', sec: 2 } },
      { id: 'i3', beat: 'montage', clip: 'c002', src: { in: 20, out: 60 }, speed: 4, quiet: true },
    ],
    overlays: [{ kind: 'callout', text: 'It works', start: 1, end: 3 }],
    music: [{ track: 'calm', start: 12, end: 22 }],
    slots: [{ id: 's1', start: 0.5, end: 4, maxWords: 10, line: 'This lamp has been dead for a year.' }],
  }
  const catalog = { clips: [{ id: 'c001', notes: 'The lamp on the bench, switched on: nothing happens.' }] }
  on('fs.read', (_, e) => {
    if (e.path.endsWith('episodes/3/episode.json')) return { value: JSON.stringify(episode) }
    if (e.path.endsWith('catalog.json')) return { value: JSON.stringify(catalog) }
    throw new Error('no such file')
  })
  await $.tool.call({ tool: `${E}check`, video: 3 })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: '✓ 2. Timeline' })).toBeDefined()
    await ui.press({ key: 'tab-timeline' })
    const has = async (text: string) => expect((await ui.find({ type: 'Text', text }))?.text, text).toBe(text)
    await has('Lamp · 0:22 long · 3 shots, first at the top')
    await has('0:00–0:10 cold-open')
    await has('c001 — The lamp on the bench, switched on: nothing happens.')
    await has('Text 0:01: It works')
    await has('Says 0:01: This lamp has been dead for a year.')
    await has('0:10–0:12 title')
    await has('Card: THE LAMP')
    await has('0:12–0:22 montage')
    await has('4× speed · no sound')
    await has('Music 0:12: calm')
    expect(await ui.find({ type: 'Text', text: '✓ 2. Timeline' })).toBeUndefined()
    await ui.press({ key: 'tab-progress' })
    expect(await ui.find({ type: 'Text', text: '✓ 2. Timeline' })).toBeDefined()
    await ui.unmount()
  }
})

test('the Timeline tab says so when there is no video or no timeline yet, and a half-written file draws nothing wrong', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('tool.call', () => ({ result: {} }))
  on('fs.read', () => ({ value: '{"items": [{"id": "i1", "be' }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-timeline' })
  expect(await ui.find({ type: 'Text', text: 'No video yet. The timeline shows here once Claude starts one.' })).toBeDefined()
  await $.tool.call({ tool: `${E}ingest`, video: 1, folder: '/clips' })
  expect(await ui.find({ type: 'Text', text: 'Video 1 has no timeline yet. It shows here once Claude writes it.' })).toBeDefined()
  await ui.press({ key: 'tab-progress' })
  await ui.unmount()
})
