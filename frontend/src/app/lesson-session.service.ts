import { Injectable, signal } from '@angular/core';
import { BoardEmphasis } from './board-math';
import { BoardMode, BoardNote } from './board.service';
import { RunRecord } from './code-run';

export type { BoardNote };

@Injectable({ providedIn: 'root' })
export class LessonSessionService {
  readonly spoken = signal<string[]>([]);
  readonly boardNotes = signal<BoardNote[]>([]);
  readonly runs = signal<RunRecord[]>([]);

  reset(): void {
    this.spoken.set([]);
    this.boardNotes.set([]);
    this.runs.set([]);
  }

  recordSay(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    this.spoken.update((items) => [...items, trimmed]);
  }

  recordBoard(mode: BoardMode, content: string, emphasis?: BoardEmphasis): void {
    if (mode === 'clear' || mode === 'new_page') {
      this.boardNotes.update((items) => [...items, { mode: 'new_page', content: '', emphasis: 'normal' }]);
      return;
    }
    const trimmed = content.trim();
    if (!trimmed) {
      return;
    }
    this.boardNotes.update((items) => [...items, { mode, content: trimmed, emphasis: emphasis ?? 'normal' }]);
  }

  recordRun(record: RunRecord): void {
    this.runs.update((items) => [...items, record]);
  }

  hasContent(): boolean {
    return this.spoken().length > 0 || this.boardNotes().length > 0 || this.runs().length > 0;
  }
}
