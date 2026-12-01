import { estimateWordTimings, tokenizeWords, wordIndexAtChar, wordIndexAtTime } from './word-sync';

describe('word-sync', () => {
  it('tokenizes words with their character indexes', () => {
    expect(tokenizeWords('Hello, brave class.')).toEqual([
      { text: 'Hello,', charIndex: 0 },
      { text: 'brave', charIndex: 7 },
      { text: 'class.', charIndex: 13 },
    ]);
  });

  it('spreads longer words over more of the duration', () => {
    const words = estimateWordTimings('Hi extraordinary', 1000);
    expect(words).toHaveLength(2);
    expect(words[0].startMs).toBe(0);
    expect(words[1].endMs).toBe(1000);
    expect(words[1].endMs - words[1].startMs).toBeGreaterThan(words[0].endMs - words[0].startMs);
  });

  it('maps a boundary char index and a playback time to a word', () => {
    const words = estimateWordTimings('one two three', 900);
    expect(wordIndexAtChar(words, 0)).toBe(0);
    expect(wordIndexAtChar(words, 4)).toBe(1);
    expect(wordIndexAtChar(words, 8)).toBe(2);
    expect(wordIndexAtTime(words, 0)).toBe(0);
    expect(wordIndexAtTime(words, words[2].startMs)).toBe(2);
    expect(wordIndexAtTime([], 10)).toBe(-1);
  });
});
