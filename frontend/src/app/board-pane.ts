import { Component, computed, inject } from '@angular/core';
import { BoardService } from './board.service';

@Component({
  selector: 'app-board',
  templateUrl: './board-pane.html',
  styleUrl: './board-pane.css',
})
export class BoardPane {
  private readonly board = inject(BoardService);
  protected readonly marks = this.board.marks;
  protected readonly height = computed(() =>
    Math.max(240, this.marks().reduce((max, mark) => Math.max(max, mark.top + 72), 0)),
  );
}
