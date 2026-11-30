import { afterNextRender, Component, ElementRef, inject, viewChild } from '@angular/core';
import { TerminalService } from './terminal.service';

@Component({
  selector: 'app-terminal',
  template: `
    <section class="wrap">
      <p class="label">Terminal</p>
      <div class="screen">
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
      gap: 8px;
    }
    .label {
      margin: 0;
      color: #9aa6b8;
      font-size: 12px;
      letter-spacing: 0.04em;
    }
    .screen {
      position: relative;
      min-height: 0;
      flex: 1;
      background: #121821;
      border-radius: 10px;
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
      color: #d7e0ea;
      font: 13px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      white-space: pre-wrap;
    }
  `,
})
export class TerminalPane {
  private readonly terminal = inject(TerminalService);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  protected readonly text = this.terminal.text;
  protected readonly attached = this.terminal.attached;

  constructor() {
    afterNextRender(() => {
      void this.terminal.attach(this.host().nativeElement);
    });
  }
}
