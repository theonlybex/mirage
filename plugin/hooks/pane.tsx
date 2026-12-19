// SPDX-License-Identifier: MIT
// The Mirage pane: a window beside the chat, inside Claude Code, that shows the edit as six stages from the first at the
// top to the last at the bottom, each with how far it has got, what Claude did in it and what Claude said about it.
//
// It needs no file and no server: it hears Claude's own tool calls as they start and end. A call to one of Mirage's
// engine tools (or a save of the timeline, a look at a clip's frames) moves a stage forward; a call to the `log` tool is
// Claude's comment on the stage going on. The pane opens by itself at the first such step, and `/mirage-progress` opens
// it again.
import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Comment, Edit, Stage, Step } from '../types'
import { ENGINE, STAGES, stepOf } from './steps'

const PANE = 'mirage-progress'
const TITLE = 'Mirage'
/** The newest rows kept: an edit with rounds of notes can run to hundreds of steps. */
const KEPT = 300
/** A stage that isn't the one going on shows its newest rows; the one going on shows more. */
const SHOWN = 3
const SHOWN_CURRENT = 8

const EMPTY: Edit = { video: null, rows: [] }
// Change the tag when an Edit's fields change: it declines what an earlier version stored, which outlives a reload.
const edit = atom({ plugin: 'mirage', key: 'edit' } as const, EMPTY, { shape: 'edit-1' })

/** The stage going on: the newest row's, the first stage before anything happened. */
const stageNow = (e: Edit): Stage => e.rows.at(-1)?.stage ?? 'footage'
const keep = (rows: Edit['rows']) => rows.slice(-KEPT)
const KINDS: readonly Comment['kind'][] = ['comment', 'guess', 'question', 'concern']
const KIND_WORDS: Record<Comment['kind'], string> = { comment: '', guess: 'Guess: ', question: 'Question for you: ', concern: 'Concern: ' }

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: PANE, description: 'Show how the Mirage edit is going, stage by stage, beside the chat' })

    return next(e)
  })

  on('command.run', { command: PANE }, async $ => {
    const { isPlaced } = await $.ui.open({ id: PANE, title: TITLE })

    return { text: isPlaced ? 'The Mirage pane is open.' : "This window can't show a pane beside the chat." }
  })

  on('tool.call', async ($, e, next) => {
    const tool = String(e.tool)
    const input = e as unknown as Record<string, unknown>
    const video = tool.startsWith(ENGINE) && typeof input.video === 'number' ? input.video : null

    // What Claude says about the edit, beside the stage going on.
    if (tool === `${ENGINE}log`) {
      const kind = KINDS.find(k => k === input.kind)
      const text = typeof input.text === 'string' ? input.text.trim() : ''
      if (kind && text) await update($, edit, was => ({ video: video ?? was.video, rows: keep([...was.rows, { is: 'comment', stage: stageNow(was), kind, text }]) }))

      return next(e)
    }

    const step = stepOf(tool, input)
    if (step === null) return next(e)
    const [stage, running, done] = step
    const id = e.tool_use_id
    const row = (label: string, status: Step['status']) => ({ is: 'step' as const, id, stage, label, status })
    // Another video's edit starts the list afresh: the pane shows one video, the one Claude is on.
    await update($, edit, was => {
      const other = video !== null && was.video !== null && video !== was.video
      return { video: video ?? was.video, rows: keep([...(other ? [] : was.rows), row(running, 'running')]) }
    })
    void $.ui.open({ id: PANE, title: TITLE })
    const settle = (ok: boolean) => update($, edit, was => ({ ...was, rows: was.rows.map(r => (r.is === 'step' && r.id === id ? row(ok ? done : running, ok ? 'done' : 'failed') : r)) }))
    try {
      const ran = await next(e)
      await settle(ran.deny === undefined && ran.isError !== true)

      return ran
    } catch (error) {
      await settle(false)
      throw error
    }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Progress } = $.ui.resolve(e)
    const { video, rows } = await read($, edit)
    const now = rows.length ? stageNow({ video, rows }) : null

    return (
      <Box flexDirection="column" gap={1}>
        <Text dimColor>{video === null ? 'The edit, from first stage to last' : `Video ${video}, from first stage to last`}</Text>
        {STAGES.map(([id, name, about], i) => {
          const mine = rows.filter(r => r.stage === id)
          const last = mine.filter(r => r.is === 'step').at(-1)
          const state = last?.is === 'step' ? last.status : 'waiting'
          const mark = state === 'done' ? '✓' : state === 'failed' ? '✖' : state === 'running' ? '●' : '○'
          const shown = mine.slice(-(id === now ? SHOWN_CURRENT : SHOWN))
          const earlier = mine.length - shown.length

          return (
            <Box flexDirection="column">
              <Text bold dimColor={state === 'waiting'} color={state === 'failed' ? 'error' : state === 'waiting' ? undefined : 'success'}>
                {mark} {i + 1}. {name}
              </Text>
              <Box flexDirection="column" paddingLeft={3}>
                {mine.length === 0 && <Text dimColor>{about}</Text>}
                {earlier > 0 && <Text dimColor>{earlier} earlier</Text>}
                {shown.map(r =>
                  r.is === 'comment' ? (
                    <Text italic>
                      {KIND_WORDS[r.kind]}
                      {r.text}
                    </Text>
                  ) : r.status === 'running' ? (
                    <Progress label={r.label} />
                  ) : (
                    <Text dimColor={r.status === 'done'} color={r.status === 'failed' ? 'error' : undefined}>
                      {r.status === 'failed' ? `${r.label}: didn’t work` : r.label}
                    </Text>
                  ),
                )}
              </Box>
            </Box>
          )
        })}
      </Box>
    )
  })
}
