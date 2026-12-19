// SPDX-License-Identifier: MIT
// The edit as stages, first to last: which stage each step and comment belongs to, and how far each stage has got.
import type { CommentView, Stage, StepLine } from '../../view-types.js';

type ToolLine = Extract<StepLine, { id: string }>;
export type StageRow = { kind: 'step'; key: string; at: string; line: ToolLine } | { kind: 'comment'; key: string; at: string; comment: CommentView };
export type StageState = 'waiting' | 'running' | 'done' | 'failed';
export type StageView = {
  id: Stage;
  title: string;
  /** What happens in the stage, shown until it has something of its own to show. */
  about: string;
  state: StageState;
  /** The stage Claude is in now: the one its newest step belongs to, while its turn is going. */
  current: boolean;
  rows: StageRow[];
};

export const STAGE_TEXT: Record<Stage, [title: string, about: string]> = {
  footage: ['Footage', 'Catalogue the clips, listen to them and look at them'],
  timeline: ['Timeline', 'Choose the shots, put them in order and check the result'],
  rough: ['Rough cut', 'Render the picture with music and on-screen text'],
  narration: ['Narration', 'Find room for the words, then fit the voice-over'],
  final: ['Final video', 'Render at full quality, with captions'],
  publish: ['Thumbnail and forecast', 'Pick a thumbnail and read the cut before it is posted'],
};

/** First to last: the order the record above is written in. */
const STAGES = Object.keys(STAGE_TEXT) as Stage[];

const time = (iso: string) => Date.parse(iso) || 0;

/**
 * The stages of an edit, each with its steps and comments in the order they happened.
 *
 * A tool call writes a `running` line and then its outcome under the same id: each id is one row, where it started,
 * showing its newest line. A step that names a stage starts or continues that stage; a step that names none (reading a
 * file) and every comment belong to the stage going on at that moment, the first stage before any has started. A
 * stage's state is its newest step's that names it: so a stage gone back to (a round of notes) is running again, and
 * one whose last try failed shows it. `current` marks the newest row's stage unless the turn has ended.
 */
export function buildStages(steps: readonly StepLine[], comments: readonly CommentView[]): StageView[] {
  const rows: Extract<StageRow, { kind: 'step' }>[] = [];
  const byId = new Map<string, number>();
  steps.forEach((s, i) => {
    if ('type' in s) return;
    const at = s.id ? byId.get(s.id) : undefined;
    if (at !== undefined) rows[at] = { ...rows[at]!, line: { ...s, stage: s.stage ?? rows[at]!.line.stage } };
    else {
      if (s.id) byId.set(s.id, rows.length);
      rows.push({ kind: 'step', key: s.id ? `step:${s.id}` : `line:${i}`, at: s.at, line: s });
    }
  });
  const all: StageRow[] = [...rows, ...comments.map((c, i): StageRow => ({ kind: 'comment', key: `comment:${i}:${c.at}`, at: c.at, comment: c }))];
  // Stable: a comment written in the same millisecond as a step stays after it.
  all.sort((a, b) => time(a.at) - time(b.at));

  const views = new Map<Stage, StageView>(STAGES.map((id) => [id, { id, title: STAGE_TEXT[id][0], about: STAGE_TEXT[id][1], state: 'waiting', current: false, rows: [] }]));
  let now: Stage = STAGES[0]!;
  for (const row of all) {
    const step = row.kind === 'step' && row.line.stage ? row.line : null;
    if (step) now = step.stage!;
    const view = views.get(now)!;
    view.rows.push(row);
    // A step held back (paused, or stopped) changed nothing: the stage is where it was.
    if (step && step.status !== 'denied') view.state = step.status;
  }
  const last = steps.at(-1);
  if (all.length && last && !('type' in last)) views.get(now)!.current = true;
  return [...views.values()];
}
