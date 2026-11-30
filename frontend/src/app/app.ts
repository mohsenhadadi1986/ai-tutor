import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { BoardPane } from './board-pane';
import { EditorPane } from './editor-pane';
import { TerminalPane } from './terminal-pane';
import { EditorService } from './editor.service';
import { buildLessonZip, lessonFileName, loadLessonFont, saveBlob } from './lesson-export';
import { LessonClientService } from './lesson-client.service';
import { LessonSessionService } from './lesson-session.service';
import { OrchestratorService } from './orchestrator.service';
import { SavedLessonDetail } from './saved-lessons';
import { SavedLessonsList } from './saved-lessons-list';
import { toLessonFiles } from './saved-lessons.service';
import { SpeechService } from './speech.service';

@Component({
  selector: 'app-root',
  imports: [BoardPane, EditorPane, TerminalPane, SavedLessonsList],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly orchestrator = inject(OrchestratorService);
  private readonly lessons = inject(LessonClientService);
  private readonly editor = inject(EditorService);
  private readonly session = inject(LessonSessionService);
  private readonly speech = inject(SpeechService);
  protected readonly playing = this.orchestrator.playing;
  protected readonly spoken = this.session.spoken;
  protected readonly waitingForUser = this.orchestrator.waitingForUser;
  protected readonly editorShare = signal(70);
  private readonly talkLog = viewChild<ElementRef<HTMLElement>>('talkLog');
  protected readonly sessionOpen = this.lessons.sessionOpen;
  protected readonly listening = this.speech.listening;
  protected readonly error = this.lessons.error;
  protected readonly title = this.lessons.title;
  protected readonly question = signal('');
  protected readonly exporting = signal(false);
  protected readonly canDownload = computed(
    () => this.session.hasContent() || this.editor.files().length > 0,
  );
  protected readonly topic = signal(
    "I'm going to build a Java (Spring Boot) backend and an Angular frontend.",
  );

  constructor() {
    effect(() => {
      this.spoken();
      queueMicrotask(() => {
        const el = this.talkLog()?.nativeElement;
        if (el) {
          el.scrollTop = el.scrollHeight;
        }
      });
    });
  }

  protected workRows(): string {
    const editor = this.editorShare();
    return `minmax(0, ${editor}fr) 6px minmax(4.5rem, ${100 - editor}fr)`;
  }

  protected startSplit(event: PointerEvent): void {
    event.preventDefault();
    const work = (event.currentTarget as HTMLElement).parentElement;
    if (!work) {
      return;
    }
    const onMove = (move: PointerEvent) => {
      const rect = work.getBoundingClientRect();
      if (rect.height <= 0) {
        return;
      }
      const pct = Math.round(((move.clientY - rect.top) / rect.height) * 100);
      this.editorShare.set(Math.min(88, Math.max(45, pct)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  protected teach(event: Event): void {
    event.preventDefault();
    this.lessons.start(this.topic());
  }

  protected openSaved(detail: SavedLessonDetail): void {
    this.speech.abort();
    this.lessons.interrupt();
    this.topic.set(detail.topic);
    this.lessons.title.set(detail.topic);
    this.lessons.error.set('');
    this.lessons.rememberLesson(detail.id);
    this.orchestrator.restoreSaved(detail.events, toLessonFiles(detail.files));
  }

  protected interrupt(): void {
    this.speech.abort();
    this.lessons.interrupt();
  }

  protected askPlaceholder(): string {
    if (this.waitingForUser()) {
      return 'Type or speak your answer…';
    }
    if (this.listening()) {
      return this.speech.transcript() || 'Listening…';
    }
    if (this.speech.supported) {
      return 'Ask a question, or press Mic';
    }
    return 'Ask a question (typed)';
  }

  protected canSubmitQuestion(): boolean {
    return this.sessionOpen() && this.question().trim().length > 0;
  }

  protected canListen(): boolean {
    return this.speech.supported && this.sessionOpen();
  }

  protected submitQuestion(event: Event): void {
    event.preventDefault();
    const text = this.question().trim();
    if (!text) {
      return;
    }
    this.speech.abort();
    if (this.waitingForUser()) {
      this.lessons.answer(text);
    } else {
      this.lessons.ask(text);
    }
    this.question.set('');
  }

  protected toggleMic(): void {
    if (!this.canListen()) {
      return;
    }
    if (this.listening()) {
      this.speech.abort();
      return;
    }
    void this.speech
      .listen(() => {
        if (!this.waitingForUser()) {
          this.lessons.prepareAsk();
        }
      })
      .then((text) => {
        this.question.set(text);
        if (this.waitingForUser()) {
          this.lessons.answer(text);
        } else {
          this.lessons.ask(text);
        }
        this.question.set('');
      })
      .catch(() => {
        // aborted, no-speech, or unsupported — typed Ask still works
      });
  }

  protected async download(): Promise<void> {
    if (!this.canDownload() || this.exporting()) {
      return;
    }
    this.exporting.set(true);
    try {
      const fontBytes = await loadLessonFont();
      const blob = await buildLessonZip(
        {
          title: this.title(),
          spoken: this.session.spoken(),
          board: this.session.boardNotes(),
          files: this.editor.files(),
          runs: this.session.runs(),
        },
        { fontBytes },
      );
      saveBlob(blob, lessonFileName(this.title()));
    } catch {
      this.lessons.error.set('Could not build the lesson zip.');
    } finally {
      this.exporting.set(false);
    }
  }
}
