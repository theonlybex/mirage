import type { Word } from '@wordedits/shared';
import { describe, expect, it } from 'vitest';
import { isFiller, joinCompounds, normalizeWord, sentenceTokens, similarity, splitSentences, textTokens } from './takes.js';

/** Words from text, 0.3 s each, back to back. */
function words(text: string): Word[] {
  return text.split(/\s+/).filter(Boolean).map((w, i) => ({ w, start: i * 0.3, end: i * 0.3 + 0.25, conf: 1 }));
}

describe('normalizeWord / isFiller', () => {
  it('lowercases and strips punctuation and accents', () => {
    expect(normalizeWord('  Café,')).toBe('cafe');
    expect(normalizeWord("Don't!")).toBe("don't");
  });
  it('recognises hesitation sounds only', () => {
    expect(isFiller({ w: 'Um,', start: 0, end: 1, conf: 1 })).toBe(true);
    expect(isFiller({ w: 'Ah.', start: 0, end: 1, conf: 1 })).toBe(true);
    expect(isFiller({ w: 'like', start: 0, end: 1, conf: 1 })).toBe(false);
  });
});

describe('splitSentences', () => {
  it('splits on . ? ! and keeps word index ranges', () => {
    const s = splitSentences(words('Hello there. How are you? Fine'));
    expect(s.map((x) => [x.from, x.to, x.text])).toEqual([[0, 1, 'Hello there.'], [2, 4, 'How are you?'], [5, 5, 'Fine']]);
    expect(s[1].start).toBeCloseTo(0.6);
    expect(s[1].end).toBeCloseTo(1.45);
  });
});

describe('similarity', () => {
  it('is LCS over the longer length', () => {
    expect(similarity(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(1);
    expect(similarity(['a', 'x', 'c'], ['a', 'b', 'c'])).toBeCloseTo(2 / 3);
    expect(similarity([], ['a'])).toBe(0);
  });
});

describe('matching tokens (textTokens / sentenceTokens)', () => {
  it('reads a written line with digits and units the way it is spoken', () => {
    const line = 'Requests went from 1,200ms to 80ms, a 15x speedup on 3/14.';
    const spoken = words('Requests went from 1200 milliseconds to 80 milliseconds, a 15 times speed up on March 14th.');
    const [s] = splitSentences(spoken);
    expect(textTokens(line)).toEqual(['requests', 'went', 'from', 'one', 'thousand', 'two', 'hundred', 'milliseconds', 'to', 'eighty', 'milliseconds', 'a', 'fifteen', 'times', 'speedup', 'on', 'march', 'fourteenth']);
    expect(similarity(sentenceTokens(s, spoken), textTokens(line))).toBeGreaterThan(0.85);
  });
  it('folds curly apostrophes, number words and digits, money, percent, k and seconds', () => {
    expect(textTokens('It’s 7 days')).toEqual(textTokens("it's seven days"));
    expect(textTokens('I spent $1,000 on 2 GPUs')).toEqual(['i', 'spent', 'one', 'thousand', 'dollars', 'on', 'two', 'gpus']);
    expect(textTokens('$5k and 30% in 2.5s')).toEqual(['five', 'thousand', 'dollars', 'and', 'thirty', 'percent', 'in', 'two', 'point', 'five', 'seconds']);
    expect(textTokens('1200 or 1,200 or 21 or 100 or 3,000,000')).toEqual([
      'one', 'thousand', 'two', 'hundred', 'or', 'one', 'thousand', 'two', 'hundred', 'or', 'twenty', 'one', 'or', 'one', 'hundred', 'or', 'three', 'million',
    ]);
    expect(textTokens('v2 is 10x faster, a twenty-one-step fix')).toEqual(['v', 'two', 'is', 'ten', 'times', 'faster', 'a', 'twenty', 'one', 'step', 'fix']);
    // A lone "s" or "x" is a word, not a unit.
    expect(textTokens('x marks the s')).toEqual(['x', 'marks', 'the', 's']);
  });
});

describe('joinCompounds', () => {
  it('joins a split pair that the other side writes as one word', () => {
    expect(joinCompounds(textTokens('We re-cut the intro'), new Set(['we', 'recut', 'the', 'intro']))).toEqual(['we', 'recut', 'the', 'intro']);
    expect(joinCompounds(['a', 'speed', 'up'], new Set(['speedup']))).toEqual(['a', 'speedup']);
    expect(joinCompounds(['real', 'time'], new Set(['real', 'time']))).toEqual(['real', 'time']);
  });
});
