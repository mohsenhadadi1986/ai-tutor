/** ViewBox width of the board. Text must wrap inside this. */
export const BOARD_VIEW_WIDTH = 640;
export const BOARD_TEXT_MAX_CHARS = 34;
export const BOARD_BOX_MAX_CHARS = 26;
export const BOARD_TEXT_LINE_HEIGHT = 32;
export const BOARD_BOX_LINE_HEIGHT = 22;
export const BOARD_MARK_GAP = 18;
export const BOARD_PAD_TOP = 28;

/** Split banners, newlines, and numbered/bulleted items, then wrap to the board width. */
export function wrapBoardText(content: string, maxChars: number = BOARD_TEXT_MAX_CHARS): string[] {
  const items = splitOutlineItems(content);
  const lines: string[] = [];
  for (const item of items) {
    lines.push(...wrapLine(item, maxChars));
  }
  return lines.length > 0 ? lines : [''];
}

export function splitOutlineItems(content: string): string[] {
  const source = content ?? '';
  const items: string[] = [];
  for (const paragraph of source.split(/\r?\n/)) {
    items.push(...splitLine(paragraph.trim()));
  }
  return items.map((item) => item.trim()).filter((item) => item.length > 0);
}

export function markHeight(mode: 'text' | 'arrow' | 'box', lineCount: number): number {
  const lines = Math.max(1, lineCount);
  if (mode === 'text') {
    return 10 + lines * BOARD_TEXT_LINE_HEIGHT;
  }
  if (mode === 'box') {
    return Math.max(52, 24 + lines * BOARD_BOX_LINE_HEIGHT);
  }
  return 36 + lines * BOARD_BOX_LINE_HEIGHT;
}

export function revealLines(lines: readonly string[], progress: number): string[] {
  const total = Math.max(1, lines.reduce((sum, line) => sum + line.length, 0));
  let remaining = Math.ceil(Math.min(1, Math.max(0, progress)) * total);
  const revealed: string[] = [];
  for (const line of lines) {
    if (remaining <= 0) {
      break;
    }
    revealed.push(line.slice(0, remaining));
    remaining -= line.length;
  }
  return revealed;
}

function splitLine(line: string): string[] {
  if (!line) {
    return [];
  }
  const parts: string[] = [];
  const heading = /={2,}\s*([^=]+?)\s*={2,}/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = heading.exec(line)) !== null) {
    parts.push(...splitList(line.slice(last, match.index)));
    parts.push(match[1].trim());
    last = match.index + match[0].length;
  }
  parts.push(...splitList(line.slice(last)));
  return parts;
}

function splitList(chunk: string): string[] {
  const trimmed = chunk.trim();
  if (!trimmed) {
    return [];
  }
  return trimmed
    .split(/\s+(?=(?:\d+[.)]\s+|[-•*]\s+))/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function wrapLine(text: string, maxChars: number): string[] {
  const limit = Math.max(8, maxChars);
  if (text.length <= limit) {
    return [text];
  }
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  const pushWord = (word: string) => {
    if (word.length > limit) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += limit) {
        const slice = word.slice(i, i + limit);
        if (i + limit < word.length) {
          lines.push(slice);
        } else {
          current = slice;
        }
      }
      return;
    }
    const next = current ? `${current} ${word}` : word;
    if (next.length > limit) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  };
  for (const word of words) {
    pushWord(word);
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}
