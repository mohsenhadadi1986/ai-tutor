export interface SpokenWord {
  text: string;
  charIndex: number;
  startMs: number;
  endMs: number;
}

export function tokenizeWords(text: string): Array<{ text: string; charIndex: number }> {
  const words: Array<{ text: string; charIndex: number }> = [];
  const pattern = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    words.push({ text: match[0], charIndex: match.index });
  }
  return words;
}

export function estimateWordTimings(text: string, durationMs: number): SpokenWord[] {
  const tokens = tokenizeWords(text);
  if (tokens.length === 0) {
    return [];
  }
  const duration = Math.max(0, durationMs);
  const weights = tokens.map((token) => Math.max(1, lettersIn(token.text)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let elapsed = 0;
  return tokens.map((token, index) => {
    const span = duration * (weights[index] / total);
    const startMs = Math.round(elapsed);
    elapsed += span;
    const endMs = index === tokens.length - 1 ? Math.round(duration) : Math.round(elapsed);
    return { text: token.text, charIndex: token.charIndex, startMs, endMs };
  });
}

export function wordIndexAtChar(words: readonly SpokenWord[], charIndex: number): number {
  if (words.length === 0) {
    return -1;
  }
  let index = 0;
  for (let i = 0; i < words.length; i++) {
    if (words[i].charIndex <= charIndex) {
      index = i;
    } else {
      break;
    }
  }
  return index;
}

export function wordIndexAtTime(words: readonly SpokenWord[], timeMs: number): number {
  if (words.length === 0) {
    return -1;
  }
  let index = 0;
  for (let i = 0; i < words.length; i++) {
    if (words[i].startMs <= timeMs) {
      index = i;
    } else {
      break;
    }
  }
  return index;
}

function lettersIn(word: string): number {
  const letters = word.replace(/[^\p{L}\p{N}']+/gu, '');
  return letters.length || word.length;
}
