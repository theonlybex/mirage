// SPDX-License-Identifier: MIT
// Where a shot's cuts fall against what is said in it: a cut inside a word, a cut tight against speech, a shot that ends
// before its sentence does. Each sounds wrong to a viewer, so `check` says so, with the time to use instead.
import { isCard, type Catalog, type Episode, type Word } from '@wordedits/shared';

/** The air a shot leaves before its first word and after its last, so speech doesn't start or stop on the cut. */
export const AIR_BEFORE_SEC = 0.15;
export const AIR_AFTER_SEC = 0.3;
/** A cut closer to a word than this is inside it (transcript times are not exact to the hundredth). */
const INSIDE_SEC = 0.03;
/** A next word that starts within this of the last one is the same breath: the sentence is still going. */
const SAME_BREATH_SEC = 0.7;
/** How much shorter than asked the air may be before it is worth a word. */
const SLACK_SEC = 0.02;
const s2 = (n: number) => String(Math.round(n * 100) / 100);
const endsSentence = (w: Word) => /[.!?…]["'”’)\]]*$/.test(w.w.trim());
const say = (words: Word[]) => words.map((w) => w.w.trim()).join(' ');

/**
 * One `⚠` text for each cut of a shot that keeps its own sound at normal speed and falls badly against the clip's words:
 * inside a word; closer to the first or last word than a breath, when the recording has more silence to give; or after a
 * word that doesn't end its sentence while the speaker goes straight on. A shot that carries on from the one before it in
 * the same clip (or into the one after) has no cut there to judge. Clips with no transcript are passed over.
 */
export function speechCutWarnings(ep: Episode, catalog: Catalog): string[] {
  const out: string[] = [];
  ep.items.forEach((item, i) => {
    if (isCard(item) || item.audio !== 'keep' || item.speed !== 1) return;
    const clip = catalog.clips.find((c) => c.id === item.clip);
    const words = clip?.transcript?.words.filter((w) => w.w.trim() !== '' && w.end > w.start) ?? [];
    if (!clip || !words.length) return;
    const { in: a, out: b } = item.src;
    const joins = (other: (typeof ep.items)[number] | undefined, at: 'in' | 'out') =>
      other !== undefined && !isCard(other) && other.clip === item.clip && other.speed === 1 && Math.abs(at === 'in' ? other.src.out - a : other.src.in - b) < 0.05;
    const joinsBefore = joins(ep.items[i - 1], 'in');
    const joinsAfter = joins(ep.items[i + 1], 'out');
    const inside = words.filter((w) => w.start >= a - INSIDE_SEC && w.end <= b + INSIDE_SEC);
    const first = inside[0];
    const last = inside.at(-1);
    const before = words.filter((w) => w.end <= (first?.start ?? a) + 1e-9 && w !== first).at(-1);
    const after = words.find((w) => w.start >= (last?.end ?? b) - 1e-9 && w !== last);

    if (!joinsBefore) {
      const cutWord = words.find((w) => w.start < a - INSIDE_SEC && w.end > a + INSIDE_SEC);
      if (cutWord) {
        out.push(`item ${item.id} starts in the middle of “${cutWord.w.trim()}” (${s2(a)} s of ${clip.id}) — start it before the word, at ${s2(Math.max(0, cutWord.start - AIR_BEFORE_SEC))} s, or after it, at ${s2(cutWord.end + 0.05)} s`);
      } else if (first) {
        const air = first.start - a;
        const room = first.start - (before?.end ?? 0);
        const better = Math.max(before ? before.end + 0.02 : 0, first.start - AIR_BEFORE_SEC);
        if (air < AIR_BEFORE_SEC - SLACK_SEC && room > air + 0.05 && better < a - SLACK_SEC) {
          out.push(`item ${item.id} starts ${s2(air)} s before its first word (“${first.w.trim()}”), so the speech starts on the cut — start it at ${s2(better)} s of ${clip.id} for a breath before it`);
        }
      }
    }
    if (!joinsAfter) {
      const cutWord = words.find((w) => w.start < b - INSIDE_SEC && w.end > b + INSIDE_SEC);
      if (cutWord) {
        out.push(`item ${item.id} ends in the middle of “${cutWord.w.trim()}” (${s2(b)} s of ${clip.id}) — end it after the word, at ${s2(cutWord.end + AIR_AFTER_SEC)} s, or before it, at ${s2(Math.max(a, cutWord.start - 0.05))} s`);
      } else if (last) {
        const goesOn = after !== undefined && !endsSentence(last) && after.start - last.end < SAME_BREATH_SEC;
        if (goesOn) {
          // The end of the sentence being said, when the transcript marks one soon enough; else the next pause.
          const rest = words.slice(words.indexOf(after));
          const stop = rest.findIndex((w, k) => endsSentence(w) || (rest[k + 1] !== undefined && rest[k + 1]!.start - w.end >= SAME_BREATH_SEC));
          const until = rest[stop < 0 ? rest.length - 1 : stop]!;
          out.push(`item ${item.id} ends before the sentence does: “…${say(inside.slice(-3))}” goes straight on with “${say(rest.slice(0, 3))}…” — end it after “${until.w.trim()}”, at ${s2(Math.min(clip.probe.durationSec, until.end + AIR_AFTER_SEC))} s of ${clip.id}, or cut the whole sentence`);
        } else {
          const air = b - last.end;
          const room = (after?.start ?? clip.probe.durationSec) - last.end;
          const better = Math.min(after ? after.start - 0.02 : clip.probe.durationSec, last.end + AIR_AFTER_SEC);
          if (air < AIR_AFTER_SEC - SLACK_SEC && room > air + 0.05 && better > b + SLACK_SEC) {
            out.push(`item ${item.id} ends ${s2(air)} s after its last word (“${last.w.trim()}”), so the speech is cut off short — end it at ${s2(better)} s of ${clip.id} for a breath after it`);
          }
        }
      }
    }
  });
  return out;
}
