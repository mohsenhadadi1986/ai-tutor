import { Inject, Injectable, InjectionToken, Optional, signal } from '@angular/core';
import { LessonSocket, openLessonSocket } from './lesson-socket';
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

  private socket: LessonSocket | null = null;
  private live = false;
  private readonly openSocket: LessonSocketFactory;

  constructor(
    private readonly orchestrator: OrchestratorService,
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
      if (this.socket === socket && this.live) {
        this.orchestrator.endLive();
        this.live = false;
      }
    };
  }

  interrupt(): void {
    const socket = this.socket;
    this.socket = null;
    this.live = false;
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
      this.live = false;
      this.orchestrator.endLive();
      this.socket?.close();
      this.socket = null;
      return;
    }
    if (message.type === 'error') {
      this.fail(message.message || 'The tutor could not finish this lesson.');
    }
  }

  private fail(message: string): void {
    this.error.set(message);
    this.live = false;
    this.orchestrator.endLive();
    this.socket?.close();
    this.socket = null;
  }
}
