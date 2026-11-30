import { afterNextRender, Component, ElementRef, inject, viewChild } from '@angular/core';
import { EditorService } from './editor.service';

@Component({
  selector: 'app-editor',
  template: '<div #host class="host"></div>',
  styles: `
    :host {
      display: block;
      min-height: 0;
      height: 100%;
    }
    .host {
      height: 100%;
    }
  `,
})
export class EditorPane {
  private readonly editor = inject(EditorService);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');

  constructor() {
    afterNextRender(() => {
      void this.editor.attach(this.host().nativeElement);
    });
  }
}
