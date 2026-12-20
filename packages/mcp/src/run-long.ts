// SPDX-License-Identifier: MIT
import { clearProgress, writeProgress } from '@wordedits/core';

const WRITE_EVERY_MS = 250;

/**
 * Runs a long engine command so Claude's session can show how far it got and the person can end it.
 *
 * - `signal` aborts when the MCP request is cancelled: the person pressed Esc in Claude Code.
 * - progress.json of the session folder `dir` is written at most every 250 ms and removed when the command ends.
 */
export async function runLong<T>(o: {
  /** The session folder (episodes/<n>/sessions/<id>/) that holds progress.json; null for a command that belongs to no video. */
  dir: string | null;
  command: string;
  requestSignal?: AbortSignal;
  work: (h: { signal: AbortSignal; progress: (fraction: number) => void }) => Promise<T>;
}): Promise<T> {
  const startedAt = new Date().toISOString();
  const signal = o.requestSignal ?? new AbortController().signal;

  let finished = false;
  let lastWrite = 0;
  let writes: Promise<unknown> = Promise.resolve();
  const write = (fraction: number) => {
    lastWrite = Date.now();
    writes = writes.then(() =>
      finished || !o.dir ? undefined : writeProgress(o.dir, { command: o.command, fraction, startedAt, updatedAt: new Date().toISOString() }).catch(() => {}), // progress is only a display
    );
  };
  write(0);

  try {
    return await o.work({
      signal,
      progress: (f) => {
        if (Date.now() - lastWrite >= WRITE_EVERY_MS) write(Math.min(1, Math.max(0, f)));
      },
    });
  } finally {
    finished = true;
    await writes;
    if (o.dir) await clearProgress(o.dir).catch(() => {});
  }
}
