// SPDX-License-Identifier: MIT
// Which stage of the edit a tool call moves forward, and what the step is called: the plain table behind the Mirage pane.
// It imports nothing, so the project's own tests can hold it against the hooks' table (packages/hooks/src/policy.ts).
/** The stages, as the pane's contract (../types) names them: a name that differs there fails pane.tsx's type-check. */
type Stage = 'footage' | 'timeline' | 'rough' | 'narration' | 'final' | 'publish'

export const ENGINE = 'mcp__plugin_mirage_engine__'

/** First to last, as the pane lists them: each stage's name, and what happens in it (shown until it has started). */
export const STAGES: readonly [Stage, string, string][] = [
  ['footage', 'Footage', 'Catalogue the clips, listen to them and look at them'],
  ['timeline', 'Timeline', 'Choose the shots, put them in order and check the result'],
  ['rough', 'Rough cut', 'Render the picture with music and on-screen text'],
  ['narration', 'Narration', 'Find room for the words, then fit the voice-over'],
  ['final', 'Final video', 'Render at full quality, with captions'],
  ['publish', 'Thumbnail and forecast', 'Pick a thumbnail and read the cut before it is posted'],
]

/** The engine tools that move a stage forward: the stage, and the step's words while it runs and once it is done. */
export const ENGINE_STEPS: Record<string, [Stage, string, string]> = {
  new_video: ['footage', 'Setting up the video', 'Video set up'],
  ingest: ['footage', 'Cataloguing your clips', 'Clips catalogued'],
  music: ['footage', 'Reading the music', 'Music read'],
  check: ['timeline', 'Checking the timeline', 'Timeline checked'],
  cut: ['rough', 'Rendering the rough cut', 'Rough cut rendered'],
  slots: ['narration', 'Finding room for narration', 'Narration slots found'],
  guide: ['narration', 'Rendering the guide video', 'Guide video rendered'],
  vo: ['narration', 'Fitting your voice-over', 'Voice-over fitted'],
  speak: ['narration', 'Reading the narration aloud', 'Narration read and fitted'],
  render: ['final', 'Rendering the final video', 'Final video rendered'],
  thumbnail: ['publish', 'Picking thumbnail frames', 'Thumbnail frames ready'],
  predict: ['publish', 'Forecasting how the video will do', 'Forecast ready'],
  posted: ['publish', 'Noting where the video is posted', 'Posted video noted'],
}

const SAVES = ['Write', 'Edit', 'MultiEdit']
const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path

/**
 * The step a tool call is, or null when it moves no stage forward: an engine tool's own, a look at a clip's frames or a
 * save of catalog.json (footage), a save of episode.json (the timeline).
 */
export function stepOf(tool: string, input: Record<string, unknown>): [Stage, string, string] | null {
  if (tool.startsWith(ENGINE)) {
    const name = tool.slice(ENGINE.length)
    // With `at` the thumbnail itself is written; without it, candidate frames are picked.
    if (name === 'thumbnail' && typeof input.at === 'number') return ['publish', 'Writing the thumbnail', 'Thumbnail written']
    return ENGINE_STEPS[name] ?? null
  }
  const file = typeof input.file_path === 'string' ? input.file_path : null
  if (file === null) return null
  if (tool === 'Read') return /(^|[\\/])frames[\\/]/.test(file) ? ['footage', 'Looking at clips', 'Looked at clips'] : null
  if (!SAVES.includes(tool)) return null
  const name = baseName(file)
  if (name === 'catalog.json') return ['footage', 'Describing clips', 'Clips described']
  if (name === 'episode.json') return ['timeline', 'Writing the timeline', 'Timeline written']
  return null
}
