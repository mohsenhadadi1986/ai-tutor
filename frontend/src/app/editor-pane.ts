import { afterNextRender, Component, ElementRef, inject, viewChild } from '@angular/core';
import { EditorService } from './editor.service';

@Component({
  selector: 'app-editor',
  template: `
    <section class="wrap">
      <p class="label">{{ file() || 'Editor' }}</p>
      <div #host class="host"></div>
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
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .label {
      margin: 0;
      color: #9aa6b8;
      font-size: 12px;
      letter-spacing: 0.04em;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .host {
      min-height: 0;
      flex: 1;
    }
  `,
})
export class EditorPane {
  private readonly editor = inject(EditorService);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  protected readonly file = this.editor.file;

  constructor() {
    afterNextRender(() => {
      void this.editor.attach(this.host().nativeElement);
    });
  }
}
