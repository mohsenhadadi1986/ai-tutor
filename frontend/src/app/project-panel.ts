import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { ImportedProject, projectSummary, readBrowserFiles } from './project-import';
import { ProjectService } from './project.service';

@Component({
  selector: 'app-project-panel',
  template: `
    <div class="project">
      <button
        type="button"
        class="toggle"
        (click)="toggle()"
        [disabled]="disabled()"
        [class.open]="open()"
        [attr.aria-expanded]="open()"
      >
        Use my project
      </button>
      @if (summary()) {
        <p class="using">Using {{ summary() }}</p>
        <button type="button" class="clear" (click)="clear()" [disabled]="disabled()">Clear</button>
      }
    </div>
    @if (open()) {
      <div class="panel" [class.busy]="busy()">
        <p class="hint">Upload a zip, pick a folder, or paste a public GitHub URL. Build folders are skipped.</p>
        <div class="row">
          <button type="button" (click)="pickZip()" [disabled]="busy()">Upload .zip</button>
          <button type="button" (click)="pickFolder()" [disabled]="busy()">Choose folder</button>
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
              [disabled]="busy()"
            />
          </label>
          <button type="submit" [disabled]="busy() || !github().trim()">Fetch</button>
        </form>
        @if (error()) {
          <p class="fail" role="alert">{{ error() }}</p>
        }
      </div>
    }
  `,
  styles: `
    .project {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .toggle,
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
    .toggle:focus-visible,
    .clear:focus-visible,
    .panel button:focus-visible,
    .github input:focus-visible {
      outline: 2px solid var(--focus);
      outline-offset: 2px;
    }
    .toggle.open {
      color: var(--accent-ink);
      background: var(--accent);
      box-shadow: none;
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
      flex-wrap: wrap;
      gap: 8px;
    }
    .github label {
      flex: 1 1 12rem;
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
  protected readonly open = signal(false);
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

  protected toggle(): void {
    this.open.update((on) => !on);
    this.error.set('');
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
      this.open.set(false);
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
