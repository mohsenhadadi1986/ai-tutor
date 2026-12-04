import { Injectable, computed, signal } from '@angular/core';
import { BoardEmphasis, boardDisplayText, isBoardMath, normalizeEmphasis } from './board-math';
import { BOARD_MARK_GAP, BOARD_PAD_TOP, BoardMode, isNewPage, layoutBoardMark, revealLines } from './board-text';

export type { BoardMode };

export const BOARD_PAGE_MAX_HEIGHT = 560;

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

export interface BoardPage {
  id: string;
  marks: BoardMark[];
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
  private readonly pagesSig = signal<BoardPage[]>([emptyPage()]);
  readonly pages = this.pagesSig.asReadonly();
  readonly viewIndex = signal(0);
  readonly liveIndex = signal(0);
  readonly followingLive = computed(() => this.viewIndex() === this.liveIndex());
  readonly pageLabel = computed(() => `${this.viewIndex() + 1}/${this.pagesSig().length}`);
  readonly marks = computed(() => this.pagesSig()[this.viewIndex()]?.marks ?? []);

  private generation = 0;
  private nextId = 1;
  private nextPageId = 2;

  async write(mode: BoardMode, content: string, durationMs: number, options?: BoardWriteOptions): Promise<void> {
    if (isNewPage(mode)) {
      this.turnPage(true);
      return;
    }
    const generation = this.generation;
    const id = String(this.nextId++);
    const emphasis = normalizeEmphasis(options?.emphasis);
    const picture = mode === 'plot' || mode === 'draw' || mode === 'shape' || mode === 'image';
    const display = picture ? content : boardDisplayText(content);
    const math = !picture && isBoardMath(display, emphasis);
    const layout = layoutBoardMark(mode, display);
    this.ensureRoom(layout.height);
    const top = nextTop(this.liveMarks());
    const joinCurrent = options?.joinCurrent === true;
    const mark: BoardMark = {
      id,
      mode,
      content: display,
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
    this.patchLive((marks) => [...(joinCurrent ? marks : clearCurrent(marks)), mark]);

    const frames = Math.max(8, Math.ceil(Math.max(durationMs, 1) / 40));
    const slice = durationMs / frames;
    for (let frame = 1; frame <= frames; frame++) {
      if (generation !== this.generation) {
        return;
      }
      const progress = revealProgress(mode, math, frame / frames);
      const revealedLines = math || picture ? (progress > 0.22 ? layout.lines : []) : revealLines(layout.lines, progress);
      this.patchLive((marks) =>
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

  showPage(index: number): void {
    const max = this.pagesSig().length - 1;
    this.viewIndex.set(Math.max(0, Math.min(max, index)));
  }

  prevPage(): void {
    this.showPage(this.viewIndex() - 1);
  }

  nextPage(): void {
    this.showPage(this.viewIndex() + 1);
  }

  goLive(): void {
    this.viewIndex.set(this.liveIndex());
  }

  /** Pin a captured matplotlib PNG onto the live board page. */
  pinFigure(src: string): void {
    const png = (src ?? '').trim();
    if (!png.startsWith('data:image/png;base64,')) {
      return;
    }
    void this.write('image', png, 280);
  }

  clearCurrent(): void {
    this.patchLive((marks) => clearCurrent(marks));
  }

  stop(): void {
    this.generation++;
  }

  clear(): void {
    this.generation++;
    this.nextPageId = 2;
    this.pagesSig.set([emptyPage()]);
    this.liveIndex.set(0);
    this.viewIndex.set(0);
  }

  restore(notes: BoardNote[]): void {
    this.clear();
    const pages: BoardPage[] = [emptyPage('1')];
    let current = pages[0];
    for (const note of notes) {
      if (isNewPage(note.mode)) {
        if (current.marks.length === 0) {
          continue;
        }
        current = emptyPage(String(pages.length + 1));
        pages.push(current);
        continue;
      }
      const emphasis = normalizeEmphasis(note.emphasis);
      const picture = note.mode === 'plot' || note.mode === 'draw' || note.mode === 'shape' || note.mode === 'image';
      const display = picture ? note.content : boardDisplayText(note.content);
      const math = !picture && isBoardMath(display, emphasis);
      const layout = layoutBoardMark(note.mode, display);
      const used = pageUsed(current.marks);
      if (current.marks.length > 0 && used + layout.height > BOARD_PAGE_MAX_HEIGHT) {
        current = emptyPage(String(pages.length + 1));
        pages.push(current);
      }
      const top = nextTop(current.marks);
      current.marks.push({
        id: String(this.nextId++),
        mode: note.mode,
        content: display,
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
    this.nextPageId = pages.length + 1;
    this.pagesSig.set(pages);
    const last = pages.length - 1;
    this.liveIndex.set(last);
    this.viewIndex.set(last);
  }

  private liveMarks(): BoardMark[] {
    return this.pagesSig()[this.liveIndex()]?.marks ?? [];
  }

  private ensureRoom(height: number): void {
    const marks = this.liveMarks();
    if (marks.length === 0) {
      return;
    }
    if (pageUsed(marks) + height <= BOARD_PAGE_MAX_HEIGHT) {
      return;
    }
    this.turnPage(false);
  }

  private turnPage(stopWrites: boolean): void {
    const pages = this.pagesSig();
    const live = pages[this.liveIndex()];
    if (!live || live.marks.length === 0) {
      return;
    }
    if (stopWrites) {
      this.generation++;
    }
    const following = this.viewIndex() === this.liveIndex();
    const next = emptyPage(String(this.nextPageId++));
    this.pagesSig.set([...pages, next]);
    const idx = pages.length;
    this.liveIndex.set(idx);
    if (following) {
      this.viewIndex.set(idx);
    }
  }

  private patchLive(fn: (marks: BoardMark[]) => BoardMark[]): void {
    const idx = this.liveIndex();
    this.pagesSig.update((pages) =>
      pages.map((page, index) => (index === idx ? { ...page, marks: fn(page.marks) } : page)),
    );
  }
}

function emptyPage(id = '1'): BoardPage {
  return { id, marks: [] };
}

function pageUsed(marks: BoardMark[]): number {
  if (marks.length === 0) {
    return BOARD_PAD_TOP;
  }
  const last = marks[marks.length - 1];
  return last.top + last.height + BOARD_MARK_GAP;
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
  if (math || mode === 'text' || mode === 'plot' || mode === 'draw' || mode === 'shape' || mode === 'image') {
    return progress;
  }
  return progress > 0.72 ? (progress - 0.72) / 0.28 : 0;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
