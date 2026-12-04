import { afterNextRender, Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { BoardService } from './board.service';
import { ClassroomService } from './classroom.service';
import { TerminalFigure, TerminalService } from './terminal.service';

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
      @if (expanded() && figures().length) {
        <ul class="plots" aria-label="Run figures">
          @for (figure of figures(); track figure.id) {
            <li>
              <button type="button" class="thumb" (click)="openFigure(figure)">
                <img [src]="figure.src" [alt]="'Figure ' + figure.id" />
              </button>
              <div class="plot-actions">
                <button type="button" class="tool" (click)="openFigure(figure)">Open large</button>
                <button type="button" class="tool" (click)="pinFigure(figure)">On board</button>
              </div>
            </li>
          }
        </ul>
      }
    </section>
    @if (opened(); as figure) {
      <div class="lightbox" role="dialog" aria-modal="true" aria-label="Figure" (click)="closeFigure()">
        <img [src]="figure.src" [alt]="'Figure ' + figure.id" (click)="$event.stopPropagation()" />
        <div class="lightbox-actions" (click)="$event.stopPropagation()">
          <button type="button" class="tool" (click)="pinFigure(figure)">On board</button>
          <button type="button" class="tool" (click)="closeFigure()">Close</button>
        </div>
      </div>
    }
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
    .plots {
      display: flex;
      gap: 10px;
      margin: 0;
      padding: 0;
      list-style: none;
      overflow-x: auto;
      flex: 0 0 auto;
    }
    .plots li {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 140px;
    }
    .thumb {
      padding: 0;
      border: 0;
      background: #fff;
      border-radius: 8px;
      overflow: hidden;
      cursor: zoom-in;
      box-shadow: inset 0 0 0 1px var(--border);
    }
    .thumb img {
      display: block;
      width: 160px;
      height: 100px;
      object-fit: contain;
    }
    .plot-actions {
      display: flex;
      gap: 6px;
    }
    .lightbox {
      position: fixed;
      inset: 0;
      z-index: 40;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      padding: 24px;
      background: color-mix(in srgb, var(--bg) 72%, transparent);
    }
    .lightbox img {
      max-width: min(960px, 100%);
      max-height: calc(100vh - 96px);
      background: #fff;
      border-radius: 12px;
    }
    .lightbox-actions {
      display: flex;
      gap: 8px;
    }
  `,
})
export class TerminalPane {
  private readonly terminal = inject(TerminalService);
  private readonly board = inject(BoardService);
  protected readonly chrome = inject(ClassroomService);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  protected readonly text = this.terminal.text;
  protected readonly attached = this.terminal.attached;
  protected readonly figures = this.terminal.figures;
  protected readonly expanded = this.chrome.terminalExpanded;
  protected readonly opened = signal<TerminalFigure | null>(null);
  protected readonly lastLine = computed(() => {
    const lines = this.text().replace(/\x1b\[[0-9;]*m/g, '').trim().split('\n');
    return lines.filter(Boolean).at(-1) ?? '';
  });

  constructor() {
    afterNextRender(() => {
      void this.terminal.attach(this.host().nativeElement);
    });
    effect(() => {
      if (this.figures().length) {
        this.chrome.terminalExpanded.set(true);
      }
    });
  }

  protected openFigure(figure: TerminalFigure): void {
    this.opened.set(figure);
  }

  protected closeFigure(): void {
    this.opened.set(null);
  }

  protected pinFigure(figure: TerminalFigure): void {
    this.board.pinFigure(figure.src);
    this.opened.set(null);
  }
}
