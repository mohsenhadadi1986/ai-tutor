import { Component, inject } from '@angular/core';
import { BoardPane } from './board-pane';
import { EditorPane } from './editor-pane';
import { twoSumLesson } from './lessons/two-sum';
import { OrchestratorService } from './orchestrator.service';

@Component({
  selector: 'app-root',
  imports: [BoardPane, EditorPane],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly orchestrator = inject(OrchestratorService);
  protected readonly playing = this.orchestrator.playing;
  protected readonly transcript = this.orchestrator.transcript;

  protected play(): void {
    void this.orchestrator.play(twoSumLesson);
  }

  protected interrupt(): void {
    this.orchestrator.interrupt();
  }
}
