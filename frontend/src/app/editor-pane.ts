import { afterNextRender, Component, ElementRef, inject, viewChild } from '@angular/core';
import { dirNameOf, fileNameOf } from './lesson-files';
import { EditorService } from './editor.service';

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
                (click)="select(item.path)"
              >
                <span class="name">{{ fileName(item.path) }}</span>
                @if (dirOf(item.path)) {
                  <span class="dir">{{ dirOf(item.path) }}</span>
                }
              </button>
            }
          </div>
        </nav>
      }
      <div class="editor">
        <p class="label">{{ file() || 'Editor' }}</p>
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
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  protected readonly file = this.editor.file;
  protected readonly files = this.editor.files;
  protected readonly activePath = this.editor.activePath;

  constructor() {
    afterNextRender(() => {
      void this.editor.attach(this.host().nativeElement);
    });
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
