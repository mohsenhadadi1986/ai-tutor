import { Injectable, signal } from '@angular/core';
import { AudioService } from './audio.service';
import { BoardMode, BoardService } from './board.service';
import { EditorService } from './editor.service';
import { TutorEvent } from './tutor-event';

@Injectable({ providedIn: 'root' })
export class OrchestratorService {
  readonly playing = signal(false);
  readonly transcript = signal('');

  private token = 0;
  private queue: TutorEvent[][] = [];

  constructor(
    private readonly audio: AudioService,
    private readonly editor: EditorService,
    private readonly board: BoardService,
  ) {}

  play(events: readonly TutorEvent[]): Promise<void> {
    this.audio.stop();
    this.editor.stop();
    this.board.clear();
    const token = ++this.token;
    this.queue = groupEvents(events);
    this.transcript.set('');
    this.playing.set(true);
    return this.drain(token);
  }

  interrupt(): void {
    this.token++;
    this.queue = [];
    this.audio.stop();
    this.editor.stop();
    this.board.stop();
    this.playing.set(false);
  }

  private async drain(token: number): Promise<void> {
    try {
      while (this.queue.length > 0 && token === this.token) {
        const group = this.queue.shift();
        if (!group) {
          return;
        }
        await this.runGroup(group);
      }
    } finally {
      if (token === this.token) {
        this.playing.set(false);
      }
    }
  }

  private runGroup(group: TutorEvent[]): Promise<void> {
    const tasks: Promise<void>[] = [];
    let speechMs: number | null = null;
    const ordered = [
      ...group.filter((event) => event.type === 'say'),
      ...group.filter((event) => event.type !== 'say'),
    ];
    for (const event of ordered) {
      if (event.type === 'say') {
        const handle = this.audio.speak(event.text ?? '');
        speechMs = handle.estimatedDurationMs;
        this.transcript.set(event.text ?? '');
        tasks.push(handle.finished);
        continue;
      }
      if (event.type === 'editor_type') {
        this.editor.setLanguage(event.language ?? 'plaintext');
        tasks.push(this.editor.type(event.code ?? '', this.durationFor(event, speechMs)));
        continue;
      }
      if (event.type === 'highlight') {
        this.editor.highlight(event.lines ?? []);
        continue;
      }
      if (event.type === 'board_write') {
        const mode: BoardMode = event.mode ?? 'text';
        tasks.push(this.board.write(mode, event.content ?? '', speechMs ?? 1400));
      }
    }
    return Promise.all(tasks).then(() => undefined);
  }

  private durationFor(event: TutorEvent, speechMs: number | null): number {
    const code = event.code ?? '';
    if (typeof event.speed === 'number' && event.speed > 0) {
      return (code.length / event.speed) * 1000;
    }
    if (speechMs !== null && speechMs > 0) {
      return speechMs;
    }
    if (code.length === 0) {
      return 0;
    }
    return Math.max(400, (code.length / 28) * 1000);
  }
}

function groupEvents(events: readonly TutorEvent[]): TutorEvent[][] {
  const groups: TutorEvent[][] = [];
  for (const event of events) {
    const current = groups.at(-1);
    if (event.parallelWithPrev && current) {
      current.push(event);
    } else {
      groups.push([event]);
    }
  }
  return groups;
}
