import { Injectable, signal } from '@angular/core';
import { BoardMode } from './board.service';

export interface BoardNote {
  mode: BoardMode;
  content: string;
}

@Injectable({ providedIn: 'root' })
export class LessonSessionService {
  readonly spoken = signal<string[]>([]);
  readonly boardNotes = signal<BoardNote[]>([]);

  reset(): void {
    this.spoken.set([]);
    this.boardNotes.set([]);
  }

  recordSay(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    this.spoken.update((items) => [...items, trimmed]);
  }

  recordBoard(mode: BoardMode, content: string): void {
    const trimmed = content.trim();
    if (!trimmed) {
      return;
    }
    this.boardNotes.update((items) => [...items, { mode, content: trimmed }]);
  }

  hasContent(): boolean {
    return this.spoken().length > 0 || this.boardNotes().length > 0;
  }
}
