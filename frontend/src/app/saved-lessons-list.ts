import { Component, effect, inject, output, signal } from '@angular/core';
import { LessonClientService } from './lesson-client.service';
import { SavedLessonDetail, SavedLessonSummary } from './saved-lessons';
import { SavedLessonsService } from './saved-lessons.service';

@Component({
  selector: 'app-saved-lessons',
  template: `
    <section class="library">
      <div class="bar">
        <h2>My lessons</h2>
        <button type="button" (click)="refresh()">Refresh</button>
      </div>
      @if (error()) {
        <p class="err" role="alert">{{ error() }}</p>
      }
      @if (items().length === 0) {
        <p class="empty">No saved lessons yet.</p>
      } @else {
        <ul>
          @for (item of items(); track item.id) {
            <li>
              <button type="button" class="open" (click)="open(item)">
                <span class="topic">{{ item.topic }}</span>
                <time>{{ when(item.createdAt) }}</time>
              </button>
              <button type="button" class="del" (click)="remove(item, $event)">Delete</button>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .library {
      min-width: 0;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    h2 {
      margin: 0;
      flex: 1;
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #9aa6b8;
      font-weight: 650;
    }
    .bar button,
    .del {
      border: 0;
      border-radius: 999px;
      padding: 4px 10px;
      font: inherit;
      font-size: 12px;
      font-weight: 650;
      color: #e7ecf3;
      background: transparent;
      box-shadow: inset 0 0 0 1px #3d4b60;
      cursor: pointer;
    }
    ul {
      list-style: none;
      margin: 8px 0 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 8.5rem;
      overflow: auto;
    }
    li {
      display: flex;
      gap: 6px;
      min-width: 0;
    }
    .open {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      border: 0;
      border-radius: 10px;
      padding: 8px 12px;
      font: inherit;
      text-align: left;
      color: #e7ecf3;
      background: #1a2230;
      cursor: pointer;
    }
    .topic {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 650;
    }
    time {
      color: #9aa6b8;
      font-size: 12px;
    }
    .empty,
    .err {
      margin: 8px 0 0;
      color: #9aa6b8;
      font-size: 13px;
    }
    .err {
      color: #f0b4b4;
    }
  `,
})
export class SavedLessonsList {
  private readonly api = inject(SavedLessonsService);
  private readonly live = inject(LessonClientService);
  readonly opened = output<SavedLessonDetail>();
  readonly items = signal<SavedLessonSummary[]>([]);
  readonly error = signal('');

  constructor() {
    effect(() => {
      if (!this.live.sessionOpen()) {
        void this.refresh();
      }
    });
  }

  async refresh(): Promise<void> {
    try {
      this.items.set(await this.api.list());
      this.error.set('');
    } catch {
      this.error.set('Could not load saved lessons.');
    }
  }

  async open(item: SavedLessonSummary): Promise<void> {
    try {
      this.opened.emit(await this.api.get(item.id));
      this.error.set('');
    } catch {
      this.error.set('Could not open that lesson.');
    }
  }

  async remove(item: SavedLessonSummary, event: Event): Promise<void> {
    event.stopPropagation();
    try {
      await this.api.delete(item.id);
      this.items.update((items) => items.filter((row) => row.id !== item.id));
      this.error.set('');
    } catch {
      this.error.set('Could not delete that lesson.');
    }
  }

  protected when(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
  }
}
