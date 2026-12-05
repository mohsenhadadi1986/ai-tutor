import { Injectable, signal } from '@angular/core';
import { AudioService, SpeechHandle } from './audio.service';
import { normalizeEmphasis } from './board-math';
import { BoardMode, BoardService } from './board.service';
import { splitBoardWriteDurations } from './board-text';
import { RunRecord } from './code-run';
import { CodeRunnerService } from './code-runner.service';
import { EditorService } from './editor.service';
import { LessonFile, lessonFilePath, upsertFile } from './lesson-files';
import { LessonSessionService } from './lesson-session.service';
import { TutorEvent } from './tutor-event';

@Injectable({ providedIn: 'root' })
export class OrchestratorService {
  readonly playing = signal(false);
  readonly transcript = signal('');
  readonly waitingForUser = signal(false);
  readonly lastEventId = signal('');
  readonly pausedForStudent = signal(false);

  private token = 0;
  private incoming: TutorEvent[] = [];
  private awaitingMore = false;
  private waiters: Array<() => void> = [];
  private currentTasks: Promise<unknown>[] = [];
  private speechMs: number | null = null;
  private speechStarted: Promise<void> | null = null;
  private activeGroup = false;
  private userReply: (() => void) | null = null;
  private replayMode = false;
  private silentReplay = false;
  private boardWriteChain: Promise<void> = Promise.resolve();
  private liveRunHandler: ((record: RunRecord) => void) | null = null;

  constructor(
    private readonly audio: AudioService,
    private readonly editor: EditorService,
    private readonly board: BoardService,
    private readonly session: LessonSessionService,
    private readonly runner: CodeRunnerService,
  ) {}

  play(events: readonly TutorEvent[]): Promise<void> {
    this.resetPlayback(false);
    this.incoming = [...events];
    this.awaitingMore = false;
    this.playing.set(true);
    return this.drain(this.token);
  }

  replay(events: readonly TutorEvent[], options?: { speak?: boolean }): Promise<void> {
    this.resetPlayback(false);
    this.replayMode = true;
    this.silentReplay = options?.speak === false;
    this.incoming = events.filter((event) => event.type !== 'run');
    this.awaitingMore = false;
    this.playing.set(true);
    return this.drain(this.token);
  }

  beginLive(): Promise<void> {
    this.resetPlayback(false);
    this.incoming = [];
    this.awaitingMore = true;
    this.playing.set(true);
    return this.drain(this.token);
  }

  enqueue(event: TutorEvent): void {
    this.incoming.push(event);
    if (this.activeGroup) {
      this.startReadyParallels();
    }
    this.wake();
  }

  endLive(): void {
    this.awaitingMore = false;
    this.wake();
  }

  setLiveRunHandler(handler: ((record: RunRecord) => void) | null): void {
    this.liveRunHandler = handler;
  }

  interrupt(): void {
    this.resetPlayback(true);
    this.playing.set(false);
    this.pausedForStudent.set(false);
    this.editor.setEditable(false);
  }

  /** Stop current events, keep files/board, and wait for a follow-up stream. */
  holdForFollowUp(): void {
    this.resetPlayback(true);
    this.pausedForStudent.set(false);
    this.editor.setEditable(false);
    this.awaitingMore = true;
    this.playing.set(true);
    void this.drain(this.token);
  }

  /** Pause tutor typing so the student can edit without fighting the animation. */
  pauseForStudent(): void {
    this.resetPlayback(true);
    this.pausedForStudent.set(true);
    this.playing.set(false);
    this.editor.setEditable(true);
  }

  studentCanEdit(): boolean {
    return this.pausedForStudent() || this.waitingForUser() || (!this.playing() && this.editor.files().length > 0);
  }

  restoreSaved(events: readonly TutorEvent[], files: readonly LessonFile[]): void {
    this.resetPlayback(false);
    this.playing.set(false);
    this.awaitingMore = false;
    const restored = files.length > 0 ? [...files] : filesFromEvents(events);
    this.editor.restore(restored);
    const notes = events
      .filter((event) => event.type === 'board_write')
      .map((event) => ({
        mode: (event.mode ?? 'text') as BoardMode,
        content: event.content ?? '',
        emphasis: normalizeEmphasis(event.emphasis),
      }));
    this.board.restore(notes);
    for (const note of notes) {
      this.session.recordBoard(note.mode, note.content, note.emphasis);
    }
    let lastSpeech = '';
    for (const event of events) {
      if (event.type === 'say' || event.type === 'ask_user') {
        this.session.recordSay(event.text ?? '');
        lastSpeech = event.text ?? lastSpeech;
      }
    }
    this.transcript.set(lastSpeech);
    if (events.length > 0) {
      this.lastEventId.set(events[events.length - 1].id);
    }
  }

  provideAnswer(text: string): void {
    if (!text.trim() || !this.waitingForUser()) {
      return;
    }
    this.waitingForUser.set(false);
    const reply = this.userReply;
    this.userReply = null;
    reply?.();
  }

  private resetPlayback(stopped: boolean): void {
    this.token++;
    this.incoming = [];
    this.awaitingMore = false;
    this.currentTasks = [];
    this.speechMs = null;
    this.speechStarted = null;
    this.activeGroup = false;
    this.replayMode = false;
    this.silentReplay = false;
    this.boardWriteChain = Promise.resolve();
    this.waitingForUser.set(false);
    this.pausedForStudent.set(false);
    const reply = this.userReply;
    this.userReply = null;
    this.wake();
    reply?.();
    this.audio.stop();
    this.editor.stop();
    this.runner.cancel();
    if (stopped) {
      this.board.stop();
    } else {
      this.lastEventId.set('');
      this.editor.reset();
      this.runner.reset();
      this.session.reset();
      this.board.clear();
      this.transcript.set('');
    }
  }

  private wake(): void {
    const waiters = this.waiters.splice(0);
    for (const waiter of waiters) {
      waiter();
    }
  }

  private waitForMore(): Promise<void> {
    return new Promise((resolve) => {
      if (this.incoming.length > 0 || !this.awaitingMore) {
        resolve();
        return;
      }
      this.waiters.push(resolve);
    });
  }

  private startReadyParallels(): void {
    while (this.incoming[0]?.parallelWithPrev) {
      this.startEvent(this.incoming.shift()!);
    }
  }

  private takeGroup(): TutorEvent[] | null {
    if (this.incoming.length === 0) {
      return null;
    }
    const group: TutorEvent[] = [this.incoming.shift()!];
    while (this.incoming[0]?.parallelWithPrev) {
      group.push(this.incoming.shift()!);
    }
    return group;
  }

  private async drain(token: number): Promise<void> {
    try {
      while (token === this.token) {
        const group = this.takeGroup();
        if (!group) {
          if (this.currentTasks.length > 0) {
            await this.awaitCurrent(token);
            if (token !== this.token) {
              return;
            }
            continue;
          }
          if (!this.awaitingMore) {
            return;
          }
          await this.waitForMore();
          continue;
        }
        this.activeGroup = true;
        const writes = group.filter((event) => event.type === 'board_write');
        for (const event of group) {
          if (event.type === 'board_write') {
            continue;
          }
          this.startEvent(event);
        }
        if (writes.length > 0) {
          this.currentTasks.push(this.playBoardGroup(writes, token));
        }
        this.startReadyParallels();
        await this.awaitCurrent(token);
        this.activeGroup = false;
        this.speechMs = null;
        this.speechStarted = null;
        if (token !== this.token) {
          return;
        }
      }
    } finally {
      if (token === this.token) {
        this.playing.set(false);
        if (this.editor.files().length > 0) {
          this.editor.setEditable(true);
        }
      }
    }
  }

  private async awaitCurrent(token: number): Promise<void> {
    while (token === this.token && this.currentTasks.length > 0) {
      const batch = this.currentTasks.slice();
      await Promise.all(batch);
      if (token !== this.token) {
        return;
      }
      this.currentTasks = this.currentTasks.filter((task) => !batch.includes(task));
      if (this.activeGroup) {
        this.startReadyParallels();
      }
    }
  }

  private startEvent(event: TutorEvent): void {
    if (!event.parallelWithPrev) {
      this.board.clearCurrent();
    }
    this.lastEventId.set(event.id);
    if (event.type === 'ask_user') {
      const text = event.text ?? '';
      this.session.recordSay(text);
      this.transcript.set(text);
      const handle = this.speakLine(text);
      this.noteSpeech(handle);
      if (this.replayMode) {
        this.currentTasks.push(handle.finished);
        return;
      }
      this.waitingForUser.set(true);
      this.pausedForStudent.set(true);
      this.editor.setEditable(true);
      this.currentTasks.push(
        handle.finished.then(() => this.waitForAnswer()),
      );
      return;
    }
    if (event.type === 'say') {
      const text = event.text ?? '';
      this.session.recordSay(text);
      this.transcript.set(text);
      const handle = this.speakLine(text);
      this.noteSpeech(handle);
      this.currentTasks.push(handle.finished);
      return;
    }
    if (event.type === 'editor_type') {
      this.pausedForStudent.set(false);
      this.editor.setEditable(false);
      this.editor.setLanguage(event.language ?? 'plaintext');
      this.editor.setFile(event.file);
      this.currentTasks.push(this.editor.type(event.code ?? '', this.durationFor(event, this.speechMs)));
      return;
    }
    if (event.type === 'highlight') {
      this.editor.highlight(event.lines ?? []);
      return;
    }
    if (event.type === 'board_write') {
      this.currentTasks.push(this.playBoardGroup([event], this.token));
      return;
    }
    if (event.type === 'run') {
      if (this.replayMode) {
        return;
      }
      this.currentTasks.push(
        this.runner.run({ file: event.file }).then((record) => {
          if (!this.replayMode) {
            this.liveRunHandler?.(record);
          }
          return record;
        }),
      );
    }
  }

  private speakLine(text: string): SpeechHandle {
    if (this.silentReplay) {
      return {
        estimatedDurationMs: 400,
        durationMs: 400,
        started: Promise.resolve(),
        finished: Promise.resolve(),
      };
    }
    return this.audio.speak(text);
  }

  private noteSpeech(handle: SpeechHandle): void {
    this.speechMs = handle.estimatedDurationMs;
    this.speechStarted = handle.started.then(() => {
      this.speechMs = handle.durationMs;
    });
  }

  private async playBoardGroup(writes: TutorEvent[], token: number): Promise<void> {
    if (this.speechStarted) {
      await this.speechStarted;
    }
    if (token !== this.token) {
      return;
    }
    if (writes[0] && !writes[0].parallelWithPrev) {
      this.board.clearCurrent();
    }
    const durations = splitBoardWriteDurations(writes, this.speechMs);
    for (let i = 0; i < writes.length; i++) {
      if (token !== this.token) {
        return;
      }
      const event = writes[i];
      const mode: BoardMode = event.mode ?? 'text';
      const emphasis = normalizeEmphasis(event.emphasis);
      const content = event.content ?? '';
      this.lastEventId.set(event.id);
      this.session.recordBoard(mode, content, emphasis);
      const duration = durations[i] ?? 180;
      const write = this.boardWriteChain.then(() => this.board.write(mode, content, duration, { emphasis }));
      this.boardWriteChain = write.then(
        () => undefined,
        () => undefined,
      );
      await write;
    }
  }

  private waitForAnswer(): Promise<void> {
    if (!this.waitingForUser()) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const previous = this.userReply;
      this.userReply = () => {
        previous?.();
        resolve();
      };
    });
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

function filesFromEvents(events: readonly TutorEvent[]): LessonFile[] {
  let files: LessonFile[] = [];
  for (const event of events) {
    if (event.type !== 'editor_type') {
      continue;
    }
    const path = lessonFilePath(event.file, event.language);
    const content = event.code ?? '';
    files = upsertFile(files, {
      path,
      language: event.language ?? 'plaintext',
      content,
      tutorContent: content,
    });
  }
  return files;
}
