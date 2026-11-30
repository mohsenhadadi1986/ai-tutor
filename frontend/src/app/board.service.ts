import { Injectable, signal } from '@angular/core';
import {
  BOARD_BOX_MAX_CHARS,
  BOARD_MARK_GAP,
  BOARD_PAD_TOP,
  BOARD_TEXT_MAX_CHARS,
  markHeight,
  revealLines,
  wrapBoardText,
} from './board-text';

export type BoardMode = 'text' | 'arrow' | 'box';

export interface BoardMark {
  id: string;
  mode: BoardMode;
  content: string;
  lines: string[];
  revealed: string;
  revealedLines: string[];
  progress: number;
  top: number;
  height: number;
  width: number;
}

@Injectable({ providedIn: 'root' })
export class BoardService {
  readonly marks = signal<BoardMark[]>([]);

  private generation = 0;
  private nextId = 1;

  async write(mode: BoardMode, content: string, durationMs: number): Promise<void> {
    const generation = this.generation;
    const id = String(this.nextId++);
    const maxChars = mode === 'text' ? BOARD_TEXT_MAX_CHARS : BOARD_BOX_MAX_CHARS;
    const lines = wrapBoardText(content, maxChars);
    const height = markHeight(mode, lines.length);
    const width = mode === 'box' ? 520 : 280;
    const top = nextTop(this.marks());
    this.marks.update((marks) => [
      ...marks,
      {
        id,
        mode,
        content,
        lines,
        revealed: '',
        revealedLines: [],
        progress: 0,
        top,
        height,
        width,
      },
    ]);

    const frames = Math.max(8, Math.ceil(durationMs / 32));
    const slice = durationMs / frames;
    for (let frame = 1; frame <= frames; frame++) {
      if (generation !== this.generation) {
        return;
      }
      const progress = revealProgress(mode, frame / frames);
      const revealedLines = revealLines(lines, progress);
      this.marks.update((marks) =>
        marks.map((mark) =>
          mark.id === id
            ? { ...mark, progress: frame / frames, revealedLines, revealed: revealedLines.join('\n') }
            : mark,
        ),
      );
      if (frame < frames) {
        await wait(slice);
      }
    }
  }

  stop(): void {
    this.generation++;
  }

  clear(): void {
    this.generation++;
    this.marks.set([]);
  }
}

function nextTop(marks: BoardMark[]): number {
  if (marks.length === 0) {
    return BOARD_PAD_TOP;
  }
  const last = marks[marks.length - 1];
  return last.top + last.height + BOARD_MARK_GAP;
}

function revealProgress(mode: BoardMode, progress: number): number {
  if (mode === 'text') {
    return progress;
  }
  return progress > 0.72 ? (progress - 0.72) / 0.28 : 0;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
