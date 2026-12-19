// SPDX-License-Identifier: MIT
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { formatTime, layoutTimeline, timelineDuration } from '@wordedits/core';
import { EpisodeSchema, STAGES as SHARED_STAGES } from '@wordedits/shared';
import { describe, expect, it } from 'vitest';
import { stageOf, stepLabel } from '../packages/hooks/src/policy.js';
import { TOOL_NAMES } from '../packages/mcp/src/server.js';
import { ENGINE, ENGINE_STEPS, STAGES, stepOf } from '../plugin/hooks/steps.js';
import { clock, timelineOf } from '../plugin/hooks/timeline.js';

const PLUGIN = resolve(import.meta.dirname, '../plugin');
const claude = (() => {
  try {
    execFileSync('claude', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe('the Mirage pane beside the chat', () => {
  it('lists the stages the hooks and the viewer know, in their order', () => {
    expect(STAGES.map(([id]) => id)).toEqual([...SHARED_STAGES]);
  });

  it('gives every tool call the stage and the words the hooks give it', () => {
    const calls: [string, Record<string, unknown>][] = [
      ...TOOL_NAMES.map((t): [string, Record<string, unknown>] => [ENGINE + t, { video: 1 }]),
      [`${ENGINE}thumbnail`, { video: 1, at: 12 }],
      ['Read', { file_path: '/p/frames/c001/0001.jpg' }],
      ['Read', { file_path: '/p/catalog.json' }],
      ['Write', { file_path: '/p/catalog.json' }],
      ['Edit', { file_path: '/p/episodes/1/episode.json' }],
      ['Write', { file_path: '/p/episodes/1/summary.md' }],
      ['Bash', { command: 'ls' }],
    ];
    for (const [tool, input] of calls) {
      const stage = stageOf(tool, input);
      const step = stepOf(tool, input);
      expect(step?.[0] ?? null, tool).toBe(stage);
      if (step) expect([step[1], step[2]], tool).toEqual(Object.values(stepLabel(tool, input)));
    }
    for (const name of Object.keys(ENGINE_STEPS)) expect(TOOL_NAMES).toContain(name);
  });

  it('lays the timeline out at the same times as the engine, for clips, cards, speeds and holds', () => {
    const raw = {
      version: 2, number: 1, title: 'Lamp', output: { width: 1920, height: 1080, fps: 29.97 },
      items: [
        { id: 'i1', beat: 'cold-open', clip: 'c001', src: { in: 0.2, out: 7.37 } },
        { id: 'i2', beat: 'title', card: { style: 'bold', text: 'THE LAMP', sec: 1.5 } },
        { id: 'i3', beat: 'montage', clip: 'c001', src: { in: 20, out: 61.3 }, speed: 4, quiet: true, hold: 0.4 },
        { id: 'i4', beat: 'reveal', clip: 'c001', src: { in: 70, out: 70.01 } },
      ],
      overlays: [], music: [], slots: [],
    };
    const ep = EpisodeSchema.parse(raw);
    const mine = timelineOf(raw)!;
    expect(mine.rows.map((r) => [r.id, r.start, r.end])).toEqual(layoutTimeline(ep).map((l) => [l.item.id, l.start, l.end]));
    expect(mine.durationSec).toBe(timelineDuration(ep));
    expect(clock(mine.durationSec)).toBe(formatTime(timelineDuration(ep)));
    // Anything that is no episode gives no timeline, never a wrong one.
    for (const bad of [undefined, null, 'x', [], {}, { items: [{ id: 'i1', beat: 'b' }] }, { items: [], output: { fps: 0 } }]) expect(timelineOf(bad)).toBeNull();
  });

  it.skipIf(!claude)('passes Claude Code’s own validation and its own tests', () => {
    expect(execFileSync('claude', ['plugin', 'validate', PLUGIN], { encoding: 'utf8' })).toContain('Validation passed');
    expect(execFileSync('claude', ['plugin', 'test', PLUGIN], { encoding: 'utf8' })).toMatch(/\b0 fail\b/);
  }, 120_000);
});
