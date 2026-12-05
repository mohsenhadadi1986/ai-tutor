import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { ImportedProject, projectSummary, readBrowserFiles } from './project-import';
import { ProjectService } from './project.service';

@Component({
  selector: 'app-project-panel',
  template: `
    <section class="project">
      <div class="head">
        <p class="heading">Use my project</p>
        @if (summary()) {
          <button type="button" class="clear" (click)="clear()" [disabled]="disabled()">Clear</button>
        }
      </div>
      @if (summary()) {
        <p class="using">Using {{ summary() }}</p>
      }
      <div class="panel" [class.busy]="busy()">
        <p class="hint">Upload a zip, pick a folder, or paste a public GitHub URL. Build folders are skipped.</p>
        <div class="row">
          <button type="button" (click)="pickZip()" [disabled]="busy() || disabled()">Upload .zip</button>
          <button type="button" (click)="pickFolder()" [disabled]="busy() || disabled()">Choose folder</button>
        </div>
        <input #zipInput class="hidden" type="file" accept=".zip,application/zip" (change)="onZip($event)" />
        <input
          #folderInput
          class="hidden"
          type="file"
          webkitdirectory
          multiple
          (change)="onFolder($event)"
        />
        <form class="github" (submit)="onGithub($event)">
          <label>
            <span class="sr">Public GitHub repo URL</span>
            <input
              type="url"
              [value]="github()"
              (input)="github.set($any($event.target).value)"
              placeholder="https://github.com/owner/repo"
              [disabled]="busy() || disabled()"
            />
          </label>
          <button type="submit" [disabled]="busy() || disabled() || !github().trim()">Fetch</button>
        </form>
        @if (error()) {
          <p class="fail" role="alert">{{ error() }}</p>
        }
      </div>
    </section>
  `,
  styles: `
    .project {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .heading {
      margin: 0;
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--text-muted);
      font-weight: 650;
    }
    .clear,
    .panel button {
      border: 0;
      border-radius: 999px;
      padding: 10px 16px;
      font: inherit;
      font-weight: 650;
      cursor: pointer;
      color: var(--text);
      background: transparent;
      box-shadow: inset 0 0 0 1px var(--border);
    }
    .clear:focus-visible,
    .panel button:focus-visible,
    .github input:focus-visible {
      outline: 2px solid var(--focus);
      outline-offset: 2px;
    }
    .using {
      margin: 0;
      color: var(--text-muted);
      font-size: 13px;
    }
    .panel {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--surface-2);
    }
    .hint {
      margin: 0;
      color: var(--text-muted);
      font-size: 13px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .github {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 8px;
    }
    .github label {
      display: block;
      min-width: 0;
    }
    .github button {
      width: 100%;
    }
    .github input {
      box-sizing: border-box;
      width: 100%;
      border: 0;
      border-radius: 999px;
      padding: 10px 16px;
      font: inherit;
      color: var(--text);
      background: var(--editor-bg);
      box-shadow: inset 0 0 0 1px var(--border);
    }
    .hidden {
      display: none;
    }
    .fail {
      margin: 0;
      color: var(--danger);
    }
    .sr {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
    button:disabled {
      cursor: default;
      opacity: 0.45;
    }
  `,
})
export class ProjectPanel {
  private readonly projects = inject(ProjectService);
  readonly disabled = input(false);
  readonly imported = output<ImportedProject>();
  readonly cleared = output<void>();
  private readonly zipInput = viewChild<ElementRef<HTMLInputElement>>('zipInput');
  private readonly folderInput = viewChild<ElementRef<HTMLInputElement>>('folderInput');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly github = signal('');
  protected readonly summary = signal('');

  protected pickZip(): void {
    this.zipInput()?.nativeElement.click();
  }

  protected pickFolder(): void {
    this.folderInput()?.nativeElement.click();
  }

  protected clear(): void {
    this.summary.set('');
    this.error.set('');
    this.cleared.emit();
  }

  protected async onZip(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    await this.run(() => this.projects.importZip(file));
  }

  protected async onFolder(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const list = input.files;
    input.value = '';
    if (!list?.length) {
      return;
    }
    const read = await readBrowserFiles(list);
    if (!read.files.length) {
      this.error.set('No usable source files found.');
      return;
    }
    await this.run(() => this.projects.importFolder(read.label, read.files));
  }

  protected async onGithub(event: Event): Promise<void> {
    event.preventDefault();
    const url = this.github().trim();
    if (!url) {
      return;
    }
    await this.run(() => this.projects.importGithub(url));
  }

  private async run(work: () => Promise<ImportedProject>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      const project = await work();
      this.summary.set(projectSummary(project));
      this.imported.emit(project);
    } catch (err) {
      this.error.set(messageOf(err));
    } finally {
      this.busy.set(false);
    }
  }
}

function messageOf(err: unknown): string {
  const error = err as { error?: { message?: string }; message?: string };
  return error?.error?.message || error?.message || 'Could not import that project.';
}
