import { Component, computed, inject, signal } from '@angular/core';
import { BoardPane } from './board-pane';
import { EditorPane } from './editor-pane';
import { TerminalPane } from './terminal-pane';
import { EditorService } from './editor.service';
import { buildLessonZip, lessonFileName, loadLessonFont, saveBlob } from './lesson-export';
import { LessonClientService } from './lesson-client.service';
import { LessonSessionService } from './lesson-session.service';
import { OrchestratorService } from './orchestrator.service';

@Component({
  selector: 'app-root',
  imports: [BoardPane, EditorPane, TerminalPane],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly orchestrator = inject(OrchestratorService);
  private readonly lessons = inject(LessonClientService);
  private readonly editor = inject(EditorService);
  private readonly session = inject(LessonSessionService);
  protected readonly playing = this.orchestrator.playing;
  protected readonly transcript = this.orchestrator.transcript;
  protected readonly error = this.lessons.error;
  protected readonly title = this.lessons.title;
  protected readonly exporting = signal(false);
  protected readonly canDownload = computed(
    () => this.session.hasContent() || this.editor.files().length > 0,
  );
  protected readonly topic = signal(
    "I'm going to build a Java (Spring Boot) backend and an Angular frontend.",
  );

  protected teach(event: Event): void {
    event.preventDefault();
    this.lessons.start(this.topic());
  }

  protected interrupt(): void {
    this.lessons.interrupt();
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
