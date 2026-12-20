// @vitest-environment jsdom
// SPDX-License-Identifier: MIT
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Control, Progress, StepLine } from '../../view-types.js';
import { RunBar, runState } from './RunBar.js';

const now = Date.parse('2026-11-02T12:00:00Z');
const ago = (s: number) => new Date(now - s * 1000).toISOString();
const control = (over: Partial<Control> = {}): Control => ({ version: 1, paused: false, updatedAt: ago(0), ...over });
const running: StepLine = { at: ago(10), id: 'r1', tool: 'mcp__mirage__cut', label: 'Rendering the rough cut', status: 'running' };
const done: StepLine = { at: ago(20), id: 'd1', tool: 'mcp__mirage__check', label: 'Timeline checked', status: 'done' };
const progress: Progress = { command: 'cut', fraction: 0.5, startedAt: ago(150), updatedAt: ago(1) };

afterEach(cleanup);

const setup = (o: { control?: Control; steps?: StepLine[]; progress?: Progress | null }) => {
  const post = vi.fn(async () => ({}));
  render(<RunBar video={1} control={o.control ?? control()} steps={o.steps ?? [done, running]} progress={o.progress ?? null} now={now} post={post} />);
  return post;
};

describe('runState', () => {
  it('reads Working, Pausing, Paused and Idle from control and steps', () => {
    expect(runState(control(), [done, running])).toBe('working');
    expect(runState(control(), [done])).toBe('working');
    expect(runState(control({ paused: true }), [done, running])).toBe('pausing');
    expect(runState(control({ paused: true }), [done])).toBe('paused');
    expect(runState(control(), [])).toBe('idle');
    expect(runState(control(), [done, { at: ago(5), type: 'turn-end' }])).toBe('idle');
    expect(runState(control({ paused: true }), [])).toBe('paused');
  });
});

describe('RunBar', () => {
  it('while working offers Pause and nothing else: one press pauses after the running step, and says when that is', async () => {
    const post = setup({ progress });
    expect(screen.getByText('Working')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Pause']);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Pause' })));
    expect(post).toHaveBeenCalledWith('/api/control', { video: 1, pause: true });
    cleanup();
    setup({ control: control({ paused: true }), progress });
    expect(screen.getByText('Pausing')).toBeTruthy();
    expect(screen.getByText(/^Pausing after “Rendering the rough cut”, which finishes in about \d+ min…$/)).toBeTruthy();
  });

  it('a running step that has gone quiet keeps Pause, and idle has no controls', () => {
    setup({ steps: [done, { ...running, at: ago(300) }], progress: { ...progress, updatedAt: ago(200) } });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    cleanup();
    setup({ steps: [] });
    expect(screen.getByText('Idle')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toEqual([]);
  });


  it('while paused offers Resume and a correction box', async () => {
    const post = setup({ control: control({ paused: true }), steps: [done] });
    expect(screen.getByText('Paused')).toBeTruthy();
    const box = screen.getByPlaceholderText('Tell Mirage what to change…');
    const withThis = screen.getByRole('button', { name: 'Resume with this' }) as HTMLButtonElement;
    expect(withThis.disabled).toBe(true);
    fireEvent.change(box, { target: { value: 'keep the intro' } });
    await act(async () => void fireEvent.click(withThis));
    expect(post).toHaveBeenCalledWith('/api/control', { video: 1, resume: { correction: 'keep the intro' } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Resume' })));
    expect(post).toHaveBeenCalledWith('/api/control', { video: 1, resume: {} });
  });
});
