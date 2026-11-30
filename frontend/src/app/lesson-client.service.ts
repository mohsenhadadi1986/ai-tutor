import { Inject, Injectable, InjectionToken, Optional, signal } from '@angular/core';
import { EditorService } from './editor.service';
import { LessonSocket, openLessonSocket } from './lesson-socket';
import { LessonSessionService } from './lesson-session.service';
import { OrchestratorService } from './orchestrator.service';
import { TutorEvent } from './tutor-event';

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

  private socket: LessonSocket | null = null;
  private live = false;
  private pendingFollowUp = false;
  private readonly openSocket: LessonSocketFactory;

  constructor(
    private readonly orchestrator: OrchestratorService,
    private readonly editor: EditorService,
    private readonly session: LessonSessionService,
    @Optional() @Inject(LESSON_SOCKET_FACTORY) openSocket?: LessonSocketFactory,
  ) {
    this.openSocket = openSocket ?? openLessonSocket;
  }

  start(topic: string): void {
    const trimmed = topic.trim();
    if (!trimmed) {
      this.error.set('Enter a topic to learn.');
      return;
    }
    this.interrupt();
    this.error.set('');
    this.title.set(trimmed);
    this.live = true;
    this.sessionOpen.set(true);
    this.orchestrator.beginLive();
    const socket = this.openSocket();
    this.socket = socket;
    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'start', topic: trimmed }));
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

  canAsk(): boolean {
    return this.live && this.socket !== null;
  }

  private snapshot(question: string): Record<string, unknown> {
    return {
      type: 'ask',
      question,
      lastEventId: this.orchestrator.lastEventId(),
      files: this.editor.files(),
      board: this.session.boardNotes(),
      spoken: this.session.spoken().slice(-8),
    };
  }

  private handleMessage(raw: string): void {
    let message: { type?: string; event?: TutorEvent; message?: string };
    try {
      message = JSON.parse(raw) as { type?: string; event?: TutorEvent; message?: string };
    } catch {
      return;
    }
    if (message.type === 'event' && message.event) {
      this.orchestrator.enqueue(message.event);
      return;
    }
    if (message.type === 'done') {
      this.orchestrator.endLive();
      return;
    }
    if (message.type === 'error') {
      this.fail(message.message || 'The tutor could not finish this lesson.');
    }
  }

  private fail(message: string): void {
    this.error.set(message);
    this.live = false;
    this.sessionOpen.set(false);
    this.pendingFollowUp = false;
    this.orchestrator.endLive();
    this.socket?.close();
    this.socket = null;
  }
}
