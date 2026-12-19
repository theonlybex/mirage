// SPDX-License-Identifier: MIT
import { z } from 'zod';
import { strictObject } from './strict.js';

/** The stages a video goes through, first to last: the viewer shows them top to bottom. */
export const STAGES = ['footage', 'timeline', 'rough', 'narration', 'final', 'publish'] as const;
export type Stage = (typeof STAGES)[number];

/** One line of a session's steps.jsonl: a tool call and how it went, or the end of a turn. */
export const StepLineSchema = z.union([
  strictObject({
    at: z.string(),
    /** The tool_use_id. */
    id: z.string(),
    tool: z.string(),
    label: z.string(),
    status: z.enum(['running', 'done', 'failed', 'denied']),
    detail: z.string().optional(),
    /** The stage this step moves forward; absent for a step that belongs to whatever stage is going on (reading a file). */
    stage: z.enum(STAGES).optional(),
  }),
  strictObject({ at: z.string(), type: z.literal('turn-end') }),
]);
export type StepLine = z.infer<typeof StepLineSchema>;

/** progress.json of a session: the long command that is running now. */
export const ProgressSchema = strictObject({
  command: z.string(),
  fraction: z.number().min(0).max(1),
  startedAt: z.string(),
  updatedAt: z.string(),
});
export type Progress = z.infer<typeof ProgressSchema>;

/** One line of a session's log.jsonl: what Claude said about its work, guessed, asked, worried about, or did with a note. */
export const LogEntrySchema = strictObject({
  at: z.string(),
  kind: z.enum(['comment', 'guess', 'question', 'concern', 'warning', 'note-status']),
  text: z.string(),
  noteId: z.string().optional(),
  status: z.enum(['done', 'done-differently', 'could-not']).optional(),
});
export type LogEntry = z.infer<typeof LogEntrySchema>;

/**
 * `episodes/<n>/control.json`: the user's pause and stop for one video. All off by default. What the person said while
 * paused is a file of its own (`correction.txt`); a control.json written before that still has a `correction` key, which
 * is dropped on reading.
 */
export const ControlSchema = z.preprocess(
  (v) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v) || !('correction' in v)) return v;
    const { correction: _old, ...rest } = v as Record<string, unknown>;
    return rest;
  },
  strictObject({
    version: z.literal(1),
    paused: z.boolean(),
    pauseNow: z.boolean(),
    stop: strictObject({ at: z.string() }).nullable(),
    updatedAt: z.string(),
  }),
);
export type Control = z.infer<typeof ControlSchema>;

/** `<project>/.mirage/sessions/<sessionId>.json`: which video a Claude session is working on. */
export const SessionStateSchema = strictObject({
  video: z.number().int().positive().nullable(),
  overnight: strictObject({ videos: z.array(z.number().int().positive()), startedAt: z.string() }).nullable(),
  awakePid: z.number().int().nullable(),
});
export type SessionState = z.infer<typeof SessionStateSchema>;

/** What a Claude session id looks like (letters, digits, dots, dashes and underscores; no `..`). */
export const SESSION_ID_PATTERN = /^(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * `<project>/.mirage/claude/<pid>.json`: the session the Claude Code process `<pid>` is running, written by the hooks on
 * every event. The engine, started by the same process, reads it to know its session.
 */
export const ClaudeProcessSchema = strictObject({
  sessionId: z.string().regex(SESSION_ID_PATTERN),
  updatedAt: z.string(),
});
export type ClaudeProcess = z.infer<typeof ClaudeProcessSchema>;
