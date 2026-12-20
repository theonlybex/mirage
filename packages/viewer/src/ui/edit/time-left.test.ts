// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { finishesText, remainingSeconds } from './time-left.js';

const now = Date.parse('2026-11-02T12:00:00Z');
const progress = (fraction: number, startedSecAgo: number) => ({ command: 'cut', fraction, startedAt: new Date(now - startedSecAgo * 1000).toISOString(), updatedAt: new Date(now).toISOString() });

describe('time left on a running step', () => {
  it('is elapsed × (1 − f) / f, and unknown while too little is done to go on', () => {
    expect(remainingSeconds(progress(0.5, 150), now)).toBe(150);
    expect(remainingSeconds(progress(0.25, 60), now)).toBe(180);
    expect(remainingSeconds(progress(0.01, 60), now)).toBeNull();
    expect(remainingSeconds({ ...progress(0.5, 60), startedAt: 'not a time' }, now)).toBeNull();
  });
  it('reads as whole minutes, at least one, or "soon" while unknown', () => {
    expect(finishesText(progress(0.5, 150), now)).toBe('finishes in about 3 min');
    expect(finishesText(progress(0.9, 9), now)).toBe('finishes in about 1 min');
    expect(finishesText(progress(0, 5), now)).toBe('finishes soon');
  });
});
