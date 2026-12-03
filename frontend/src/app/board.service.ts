import { Injectable, signal } from '@angular/core';
import { BoardEmphasis, isBoardMath, normalizeEmphasis } from './board-math';
import { BOARD_MARK_GAP, BOARD_PAD_TOP, BoardMode, layoutBoardMark, revealLines } from './board-text';

export type { BoardMode };

export interface BoardMark {
  id: string;
  mode: BoardMode;
  content: string;
  emphasis: BoardEmphasis;
  math: boolean;
  current: boolean;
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

export interface BoardNote {
  mode: BoardMode;
  content: string;
  emphasis?: BoardEmphasis;
}

export interface BoardWriteOptions {
  emphasis?: string | null;
  joinCurrent?: boolean;
}

@Injectable({ providedIn: 'root' })
export class BoardService {
  readonly marks = signal<BoardMark[]>([]);

  private generation = 0;
  private nextId = 1;

  async write(mode: BoardMode, content: string, durationMs: number, options?: BoardWriteOptions): Promise<void> {
    if (mode === 'clear') {
      this.generation++;
      this.marks.set([]);
      return;
    }
    const generation = this.generation;
    const id = String(this.nextId++);
    const emphasis = normalizeEmphasis(options?.emphasis);
    const math = mode !== 'plot' && isBoardMath(content, emphasis);
    const layout = layoutBoardMark(mode, content);
    const top = nextTop(this.marks());
    const joinCurrent = options?.joinCurrent === true;
    const mark: BoardMark = {
      id,
      mode,
      content,
      emphasis,
      math,
      current: true,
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
    };
    this.marks.update((marks) => [...(joinCurrent ? marks : clearCurrent(marks)), mark]);

    const frames = Math.max(8, Math.ceil(Math.max(durationMs, 1) / 40));
    const slice = durationMs / frames;
    for (let frame = 1; frame <= frames; frame++) {
      if (generation !== this.generation) {
        return;
      }
      const progress = revealProgress(mode, math, frame / frames);
      const revealedLines = math
        ? progress > 0.22
          ? layout.lines
          : []
        : revealLines(layout.lines, progress);
      this.marks.update((marks) =>
        marks.map((item) =>
          item.id === id
            ? { ...item, progress: frame / frames, revealedLines, revealed: revealedLines.join('\n') }
            : item,
        ),
      );
      if (frame < frames) {
        await wait(slice);
      }
    }
  }

  clearCurrent(): void {
    this.marks.update((marks) => clearCurrent(marks));
  }

  stop(): void {
    this.generation++;
  }

  clear(): void {
    this.generation++;
    this.marks.set([]);
  }

  restore(notes: BoardNote[]): void {
    this.clear();
    const marks: BoardMark[] = [];
    for (const note of notes) {
      if (note.mode === 'clear') {
        marks.length = 0;
        continue;
      }
      const emphasis = normalizeEmphasis(note.emphasis);
      const math = note.mode !== 'plot' && isBoardMath(note.content, emphasis);
      const layout = layoutBoardMark(note.mode, note.content);
      const top = nextTop(marks);
      marks.push({
        id: String(this.nextId++),
        mode: note.mode,
        content: note.content,
        emphasis,
        math,
        current: false,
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

function clearCurrent(marks: BoardMark[]): BoardMark[] {
  return marks.map((mark) => (mark.current ? { ...mark, current: false } : mark));
}

function revealProgress(mode: BoardMode, math: boolean, progress: number): number {
  if (math || mode === 'text' || mode === 'plot') {
    return progress;
  }
  return progress > 0.72 ? (progress - 0.72) / 0.28 : 0;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
