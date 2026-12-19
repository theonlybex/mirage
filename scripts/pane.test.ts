// SPDX-License-Identifier: MIT
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { STAGES as SHARED_STAGES } from '@wordedits/shared';
import { describe, expect, it } from 'vitest';
import { stageOf, stepLabel } from '../packages/hooks/src/policy.js';
import { TOOL_NAMES } from '../packages/mcp/src/server.js';
import { ENGINE, ENGINE_STEPS, STAGES, stepOf } from '../plugin/hooks/steps.js';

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

  it.skipIf(!claude)('passes Claude Code’s own validation and its own tests', () => {
    expect(execFileSync('claude', ['plugin', 'validate', PLUGIN], { encoding: 'utf8' })).toContain('Validation passed');
    expect(execFileSync('claude', ['plugin', 'test', PLUGIN], { encoding: 'utf8' })).toMatch(/\b0 fail\b/);
  }, 120_000);
});
