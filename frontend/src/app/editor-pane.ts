import { afterNextRender, Component, computed, ElementRef, inject, viewChild } from '@angular/core';
import { CodeRunnerService } from './code-runner.service';
import { dirNameOf, fileNameOf, hasUserEdits } from './lesson-files';
import { EditorService } from './editor.service';
import { LessonClientService } from './lesson-client.service';
import { OrchestratorService } from './orchestrator.service';

@Component({
  selector: 'app-editor',
  template: `
    <section class="wrap" [class.with-tree]="files().length > 0">
      @if (files().length > 0) {
        <nav class="tree" aria-label="Lesson files">
          <p class="label">Files</p>
          <div class="tabs">
            @for (item of files(); track item.path) {
              <button
                type="button"
                class="file"
                [class.active]="item.path === activePath()"
                [class.edited]="isEdited(item.path)"
                (click)="select(item.path)"
              >
                <span class="name">{{ fileName(item.path) }}{{ isEdited(item.path) ? ' •' : '' }}</span>
                @if (dirOf(item.path)) {
                  <span class="dir">{{ dirOf(item.path) }}</span>
                }
              </button>
            }
          </div>
        </nav>
      }
      <div class="editor">
        <div class="bar">
          <p class="label">{{ file() || 'Editor' }}</p>
          <span class="mode" [class.your-turn]="studentTurn()">{{ modeLabel() }}</span>
          @if (canTakeTurn()) {
            <button type="button" class="turn" (click)="yourTurn()">Your turn</button>
          }
          <button
            type="button"
            class="check"
            (click)="check()"
            [disabled]="!canCheck()"
          >
            Check my code
          </button>
          <button
            type="button"
            class="run"
            (click)="run()"
            [disabled]="!canRun()"
          >
            Run
          </button>
        </div>
        <div #host class="host"></div>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-height: 0;
      height: 100%;
    }
    .wrap {
      height: 100%;
      min-height: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }
    .wrap.with-tree {
      grid-template-columns: minmax(9.5rem, 12.5rem) minmax(0, 1fr);
    }
    .tree,
    .editor {
      min-height: 0;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .tabs {
      min-height: 0;
      flex: 1;
      overflow: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .file {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      width: 100%;
      border: 0;
      border-radius: 8px;
      padding: 8px 10px;
      text-align: left;
      color: #c5d0de;
      background: #1a2230;
      cursor: pointer;
      font: inherit;
    }
    .file.active {
      color: #1c1408;
      background: #f5c16c;
    }
    .file.edited:not(.active) {
      box-shadow: inset 0 0 0 1px #f5c16c;
    }
    .name {
      font-size: 13px;
      font-weight: 650;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 100%;
    }
    .dir {
      font-size: 11px;
      opacity: 0.75;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 100%;
    }
    .bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      min-width: 0;
    }
    .label {
      margin: 0;
      color: #9aa6b8;
      font-size: 12px;
      letter-spacing: 0.04em;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
      flex: 1;
    }
    .mode {
      flex: 0 0 auto;
      font-size: 11px;
      letter-spacing: 0.04em;
      color: #9aa6b8;
      white-space: nowrap;
    }
    .mode.your-turn {
      color: #f5c16c;
      font-weight: 650;
    }
    .turn,
    .check,
    .run {
      flex: 0 0 auto;
      border: 0;
      border-radius: 999px;
      padding: 4px 12px;
      font: inherit;
      font-size: 12px;
      font-weight: 650;
      cursor: pointer;
    }
    .run {
      color: #1c1408;
      background: #f5c16c;
    }
    .turn,
    .check {
      color: #e7ecf3;
      background: transparent;
      box-shadow: inset 0 0 0 1px #3d4b60;
    }
    .turn:disabled,
    .check:disabled,
    .run:disabled {
      cursor: default;
      opacity: 0.45;
    }
    .host {
      min-height: 0;
      flex: 1;
    }
    @media (max-width: 860px) {
      .wrap.with-tree {
        grid-template-columns: 1fr;
        grid-template-rows: auto minmax(0, 1fr);
      }
      .tabs {
        flex-direction: row;
        overflow-x: auto;
        flex: 0 0 auto;
      }
      .file {
        min-width: 9rem;
        width: auto;
      }
    }
  `,
})
export class EditorPane {
  private readonly editor = inject(EditorService);
  private readonly runner = inject(CodeRunnerService);
  private readonly orchestrator = inject(OrchestratorService);
  private readonly lessons = inject(LessonClientService);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  protected readonly file = this.editor.file;
  protected readonly files = this.editor.files;
  protected readonly activePath = this.editor.activePath;
  protected readonly studentTurn = computed(() => this.orchestrator.studentCanEdit());
  protected readonly canRun = computed(
    () => this.files().length > 0 && !this.runner.running() && this.studentTurn(),
  );
  protected readonly canCheck = computed(() => {
    const files = this.files().length;
    const turn = this.studentTurn();
    return files > 0 && turn && this.lessons.canReview();
  });
  protected readonly canTakeTurn = computed(
    () => this.files().length > 0 && this.orchestrator.playing() && !this.studentTurn(),
  );

  constructor() {
    afterNextRender(() => {
      void this.editor.attach(this.host().nativeElement);
    });
    this.editor.onUserEdit(() => {
      if (this.orchestrator.playing() && !this.studentTurn()) {
        this.lessons.pauseForStudent();
      }
    });
  }

  protected modeLabel(): string {
    if (this.editor.typing()) {
      return 'Tutor is typing';
    }
    if (this.studentTurn()) {
      return 'Your turn';
    }
    if (this.orchestrator.playing()) {
      return 'Tutor is teaching';
    }
    return '';
  }

  protected yourTurn(): void {
    if (!this.canTakeTurn()) {
      return;
    }
    this.lessons.pauseForStudent();
  }

  protected check(): void {
    if (!this.canCheck()) {
      return;
    }
    this.lessons.review(this.orchestrator.waitingForUser() ? 'exercise' : 'check');
  }

  protected async run(): Promise<void> {
    if (!this.canRun()) {
      return;
    }
    const record = await this.runner.run();
    if (record.status === 'error' && this.lessons.canReview()) {
      this.lessons.review('run_error');
    }
  }

  protected isEdited(path: string): boolean {
    const file = this.files().find((item) => item.path === path);
    return !!file && hasUserEdits(file);
  }

  protected select(path: string): void {
    this.editor.select(path);
  }

  protected fileName(path: string): string {
    return fileNameOf(path);
  }

  protected dirOf(path: string): string {
    return dirNameOf(path);
  }
}
