import { afterNextRender, Component, computed, effect, ElementRef, inject, viewChild } from '@angular/core';
import { BOARD_PAD_X, BOARD_VIEW_WIDTH } from './board-text';
import { BoardService } from './board.service';
import { ClassroomService } from './classroom.service';

@Component({
  selector: 'app-board',
  templateUrl: './board-pane.html',
  styleUrl: './board-pane.css',
})
export class BoardPane {
  private readonly board = inject(BoardService);
  private readonly chrome = inject(ClassroomService);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly host = viewChild<ElementRef<HTMLElement>>('host');
  protected readonly marks = this.board.marks;
  protected readonly viewWidth = BOARD_VIEW_WIDTH;
  protected readonly padX = BOARD_PAD_X;
  protected readonly maximized = computed(() => this.chrome.stageMax() === 'board');
  protected readonly fullscreen = computed(() => this.chrome.fullscreen() === 'board');
  protected readonly height = computed(() => {
    const marks = this.marks();
    if (marks.length === 0) {
      return 240;
    }
    const last = marks[marks.length - 1];
    return Math.max(240, last.top + last.height + 24);
  });

  constructor() {
    afterNextRender(() => {
      this.chrome.registerBoard(this.host()?.nativeElement ?? null);
    });
    effect(() => {
      this.marks();
      this.height();
      queueMicrotask(() => {
        const el = this.scroller()?.nativeElement;
        if (el) {
          el.scrollTop = el.scrollHeight;
        }
      });
    });
  }

  protected toggleMaximize(): void {
    this.chrome.maximize('board');
  }

  protected toggleFullscreen(): void {
    this.chrome.toggleFullscreen('board');
  }
}
