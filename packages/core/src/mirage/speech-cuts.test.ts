// SPDX-License-Identifier: MIT
import { EpisodeSchema, type Catalog, type Word } from '@wordedits/shared';
import { describe, expect, it } from 'vitest';
import { speechCutWarnings } from './speech-cuts.js';

/** “So this is the plan.” 1.0–2.4, a pause, “First we test it, then we ship it.” 3.2–5.6, a pause, “Done.” 7.0–7.4. */
const WORDS: Word[] = [
  ['So', 1.0, 1.2], ['this', 1.25, 1.5], ['is', 1.55, 1.7], ['the', 1.75, 1.9], ['plan.', 1.95, 2.4],
  ['First', 3.2, 3.5], ['we', 3.55, 3.7], ['test', 3.75, 4.0], ['it,', 4.05, 4.2], ['then', 4.3, 4.5], ['we', 4.55, 4.7], ['ship', 4.75, 5.0], ['it.', 5.05, 5.6],
  ['Done.', 7.0, 7.4],
].map(([w, start, end]) => ({ w: w as string, start: start as number, end: end as number, conf: 1 }));
const clip = (id: string, words: Word[] | null) => ({
  id, path: `/${id}.mov`, sha256: 'a'.repeat(64), kind: 'talking' as const, frames: [], notes: '', moments: [],
  probe: { durationSec: 10, width: 1920, height: 1080, fps: 30, hasVideo: true, hasAudio: true, videoCodec: 'h264', audioCodec: 'aac', colorTransfer: null },
  transcript: words ? { words, segments: [], speech: [] } : null,
});
const catalog: Catalog = { version: 1, clips: [clip('c001', WORDS), clip('c002', null)] };
const ep = (items: object[]) => EpisodeSchema.parse({ version: 2, number: 1, title: 'T', output: { width: 1920, height: 1080, fps: 30 }, items: items.map((x, i) => ({ id: `i${i + 1}`, beat: 'shot', clip: 'c001', audio: 'keep', ...x })) });
const warn = (items: object[]) => speechCutWarnings(ep(items), catalog);

describe('speechCutWarnings', () => {
  it('says nothing of a shot cut at pauses with a breath on both sides', () => {
    expect(warn([{ src: { in: 0.85, out: 2.7 } }, { src: { in: 3.05, out: 5.9 } }])).toEqual([]);
  });

  it('names the word a cut falls inside, with a time before and after it', () => {
    expect(warn([{ src: { in: 1.35, out: 2.7 } }])).toEqual(['item i1 starts in the middle of “this” (1.35 s of c001) — start it before the word, at 1.1 s, or after it, at 1.55 s']);
    expect(warn([{ src: { in: 0.85, out: 2.2 } }])).toEqual(['item i1 ends in the middle of “plan.” (2.2 s of c001) — end it after the word, at 2.7 s, or before it, at 1.9 s']);
  });

  it('asks for a breath when the cut is tight against the first or last word and the recording has silence to give', () => {
    expect(warn([{ src: { in: 0.99, out: 2.42 } }])).toEqual([
      'item i1 starts 0.01 s before its first word (“So”), so the speech starts on the cut — start it at 0.85 s of c001 for a breath before it',
      'item i1 ends 0.02 s after its last word (“plan.”), so the speech is cut off short — end it at 2.7 s of c001 for a breath after it',
    ]);
    // No silence to give: the next word comes straight after, so a tight cut between two sentences is all there is.
    const tight: Word[] = [{ w: 'One.', start: 1, end: 1.5, conf: 1 }, { w: 'Two.', start: 1.56, end: 2, conf: 1 }];
    const c: Catalog = { version: 1, clips: [clip('c001', tight)] };
    expect(speechCutWarnings(ep([{ src: { in: 0.8, out: 1.53 } }]), c)).toEqual([]);
  });

  it('says when a shot ends before its sentence does, and where the sentence ends', () => {
    expect(warn([{ src: { in: 3.05, out: 4.25 } }])).toEqual([
      'item i1 ends before the sentence does: “…we test it,” goes straight on with “then we ship…” — end it after “it.”, at 5.9 s of c001, or cut the whole sentence',
    ]);
  });

  it('judges no cut between two shots that carry on in the same clip, and none on a muted, sped-up or untranscribed shot or a card', () => {
    // i1 runs into i2 mid-sentence: the picture changes, the speech goes on.
    expect(warn([{ src: { in: 3.05, out: 4.25 } }, { src: { in: 4.25, out: 5.9 }, zoom: 1.2 }])).toEqual([]);
    expect(warn([{ src: { in: 1.35, out: 2.2 }, audio: 'mute' }, { src: { in: 1.35, out: 2.2 }, speed: 2, audio: 'mute' }, { clip: 'c002', src: { in: 1.35, out: 2.2 } }])).toEqual([]);
    const card = EpisodeSchema.parse({ version: 2, number: 1, title: 'T', output: { width: 1920, height: 1080, fps: 30 }, items: [{ id: 'k', beat: 'title', card: { text: 'HI', style: 'bold', sec: 2 } }] });
    expect(speechCutWarnings(card, catalog)).toEqual([]);
  });
});
