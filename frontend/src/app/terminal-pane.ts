import { afterNextRender, Component, computed, ElementRef, inject, viewChild } from '@angular/core';
import { ClassroomService } from './classroom.service';
import { TerminalService } from './terminal.service';

@Component({
  selector: 'app-terminal',
  template: `
    <section class="wrap" [class.collapsed]="!expanded()">
      <div class="bar">
        <p class="label">Terminal</p>
        @if (lastLine()) {
          <code>{{ lastLine() }}</code>
        } @else {
          <span class="hint">{{ expanded() ? '' : 'Output from run appears here.' }}</span>
        }
        <button type="button" class="tool" (click)="chrome.toggleTerminal()">
          {{ expanded() ? 'Collapse' : 'Expand' }}
        </button>
      </div>
      <div class="screen" [class.off]="!expanded()">
        <div #host class="host"></div>
        @if (!attached()) {
          <pre class="buffer">{{ text() || 'Output from run appears here.' }}</pre>
        }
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
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 32px;
      padding: 0 10px;
      border-radius: 10px;
      background: var(--editor-bg);
      box-shadow: inset 0 0 0 1px var(--border);
    }
    .label {
      margin: 0;
      color: var(--text);
      font-size: 11px;
      font-weight: 650;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .hint,
    code {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--text-muted);
      font-size: 12px;
    }
    code {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      color: var(--code-string);
    }
    .tool {
      margin-left: auto;
      height: 26px;
      padding: 0 10px;
      border: 0;
      border-radius: 999px;
      font: inherit;
      font-size: 12px;
      font-weight: 650;
      color: var(--text);
      background: transparent;
      box-shadow: inset 0 0 0 1px var(--border);
      cursor: pointer;
    }
    .screen {
      position: relative;
      min-height: 0;
      flex: 1;
      background: var(--editor-bg);
      border-radius: 10px;
      overflow: hidden;
    }
    .screen.off {
      position: absolute;
      visibility: hidden;
      pointer-events: none;
      width: 0;
      height: 0;
      overflow: hidden;
    }
    .host,
    .buffer {
      position: absolute;
      inset: 0;
    }
    .host {
      padding: 8px;
    }
    .buffer {
      margin: 0;
      padding: 10px 12px;
      overflow: auto;
      color: var(--text);
      font: 13px/1.45 "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      white-space: pre-wrap;
    }
  `,
})
export class TerminalPane {
  private readonly terminal = inject(TerminalService);
  protected readonly chrome = inject(ClassroomService);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  protected readonly text = this.terminal.text;
  protected readonly attached = this.terminal.attached;
  protected readonly expanded = this.chrome.terminalExpanded;
  protected readonly lastLine = computed(() => {
    const lines = this.text().replace(/\x1b\[[0-9;]*m/g, '').trim().split('\n');
    return lines.filter(Boolean).at(-1) ?? '';
  });

  constructor() {
    afterNextRender(() => {
      void this.terminal.attach(this.host().nativeElement);
    });
  }
}
