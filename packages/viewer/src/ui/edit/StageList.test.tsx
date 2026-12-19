// SPDX-License-Identifier: MIT
// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { CommentView, Stage, StepLine } from '../../view-types.js';
import { StageList } from './StageList.js';
import { buildStages } from './stages.js';

afterEach(cleanup);

const at = (sec: number) => new Date(Date.UTC(2026, 10, 2, 10, 0, sec)).toISOString();
const step = (sec: number, id: string, label: string, status: 'running' | 'done' | 'failed' | 'denied', stage?: Stage, detail?: string): StepLine =>
  ({ at: at(sec), id, tool: 'x', label, status, ...(stage ? { stage } : {}), ...(detail ? { detail } : {}) });
const say = (sec: number, text: string, kind: CommentView['kind'] = 'comment'): CommentView => ({ at: at(sec), kind, text });
const summary = (steps: StepLine[], comments: CommentView[] = []) => buildStages(steps, comments).map((s) => [s.id, s.state, s.current, s.rows.length]);

describe('buildStages', () => {
  it('lists the six stages first to last, all waiting, before anything happened', () => {
    expect(summary([])).toEqual([['footage', 'waiting', false, 0], ['timeline', 'waiting', false, 0], ['rough', 'waiting', false, 0], ['narration', 'waiting', false, 0], ['final', 'waiting', false, 0], ['publish', 'waiting', false, 0]]);
  });

  it('puts each step in its stage, a step that names none in the stage going on, and one row per tool call', () => {
    const stages = buildStages([
      step(1, 't1', 'Reading notes.txt', 'done'), // before any stage: the first one
      step(2, 't2', 'Cataloguing your clips', 'running', 'footage'),
      step(9, 't2', 'Clips catalogued', 'done', 'footage'),
      step(10, 't3', 'Writing the timeline', 'done', 'timeline'),
      step(11, 't4', 'Reading summary.md', 'done'),
      step(12, 't5', 'Rendering the rough cut', 'running', 'rough'),
    ], []);
    expect(stages.map((s) => [s.id, s.state, s.current, s.rows.map((r) => (r.kind === 'step' ? r.line.label : ''))])).toEqual([
      ['footage', 'done', false, ['Reading notes.txt', 'Clips catalogued']],
      ['timeline', 'done', false, ['Writing the timeline', 'Reading summary.md']],
      ['rough', 'running', true, ['Rendering the rough cut']],
      ['narration', 'waiting', false, []],
      ['final', 'waiting', false, []],
      ['publish', 'waiting', false, []],
    ]);
  });

  it('puts what Claude said in the stage that was going on when it said it', () => {
    const stages = buildStages(
      [step(2, 't1', 'Clips catalogued', 'done', 'footage'), step(10, 't2', 'Timeline checked', 'done', 'timeline')],
      [say(5, 'Three takes of the intro: the second is the cleanest.'), say(11, 'I assumed the drone shot opens the video.', 'guess')],
    );
    expect(stages[0]!.rows.map((r) => r.kind)).toEqual(['step', 'comment']);
    expect(stages[1]!.rows.map((r) => (r.kind === 'comment' ? r.comment.kind : 'step'))).toEqual(['step', 'guess']);
  });

  it('a stage gone back to is running again, a failed one shows it, and a held-back step changes no state', () => {
    const base = [step(1, 't1', 'Timeline checked', 'done', 'timeline'), step(2, 't2', 'Rough cut rendered', 'done', 'rough')];
    expect(summary([...base, step(3, 't3', 'Writing the timeline', 'running', 'timeline')]).slice(1, 3)).toEqual([['timeline', 'running', true, 2], ['rough', 'done', false, 1]]);
    expect(summary([...base, step(3, 't3', 'Rendering the final video', 'failed', 'final', '✖ no room on the disk')])[4]).toEqual(['final', 'failed', true, 1]);
    expect(summary([...base, step(3, 't3', 'Rendering the final video', 'denied', 'final')])[4]).toEqual(['final', 'waiting', true, 1]);
  });

  it('no stage is current once the turn has ended', () => {
    expect(summary([step(1, 't1', 'Rough cut rendered', 'done', 'rough'), { at: at(2), type: 'turn-end' }]).filter((s) => s[2])).toEqual([]);
  });
});

describe('StageList', () => {
  it('shows every stage in order, each waiting one with what happens in it', () => {
    render(<StageList steps={[]} comments={[]} />);
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Footage — Not started', 'Timeline — Not started', 'Rough cut — Not started', 'Narration — Not started', 'Final video — Not started', 'Thumbnail and forecast — Not started',
    ]);
    expect(screen.getByText('Render at full quality, with captions')).toBeTruthy();
  });

  it('marks the stage going on, shows its steps and what Claude said, and why a step failed', () => {
    const { container } = render(
      <StageList
        steps={[step(1, 't1', 'Clips catalogued', 'done', 'footage'), step(5, 't2', 'Rendering the rough cut', 'failed', 'rough', '✖ c003 is missing')]}
        comments={[say(2, 'The second take of the intro is the cleanest.'), say(6, 'Is c003 on the other drive?', 'question')]}
      />,
    );
    const current = container.querySelector('[aria-current="step"]') as HTMLElement;
    expect(within(current).getByRole('heading').textContent).toBe('Rough cut — Didn’t work');
    expect(within(current).getByText('✖ c003 is missing')).toBeTruthy();
    expect(within(current).getByText('Question for you:')).toBeTruthy();
    expect(screen.getByText('The second take of the intro is the cleanest.')).toBeTruthy();
    expect(container.querySelector('.stage[data-state="done"]')!.textContent).toContain('Footage');
  });

  it('folds a finished stage down to its newest steps', () => {
    const steps = [1, 2, 3, 4, 5].map((k) => step(k, `t${k}`, `Looking at clips ${k}`, 'done', 'footage'));
    render(<StageList steps={[...steps, step(9, 't9', 'Timeline checked', 'done', 'timeline')]} comments={[]} />);
    expect(screen.getByText('2 earlier steps')).toBeTruthy();
  });
});
