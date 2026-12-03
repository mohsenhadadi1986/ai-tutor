import { afterNextRender, Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { fallbackMathHtml, renderBoardMath } from './board-math';
import { PlotView, plotView } from './board-plot';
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
  private readonly sanitizer = inject(DomSanitizer);
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly host = viewChild<ElementRef<HTMLElement>>('host');
  private readonly math = signal<Map<string, SafeHtml>>(new Map());
  private readonly pendingMath = new Set<string>();
  protected readonly marks = this.board.marks;
  protected readonly maximized = computed(() => this.chrome.stageMax() === 'board');
  protected readonly fullscreen = computed(() => this.chrome.fullscreen() === 'board');

  constructor() {
    afterNextRender(() => {
      this.chrome.registerBoard(this.host()?.nativeElement ?? null);
    });
    effect(() => {
      for (const mark of this.marks()) {
        if (!mark.math || this.pendingMath.has(mark.id) || this.math().has(mark.id)) {
          continue;
        }
        this.pendingMath.add(mark.id);
        this.math.update((map) => new Map(map).set(mark.id, this.sanitizer.bypassSecurityTrustHtml(fallbackMathHtml(mark.content))));
        void renderBoardMath(mark.content).then((html) => {
          this.math.update((map) => new Map(map).set(mark.id, this.sanitizer.bypassSecurityTrustHtml(html)));
        });
      }
    });
    effect(() => {
      const current = this.marks().some((mark) => mark.current);
      this.marks();
      queueMicrotask(() => {
        const root = this.scroller()?.nativeElement;
        if (!root) {
          return;
        }
        const target = root.querySelector<HTMLElement>('.mark.current');
        if (current && target) {
          target.scrollIntoView({ block: 'center', behavior: 'smooth', inline: 'nearest' });
        }
      });
    });
  }

  protected mathHtml(id: string): SafeHtml {
    return this.math().get(id) ?? this.sanitizer.bypassSecurityTrustHtml('');
  }

  protected plotOf(content: string): PlotView | null {
    return plotView(content);
  }

  protected toggleMaximize(): void {
    this.chrome.maximize('board');
  }

  protected toggleFullscreen(): void {
    this.chrome.toggleFullscreen('board');
  }
}
