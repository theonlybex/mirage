// SPDX-License-Identifier: MIT
// What the Mirage pane keeps for a session: the edit it has seen so far, and the tab it shows.

/** The stages a video goes through, first to last: the pane shows them top to bottom. */
export type Stage = 'footage' | 'timeline' | 'rough' | 'narration' | 'final' | 'publish'

/** One step of the edit: a tool call that moves a stage forward, and how it went. */
export type Step = { id: string; stage: Stage; label: string; status: 'running' | 'done' | 'failed' }

/** What Claude said about the edit, beside the stage that was going on when it said it. */
export type Comment = { stage: Stage; kind: 'comment' | 'guess' | 'question' | 'concern'; text: string }

/** The edit as the pane draws it: the video Claude is on, and its steps and comments in the order they happened. */
export type Edit = { video: number | null; rows: ((Step & { is: 'step' }) | (Comment & { is: 'comment' }))[] }

/** The pane's tabs: how the edit is going, and the video's timeline read top down. */
export type Tab = 'progress' | 'timeline'

declare module 'claude-code' {
  interface PluginState {
    mirage: { edit: Shaped<Edit>; tab: Tab }
  }
}
