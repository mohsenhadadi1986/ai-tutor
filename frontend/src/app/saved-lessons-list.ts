import { Component, effect, inject, output, signal } from '@angular/core';
import { LessonClientService } from './lesson-client.service';
import { SavedLessonDetail, SavedLessonSummary } from './saved-lessons';
import { SavedLessonsService } from './saved-lessons.service';
import { lessonTimeline } from './spoken-format';

@Component({
  selector: 'app-saved-lessons',
  template: `
    <section class="library" [class.open]="open()">
      <div class="bar">
        <button type="button" class="toggle" (click)="toggle()" [attr.aria-expanded]="open()">
          My lessons
          @if (items().length) {
            <span class="count">{{ items().length }}</span>
          }
        </button>
        @if (open()) {
          <button type="button" (click)="refresh()">Refresh</button>
        }
      </div>
      @if (open()) {
        @if (error()) {
          <p class="err" role="alert">{{ error() }}</p>
        }
        @if (items().length === 0) {
          <p class="empty">No saved lessons yet.</p>
        } @else {
          <ul>
            @for (item of items(); track item.id) {
              <li [class.active]="item.id === activeId()">
                <button type="button" class="item" (click)="openLesson(item)">
                  <span class="topic">{{ item.topic }}</span>
                  <time>{{ when(item.createdAt) }}</time>
                </button>
                <div class="item-actions">
                  <button type="button" class="replay" (click)="replayLesson(item, $event)">Replay</button>
                  <button type="button" class="del" (click)="remove(item, $event)">Delete</button>
                </div>
              </li>
            }
          </ul>
        }
        @if (timeline().length) {
          <div class="timeline" aria-label="Lesson timeline">
            <p class="tl-label">Timeline</p>
            <ol>
              @for (step of timeline(); track $index) {
                <li>{{ step }}</li>
              }
            </ol>
          </div>
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      flex: 0 0 auto;
      min-width: 0;
    }
    .library {
      min-width: 0;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .toggle {
      margin: 0;
      flex: 1;
      display: flex;
      align-items: center;
      gap: 8px;
      border: 0;
      border-radius: 999px;
      padding: 6px 12px;
      font: inherit;
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--text);
      font-weight: 650;
      background: var(--surface-2);
      box-shadow: inset 0 0 0 1px var(--border);
      cursor: pointer;
      text-align: left;
    }
    .toggle:focus-visible,
    button:focus-visible {
      outline: 2px solid var(--focus);
      outline-offset: 2px;
    }
    .count {
      letter-spacing: 0;
      text-transform: none;
      color: var(--accent-ink);
      background: var(--accent);
      border-radius: 999px;
      padding: 0 7px;
      font-size: 11px;
    }
    .bar button:not(.toggle),
    .del,
    .replay {
      border: 0;
      border-radius: 999px;
      padding: 4px 10px;
      font: inherit;
      font-size: 12px;
      font-weight: 650;
      color: var(--text);
      background: transparent;
      box-shadow: inset 0 0 0 1px var(--border);
      cursor: pointer;
    }
    ul {
      list-style: none;
      margin: 8px 0 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 12rem;
      overflow: auto;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      min-width: 0;
    }
    li.active .item {
      box-shadow: inset 0 0 0 1px var(--accent);
    }
    .item {
      flex: 1 1 12rem;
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
      color: var(--text);
      background: var(--surface-2);
      cursor: pointer;
    }
    .topic {
      max-width: 100%;
      overflow-wrap: anywhere;
      white-space: normal;
      font-weight: 650;
    }
    time {
      color: var(--text-muted);
      font-size: 12px;
    }
    .item-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .empty,
    .err {
      margin: 8px 0 0;
      color: var(--text-muted);
      font-size: 13px;
    }
    .err {
      color: var(--danger);
    }
    .timeline {
      margin: 8px 0 0;
      padding: 8px 12px;
      border-radius: 10px;
      background: var(--surface-2);
    }
    .tl-label {
      margin: 0 0 6px;
      color: var(--text-muted);
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      font-weight: 650;
    }
    .timeline ol {
      margin: 0;
      padding: 0 0 0 1.1rem;
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 7rem;
      overflow: auto;
      color: var(--text);
      font-size: 13px;
      line-height: 1.4;
    }
  `,
})
export class SavedLessonsList {
  private readonly api = inject(SavedLessonsService);
  private readonly live = inject(LessonClientService);
  readonly opened = output<SavedLessonDetail>();
  readonly playRequested = output<SavedLessonDetail>();
  readonly items = signal<SavedLessonSummary[]>([]);
  readonly error = signal('');
  readonly open = signal(false);
  readonly activeId = signal('');
  readonly timeline = signal<string[]>([]);

  constructor() {
    effect(() => {
      if (!this.live.sessionOpen()) {
        void this.refresh();
      }
    });
  }

  toggle(): void {
    this.open.update((open) => !open);
  }

  async refresh(): Promise<void> {
    try {
      this.items.set(await this.api.list());
      this.error.set('');
    } catch {
      this.error.set('Could not load saved lessons.');
    }
  }

  async openLesson(item: SavedLessonSummary): Promise<void> {
    try {
      const detail = await this.api.get(item.id);
      this.activeId.set(item.id);
      this.timeline.set(lessonTimeline(detail.events));
      this.opened.emit(detail);
      this.error.set('');
    } catch {
      this.error.set('Could not open that lesson.');
    }
  }

  async replayLesson(item: SavedLessonSummary, event: Event): Promise<void> {
    event.stopPropagation();
    try {
      const detail = await this.api.get(item.id);
      this.activeId.set(item.id);
      this.timeline.set(lessonTimeline(detail.events));
      this.playRequested.emit(detail);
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
      if (this.activeId() === item.id) {
        this.activeId.set('');
        this.timeline.set([]);
      }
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
