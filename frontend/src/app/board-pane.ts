import { Component, computed, effect, ElementRef, inject, viewChild } from '@angular/core';
import { BOARD_TEXT_LINE_HEIGHT, BOARD_VIEW_WIDTH } from './board-text';
import { BoardService } from './board.service';

@Component({
  selector: 'app-board',
  templateUrl: './board-pane.html',
  styleUrl: './board-pane.css',
})
export class BoardPane {
  private readonly board = inject(BoardService);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  protected readonly marks = this.board.marks;
  protected readonly lineHeight = BOARD_TEXT_LINE_HEIGHT;
  protected readonly viewWidth = BOARD_VIEW_WIDTH;
  protected readonly height = computed(() => {
    const marks = this.marks();
    if (marks.length === 0) {
      return 240;
    }
    const last = marks[marks.length - 1];
    return Math.max(240, last.top + last.height + 24);
  });

  constructor() {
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
}
