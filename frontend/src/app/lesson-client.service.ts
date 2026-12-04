import { Inject, Injectable, InjectionToken, Optional, signal } from '@angular/core';
import { CodeRunnerService } from './code-runner.service';
import { EditorService } from './editor.service';
import { persistFilesPayload, reviewFiles } from './lesson-files';
import { LessonSocket, openLessonSocket } from './lesson-socket';
import { LessonSessionService } from './lesson-session.service';
import { OrchestratorService } from './orchestrator.service';
import { SavedLessonsService } from './saved-lessons.service';
import { lessonErrorMessage } from './lesson-errors';
import { elapsedLabel, LessonProgress, progressFromServer } from './lesson-progress';
import { clipRunOutput, formatRunResult } from './code-run';
import { TutorEvent } from './tutor-event';

export type ReviewReason = 'check' | 'run_error' | 'exercise' | 'run_result';

export type LessonSocketFactory = (url?: string) => LessonSocket;

export const LESSON_SOCKET_FACTORY = new InjectionToken<LessonSocketFactory>('LESSON_SOCKET_FACTORY', {
  providedIn: 'root',
  factory: () => openLessonSocket,
});

@Injectable({ providedIn: 'root' })
export class LessonClientService {
  readonly error = signal('');
  readonly title = signal('Lesson');
  readonly sessionOpen = signal(false);
  readonly persistedId = signal('');
  readonly progress = signal<LessonProgress | null>(null);
  readonly elapsedLabel = signal('0s');

  private socket: LessonSocket | null = null;
  private live = false;
  private pendingFollowUp = false;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private elapsedTimer: ReturnType<typeof setInterval> | null = null;
  private progressStarted = 0;
  private readonly openSocket: LessonSocketFactory;
  private readonly saved: SavedLessonsService | null;

  constructor(
    private readonly orchestrator: OrchestratorService,
    private readonly editor: EditorService,
    private readonly session: LessonSessionService,
    private readonly runner: CodeRunnerService,
    @Optional() @Inject(LESSON_SOCKET_FACTORY) openSocket?: LessonSocketFactory,
    @Optional() saved?: SavedLessonsService,
  ) {
    this.openSocket = openSocket ?? openLessonSocket;
    this.saved = saved ?? null;
    this.orchestrator.setLiveRunHandler((record) => this.reportRun(record));
    if (typeof this.editor.onPersistFiles === 'function') {
      this.editor.onPersistFiles(() => this.schedulePersistFiles());
    }
  }

  start(topic: string, projectId?: string): void {
    const trimmed = topic.trim();
    if (!trimmed) {
      this.error.set('Enter a topic to learn.');
      return;
    }
    const kept = this.editor.files().filter((file) => file.origin === 'project');
    this.interrupt();
    this.error.set('');
    this.title.set(trimmed);
    this.persistedId.set('');
    this.beginProgress();
    this.live = true;
    this.sessionOpen.set(true);
    this.orchestrator.beginLive();
    if (kept.length) {
      this.editor.restore(kept);
      this.editor.setEditable(false);
    }
    const socket = this.openSocket();
    this.socket = socket;
    socket.onopen = () => {
      const payload: Record<string, unknown> = { type: 'start', topic: trimmed };
      if (projectId) {
        payload['projectId'] = projectId;
      }
      socket.send(JSON.stringify(payload));
    };
    socket.onmessage = (event) => this.handleMessage(String(event.data));
    socket.onerror = () => {
      if (this.socket === socket) {
        this.fail('Could not reach the tutor backend.');
      }
    };
    socket.onclose = () => {
      if (this.socket === socket) {
        this.socket = null;
        this.live = false;
        this.sessionOpen.set(false);
        this.orchestrator.endLive();
      }
    };
  }

  interrupt(): void {
    this.pendingFollowUp = false;
    this.endProgress();
    this.clearPersistTimer();
    const socket = this.socket;
    this.socket = null;
    this.live = false;
    this.sessionOpen.set(false);
    if (socket) {
      try {
        socket.send(JSON.stringify({ type: 'interrupt' }));
      } catch {
        // already closed
      }
      socket.close();
    }
    this.orchestrator.interrupt();
  }

  prepareAsk(): void {
    if (!this.canAsk() || this.pendingFollowUp || this.orchestrator.waitingForUser()) {
      return;
    }
    this.pendingFollowUp = true;
    this.orchestrator.holdForFollowUp();
  }

  ask(question: string): void {
    const trimmed = question.trim();
    if (!trimmed) {
      this.pendingFollowUp = false;
      return;
    }
    if (!this.canAsk()) {
      this.error.set('Start a lesson before asking a question.');
      return;
    }
    this.error.set('');
    this.beginProgress();
    this.prepareAsk();
    this.pendingFollowUp = false;
    this.socket?.send(JSON.stringify(this.snapshot(trimmed)));
  }

  answer(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    this.pendingFollowUp = false;
    this.orchestrator.provideAnswer(trimmed);
    if (this.socket && this.live) {
      this.socket.send(JSON.stringify({ type: 'answer', text: trimmed }));
    }
  }

  pauseForStudent(): void {
    if (!this.canAsk() || this.orchestrator.studentCanEdit()) {
      this.orchestrator.pauseForStudent();
      return;
    }
    try {
      this.socket?.send(JSON.stringify({ type: 'interrupt' }));
    } catch {
      // already closed
    }
    this.orchestrator.pauseForStudent();
  }

  review(reason: ReviewReason = 'check'): void {
    if (!this.canReview()) {
      this.error.set('Start a lesson before asking the tutor to check your code.');
      return;
    }
    this.sendReview(reason);
  }

  reportRun(record: { status: string }): void {
    if (!this.canAsk() || record.status === 'cancelled' || this.pendingFollowUp) {
      return;
    }
    this.sendReview('run_result');
  }

  private sendReview(reason: ReviewReason): void {
    this.error.set('');
    this.pendingFollowUp = false;
    this.beginProgress();
    this.orchestrator.holdForFollowUp();
    this.socket?.send(JSON.stringify(this.reviewSnapshot(reason)));
  }

  canAsk(): boolean {
    return this.sessionOpen() && this.socket !== null;
  }

  canReview(): boolean {
    const open = this.sessionOpen();
    const files = this.editor.files().length;
    return open && this.socket !== null && files > 0;
  }

  rememberLesson(id: string): void {
    this.persistedId.set(id);
  }

  persistFilesNow(): void {
    this.clearPersistTimer();
    this.persistFiles();
  }

  private schedulePersistFiles(): void {
    this.clearPersistTimer();
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.persistFiles();
    }, 300);
  }

  private clearPersistTimer(): void {
    if (this.persistTimer != null) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
  }

  private persistFiles(): void {
    const files = persistFilesPayload(this.editor.files());
    if (this.socket && this.live) {
      this.socket.send(JSON.stringify({ type: 'files', files }));
      return;
    }
    const id = this.persistedId();
    if (id && this.saved) {
      void this.saved.putFiles(id, files);
    }
  }

  private snapshot(question: string): Record<string, unknown> {
    return {
      type: 'ask',
      question,
      lastEventId: this.orchestrator.lastEventId(),
      files: reviewFiles(this.editor.files()),
      board: this.session.boardNotes(),
      spoken: this.session.spoken().slice(-8),
    };
  }

  private reviewSnapshot(reason: ReviewReason): Record<string, unknown> {
    const lastRun = this.runner.lastResult();
    return {
      type: 'review',
      reason,
      lastEventId: this.orchestrator.lastEventId(),
      activePath: this.editor.activePath() || this.editor.file(),
      files: reviewFiles(this.editor.files()),
      lastRun: lastRun
        ? {
            path: lastRun.path,
            language: lastRun.language,
            stdout: clipRunOutput(lastRun.stdout, 2000),
            stderr: clipRunOutput(lastRun.stderr, 2000),
            status: lastRun.status,
            figureCount: lastRun.figureCount ?? 0,
            summary: formatRunResult(lastRun),
          }
        : null,
      board: this.session.boardNotes(),
      spoken: this.session.spoken().slice(-8),
    };
  }

  private handleMessage(raw: string): void {
    let message: {
      type?: string;
      event?: TutorEvent;
      message?: string;
      sessionId?: string;
      stage?: string;
      percent?: number;
      code?: string;
    };
    try {
      message = JSON.parse(raw) as {
        type?: string;
        event?: TutorEvent;
        message?: string;
        sessionId?: string;
        stage?: string;
        percent?: number;
        code?: string;
      };
    } catch {
      return;
    }
    if (message.type === 'session' && message.sessionId) {
      this.persistedId.set(message.sessionId);
      this.persistFiles();
      return;
    }
    if (message.type === 'progress') {
      this.progress.set(progressFromServer(message));
      if (!this.progressStarted) {
        this.beginProgress(false);
      }
      return;
    }
    if (message.type === 'event' && message.event) {
      this.orchestrator.enqueue(message.event);
      return;
    }
    if (message.type === 'done') {
      this.endProgress();
      this.orchestrator.endLive();
      return;
    }
    if (message.type === 'error') {
      this.fail(lessonErrorMessage(message.code, message.message));
    }
  }

  private fail(message: string): void {
    this.endProgress();
    this.error.set(message);
    this.live = false;
    this.sessionOpen.set(false);
    this.pendingFollowUp = false;
    this.orchestrator.endLive();
    this.socket?.close();
    this.socket = null;
  }

  private beginProgress(reset = true): void {
    if (reset || !this.progress()) {
      this.progress.set(progressFromServer({ stage: 'planning' }));
    }
    if (reset || !this.progressStarted) {
      this.progressStarted = Date.now();
      this.elapsedLabel.set('0s');
    }
    this.clearElapsed();
    this.elapsedTimer = setInterval(() => {
      this.elapsedLabel.set(elapsedLabel(this.progressStarted, Date.now()));
    }, 250);
  }

  private endProgress(): void {
    this.progress.set(null);
    this.progressStarted = 0;
    this.elapsedLabel.set('0s');
    this.clearElapsed();
  }

  private clearElapsed(): void {
    if (this.elapsedTimer != null) {
      clearInterval(this.elapsedTimer);
      this.elapsedTimer = null;
    }
  }
}
