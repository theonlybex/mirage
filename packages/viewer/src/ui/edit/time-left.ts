// SPDX-License-Identifier: MIT
import type { Progress } from '../../view-types.js';

/** Under this fraction done there is too little to go on for a guess. */
const MIN_FRACTION = 0.02;

/** Seconds left on a command, from how long it has run and how far it is: elapsed × (1 − f) / f; null while f < 0.02. */
export function remainingSeconds(progress: Progress, now: number): number | null {
  const f = progress.fraction;
  const started = Date.parse(progress.startedAt);
  if (!(f >= MIN_FRACTION) || !Number.isFinite(started)) return null;
  const elapsed = Math.max(0, (now - started) / 1000);
  return (elapsed * (1 - f)) / f;
}

/** "finishes in about 3 min", or "finishes soon" while it can't be told. */
export function finishesText(progress: Progress, now: number): string {
  const left = remainingSeconds(progress, now);
  if (left === null) return 'finishes soon';
  return `finishes in about ${Math.max(1, Math.round(left / 60))} min`;
}
