export type SpokenPart = { kind: 'text' | 'code' | 'block'; text: string };

const FENCE = /```(?:[a-zA-Z0-9_+-]+)?\n?([\s\S]*?)```/g;
const INLINE = /`([^`]+)`/g;

export function parseSpoken(text: string): SpokenPart[] {
  const parts: SpokenPart[] = [];
  let cursor = 0;
  FENCE.lastIndex = 0;
  let fence: RegExpExecArray | null;
  while ((fence = FENCE.exec(text)) !== null) {
    pushInline(parts, text.slice(cursor, fence.index));
    parts.push({ kind: 'block', text: fence[1].replace(/\n$/, '') });
    cursor = fence.index + fence[0].length;
  }
  pushInline(parts, text.slice(cursor));
  return parts.length > 0 ? parts : [{ kind: 'text', text }];
}

function pushInline(parts: SpokenPart[], chunk: string): void {
  if (!chunk) {
    return;
  }
  INLINE.lastIndex = 0;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE.exec(chunk)) !== null) {
    if (match.index > cursor) {
      parts.push({ kind: 'text', text: chunk.slice(cursor, match.index) });
    }
    parts.push({ kind: 'code', text: match[1] });
    cursor = match.index + match[0].length;
  }
  if (cursor < chunk.length) {
    parts.push({ kind: 'text', text: chunk.slice(cursor) });
  }
}

export function lessonTimeline(events: ReadonlyArray<{ type: string; text?: string; content?: string; file?: string }>): string[] {
  const items: string[] = [];
  for (const event of events) {
    if (event.type === 'say' && event.text?.trim()) {
      items.push(clip(event.text.trim()));
    } else if (event.type === 'ask_user' && event.text?.trim()) {
      items.push(`Question: ${clip(event.text.trim())}`);
    } else if (event.type === 'board_write' && event.content?.trim()) {
      items.push(`Board: ${clip(event.content.trim())}`);
    } else if (event.type === 'editor_type') {
      items.push(event.file ? `Code: ${event.file}` : 'Code');
    }
  }
  return items;
}

function clip(text: string): string {
  const one = text.replace(/\s+/g, ' ').trim();
  return one.length > 72 ? `${one.slice(0, 69)}…` : one;
}
