import { Injectable, signal } from '@angular/core';

export type BoardMode = 'text' | 'arrow' | 'box';

export interface BoardMark {
  id: string;
  mode: BoardMode;
  content: string;
  revealed: string;
  progress: number;
  top: number;
}

@Injectable({ providedIn: 'root' })
export class BoardService {
  readonly marks = signal<BoardMark[]>([]);

  private generation = 0;
  private nextId = 1;

  async write(mode: BoardMode, content: string, durationMs: number): Promise<void> {
    const generation = this.generation;
    const id = String(this.nextId++);
    const top = 36 + this.marks().length * 84;
    this.marks.update((marks) => [...marks, { id, mode, content, revealed: '', progress: 0, top }]);

    const frames = Math.max(8, Math.ceil(durationMs / 32));
    const slice = durationMs / frames;
    for (let frame = 1; frame <= frames; frame++) {
      if (generation !== this.generation) {
        return;
      }
      const progress = frame / frames;
      this.marks.update((marks) =>
        marks.map((mark) =>
          mark.id === id ? { ...mark, progress, revealed: reveal(mode, content, progress) } : mark,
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

function reveal(mode: BoardMode, content: string, progress: number): string {
  const amount = mode === 'text' ? progress : progress > 0.72 ? (progress - 0.72) / 0.28 : 0;
  return content.slice(0, Math.ceil(amount * content.length));
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
