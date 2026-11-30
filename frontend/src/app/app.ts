import { Component, inject, signal } from '@angular/core';
import { BoardPane } from './board-pane';
import { EditorPane } from './editor-pane';
import { LessonClientService } from './lesson-client.service';
import { OrchestratorService } from './orchestrator.service';

@Component({
  selector: 'app-root',
  imports: [BoardPane, EditorPane],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly orchestrator = inject(OrchestratorService);
  private readonly lessons = inject(LessonClientService);
  protected readonly playing = this.orchestrator.playing;
  protected readonly transcript = this.orchestrator.transcript;
  protected readonly error = this.lessons.error;
  protected readonly title = this.lessons.title;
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
}
