import { Injectable, signal } from '@angular/core';
import { BOARD_MARK_GAP, BOARD_PAD_TOP, layoutBoardMark, revealLines } from './board-text';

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
  textX: number;
  textBaseline: number;
  lineHeight: number;
  arrowY: number;
  arrowWidth: number;
}

@Injectable({ providedIn: 'root' })
export class BoardService {
  readonly marks = signal<BoardMark[]>([]);

  private generation = 0;
  private nextId = 1;

  async write(mode: BoardMode, content: string, durationMs: number): Promise<void> {
    const generation = this.generation;
    const id = String(this.nextId++);
    const layout = layoutBoardMark(mode, content);
    const top = nextTop(this.marks());
    this.marks.update((marks) => [
      ...marks,
      {
        id,
        mode,
        content,
        lines: layout.lines,
        revealed: '',
        revealedLines: [],
        progress: 0,
        top,
        height: layout.height,
        width: layout.width,
        textX: layout.textX,
        textBaseline: layout.textBaseline,
        lineHeight: layout.lineHeight,
        arrowY: layout.arrowY,
        arrowWidth: layout.arrowWidth,
      },
    ]);

    const frames = Math.max(8, Math.ceil(durationMs / 32));
    const slice = durationMs / frames;
    for (let frame = 1; frame <= frames; frame++) {
      if (generation !== this.generation) {
        return;
      }
      const progress = revealProgress(mode, frame / frames);
      const revealedLines = revealLines(layout.lines, progress);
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

  restore(notes: Array<{ mode: BoardMode; content: string }>): void {
    this.clear();
    const marks: BoardMark[] = [];
    for (const note of notes) {
      const layout = layoutBoardMark(note.mode, note.content);
      const top = nextTop(marks);
      marks.push({
        id: String(this.nextId++),
        mode: note.mode,
        content: note.content,
        lines: layout.lines,
        revealed: layout.lines.join('\n'),
        revealedLines: [...layout.lines],
        progress: 1,
        top,
        height: layout.height,
        width: layout.width,
        textX: layout.textX,
        textBaseline: layout.textBaseline,
        lineHeight: layout.lineHeight,
        arrowY: layout.arrowY,
        arrowWidth: layout.arrowWidth,
      });
    }
    this.marks.set(marks);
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
