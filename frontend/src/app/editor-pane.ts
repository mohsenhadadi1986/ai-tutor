import { afterNextRender, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ClassroomService } from './classroom.service';
import { CodeRunnerService } from './code-runner.service';
import { dirNameOf, fileNameOf, hasUserEdits, isUserFile } from './lesson-files';
import { EditorService } from './editor.service';
import { LessonClientService } from './lesson-client.service';
import { confirmInterruptLesson } from './interrupt-confirm';
import { OrchestratorService } from './orchestrator.service';

@Component({
  selector: 'app-editor',
  template: `
    <section class="wrap with-tree" #frame [class.collapsed]="filesCollapsed()" [style.grid-template-columns]="treeColumns()">
      <nav class="tree" aria-label="Lesson files">
        <div class="tree-bar">
          <p class="label">Files</p>
          <button type="button" class="icon" (click)="chrome.toggleFiles()" [attr.aria-expanded]="!filesCollapsed()">
            {{ filesCollapsed() ? 'Show' : 'Hide' }}
          </button>
          <button type="button" class="add" (click)="startCreate()" aria-label="Add file">+</button>
        </div>
        <div class="tabs">
          @if (creating()) {
            <input
              #createInput
              class="name-input"
              type="text"
              [value]="draft()"
              (input)="draft.set($any($event.target).value)"
              (keydown.enter)="commitCreate()"
              (keydown.escape)="cancelCreate()"
              (blur)="commitCreate()"
              placeholder="name.py"
              aria-label="New file name"
            />
          }
          @for (item of files(); track item.path) {
            @if (renaming() === item.path) {
              <input
                class="name-input"
                type="text"
                [value]="renameDraft()"
                (input)="renameDraft.set($any($event.target).value)"
                (keydown.enter)="commitRename(item.path)"
                (keydown.escape)="cancelRename()"
                (blur)="commitRename(item.path)"
                [attr.aria-label]="'Rename ' + fileName(item.path)"
              />
            } @else {
              <div class="row">
                <button
                  type="button"
                  class="file"
                  [class.active]="item.path === activePath()"
                  [class.edited]="isEdited(item.path)"
                  (click)="select(item.path)"
                  [title]="item.path"
                  [attr.aria-current]="item.path === activePath() ? 'true' : null"
                >
                  <span class="name">{{ fileName(item.path) }}{{ isEdited(item.path) ? ' •' : '' }}</span>
                  @if (dirOf(item.path)) {
                    <span class="dir">{{ dirOf(item.path) }}</span>
                  }
                </button>
                @if (isUserCreated(item.path)) {
                  <div class="file-actions">
                    <button type="button" class="icon" (click)="startRename(item.path, $event)" aria-label="Rename file">
                      Rename
                    </button>
                    <button type="button" class="icon" (click)="remove(item.path, $event)" aria-label="Delete file">
                      Delete
                    </button>
                  </div>
                }
              </div>
            }
          }
        </div>
      </nav>
      <button
        type="button"
        class="tree-split"
        (pointerdown)="startTreeSplit($event)"
        aria-label="Resize files column"
      ></button>
      <div class="editor">
        <div class="bar">
          <p class="path">{{ file() || 'Editor' }}</p>
          <span class="mode" [class.your-turn]="studentTurn()">{{ modeLabel() }}</span>
          @if (canTakeTurn()) {
            <button type="button" class="turn" (click)="yourTurn()" title="Your turn (pauses the tutor)">Your turn</button>
          }
          <button
            type="button"
            class="turn"
            (click)="toggleMaximize()"
            [class.on]="maximized()"
            [attr.aria-pressed]="maximized()"
          >
            {{ maximized() ? 'Restore' : 'Maximize' }}
          </button>
          <button
            type="button"
            class="turn"
            (click)="toggleFullscreen()"
            [class.on]="editorFullscreen()"
            [attr.aria-pressed]="editorFullscreen()"
          >
            {{ editorFullscreen() ? 'Exit fullscreen' : 'Fullscreen' }}
          </button>
          <button
            type="button"
            class="check"
            (click)="check()"
            [disabled]="!canCheck()"
            title="Check my code (interrupts the tutor)"
            aria-keyshortcuts="Alt+C"
          >
            Check my code
          </button>
          <button
            type="button"
            class="run"
            (click)="run()"
            [disabled]="!canRun()"
            aria-keyshortcuts="Alt+R"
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
      grid-template-columns: 9rem 6px minmax(0, 1fr);
      gap: 8px;
    }
    .tree,
    .editor {
      min-height: 0;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .tree-bar {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .tree-bar .label {
      flex: 1;
    }
    .add,
    .icon {
      flex: 0 0 auto;
      border: 0;
      border-radius: 999px;
      padding: 2px 8px;
      font: inherit;
      font-size: 12px;
      font-weight: 650;
      color: var(--text);
      background: transparent;
      box-shadow: inset 0 0 0 1px var(--border);
      cursor: pointer;
    }
    .add {
      font-size: 16px;
      line-height: 1;
      padding: 0 8px;
    }
    .tabs {
      min-height: 0;
      flex: 1;
      overflow: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .row {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 4px;
      min-width: 0;
    }
    .file-actions {
      display: flex;
      gap: 4px;
    }
    .file-actions .icon {
      flex: 1;
    }
    .file {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      flex: 1;
      min-width: 0;
      border: 0;
      border-radius: 8px;
      padding: 8px 10px;
      text-align: left;
      color: var(--text-muted);
      background: var(--surface-2);
      cursor: pointer;
      font: inherit;
    }
    .file.active {
      color: var(--accent-ink);
      background: var(--accent);
    }
    .file.edited:not(.active) {
      box-shadow: inset 0 0 0 1px var(--accent);
    }
    .name {
      font-size: 13px;
      font-weight: 650;
      overflow-wrap: anywhere;
      word-break: break-word;
      white-space: normal;
      max-width: 100%;
    }
    .dir {
      font-size: 11px;
      opacity: 0.75;
      overflow-wrap: anywhere;
      word-break: break-word;
      white-space: normal;
      max-width: 100%;
    }
    .tree-split {
      width: 6px;
      min-width: 6px;
      height: 100%;
      padding: 0;
      border: 0;
      border-radius: 999px;
      cursor: ew-resize;
      background: var(--border);
      touch-action: none;
      box-shadow: none;
      color: transparent;
    }
    .tree-split:hover,
    .tree-split:focus-visible {
      background: var(--accent);
    }
    .name-input {
      box-sizing: border-box;
      width: 100%;
      border: 0;
      border-radius: 8px;
      padding: 8px 10px;
      font: inherit;
      font-size: 13px;
      color: var(--text);
      background: var(--surface-2);
      box-shadow: inset 0 0 0 1px var(--accent);
    }
    .bar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      min-width: 0;
    }
    .label,
    .path {
      margin: 0;
      color: var(--text-muted);
      font-size: 11px;
      font-weight: 650;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
      flex: 1;
    }
    .path {
      font-size: 12px;
      letter-spacing: 0.02em;
      text-transform: none;
    }
    .wrap.collapsed .tabs {
      display: none;
    }
    .wrap:fullscreen {
      padding: 12px;
      background: var(--bg);
    }
    .mode {
      flex: 0 0 auto;
      font-size: 11px;
      letter-spacing: 0.04em;
      color: var(--text-muted);
      white-space: nowrap;
    }
    .mode.your-turn {
      color: var(--accent-text);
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
    .run,
    .turn.on {
      color: var(--accent-ink);
      background: var(--accent);
    }
    .turn,
    .check {
      color: var(--text);
      background: transparent;
      box-shadow: inset 0 0 0 1px var(--border);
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
      overflow: hidden;
    }
    @media (max-width: 860px) {
      .wrap {
        grid-template-columns: 1fr !important;
        grid-template-rows: auto minmax(16rem, 1fr);
      }
      .tree-split {
        display: none;
      }
      .tabs {
        flex-direction: row;
        flex-wrap: wrap;
        overflow: visible;
        flex: 0 0 auto;
      }
      .file {
        min-width: 0;
        width: auto;
        max-width: 100%;
      }
      .row {
        min-width: 0;
        max-width: 100%;
      }
    }
  `,
})
export class EditorPane {
  private readonly editor = inject(EditorService);
  private readonly runner = inject(CodeRunnerService);
  private readonly orchestrator = inject(OrchestratorService);
  private readonly lessons = inject(LessonClientService);
  protected readonly chrome = inject(ClassroomService);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly frame = viewChild<ElementRef<HTMLElement>>('frame');
  private readonly createInput = viewChild<ElementRef<HTMLInputElement>>('createInput');
  protected readonly file = this.editor.file;
  protected readonly files = this.editor.files;
  protected readonly activePath = this.editor.activePath;
  protected readonly filesCollapsed = this.chrome.filesCollapsed;
  protected readonly maximized = computed(() => this.chrome.stageMax() === 'editor');
  protected readonly editorFullscreen = computed(() => this.chrome.fullscreen() === 'editor');
  protected readonly filesWidth = signal(160);
  protected readonly creating = signal(false);
  protected readonly draft = signal('');
  protected readonly renaming = signal('');
  protected readonly renameDraft = signal('');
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
      this.chrome.registerEditor(this.frame()?.nativeElement ?? null);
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
    if (!confirmInterruptLesson(this.orchestrator.playing(), false, 'Your turn')) {
      return;
    }
    this.lessons.pauseForStudent();
  }

  protected check(): void {
    if (!this.canCheck()) {
      return;
    }
    if (
      !confirmInterruptLesson(
        this.orchestrator.playing(),
        this.orchestrator.waitingForUser(),
        'Check my code',
      )
    ) {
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

  protected isUserCreated(path: string): boolean {
    return isUserFile(this.files().find((item) => item.path === path));
  }

  protected treeColumns(): string {
    if (this.filesCollapsed()) {
      return '32px 6px minmax(0, 1fr)';
    }
    return `${this.filesWidth()}px 6px minmax(0, 1fr)`;
  }

  protected toggleMaximize(): void {
    this.chrome.maximize('editor');
  }

  protected toggleFullscreen(): void {
    this.chrome.toggleFullscreen('editor');
  }

  protected startTreeSplit(event: PointerEvent): void {
    event.preventDefault();
    const wrap = (event.currentTarget as HTMLElement).parentElement;
    if (!wrap) {
      return;
    }
    const onMove = (move: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      const width = Math.round(move.clientX - rect.left);
      this.filesWidth.set(Math.min(280, Math.max(112, width)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  protected select(path: string): void {
    this.editor.select(path);
  }

  protected startCreate(): void {
    this.cancelRename();
    this.creating.set(true);
    this.draft.set('');
    setTimeout(() => this.createInput()?.nativeElement.focus());
  }

  protected commitCreate(): void {
    if (!this.creating()) {
      return;
    }
    const name = this.draft().trim();
    this.creating.set(false);
    this.draft.set('');
    if (!name) {
      return;
    }
    this.editor.createFile(name);
  }

  protected cancelCreate(): void {
    this.creating.set(false);
    this.draft.set('');
  }

  protected startRename(path: string, event: Event): void {
    event.stopPropagation();
    this.cancelCreate();
    this.renaming.set(path);
    this.renameDraft.set(fileNameOf(path));
  }

  protected commitRename(path: string): void {
    if (this.renaming() !== path) {
      return;
    }
    const name = this.renameDraft().trim();
    this.cancelRename();
    if (!name) {
      return;
    }
    this.editor.renameFile(path, name);
  }

  protected cancelRename(): void {
    this.renaming.set('');
    this.renameDraft.set('');
  }

  protected remove(path: string, event: Event): void {
    event.stopPropagation();
    this.editor.removeFile(path);
  }

  protected fileName(path: string): string {
    return fileNameOf(path);
  }

  protected dirOf(path: string): string {
    return dirNameOf(path);
  }
}
