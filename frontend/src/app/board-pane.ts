import { afterNextRender, Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { DrawView, drawView } from './board-draw';
import { fallbackMathHtml, renderBoardMath } from './board-math';
import {
  BOARD_ZOOM_DEFAULT,
  clampBoardZoom,
  pinchBoardZoom,
  pointerDistance,
  stepBoardZoom,
} from './board-zoom';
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
  private readonly paper = viewChild<ElementRef<HTMLElement>>('paper');
  private readonly math = signal<Map<string, SafeHtml>>(new Map());
  private readonly pendingMath = new Set<string>();
  protected readonly zoom = signal(BOARD_ZOOM_DEFAULT);
  protected readonly baseW = signal(0);
  protected readonly spaceW = signal(0);
  protected readonly spaceH = signal(0);
  protected readonly useCssZoom =
    typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('zoom', '1');
  protected readonly zoomPercent = computed(() => Math.round(this.zoom() * 100) + '%');
  private readonly pointers = new Map<number, { clientX: number; clientY: number }>();
  private pinchStartZoom = BOARD_ZOOM_DEFAULT;
  private pinchStartDistance = 0;
  protected readonly marks = this.board.marks;
  protected readonly pages = this.board.pages;
  protected readonly viewIndex = this.board.viewIndex;
  protected readonly pageLabel = this.board.pageLabel;
  protected readonly followingLive = this.board.followingLive;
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
      this.viewIndex();
      queueMicrotask(() => {
        const root = this.scroller()?.nativeElement;
        if (root) {
          root.scrollTop = 0;
        }
      });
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
          scrollChildIntoPane(root, target);
        }
      });
    });
    effect(() => {
      this.zoom();
      this.marks();
      this.pages();
      this.viewIndex();
      queueMicrotask(() => this.measureZoomSpace());
    });
  }

  protected mathHtml(id: string): SafeHtml {
    return this.math().get(id) ?? this.sanitizer.bypassSecurityTrustHtml('');
  }

  protected plotOf(content: string): PlotView | null {
    return plotView(content);
  }

  protected drawOf(content: string): DrawView | null {
    return drawView(content);
  }

  protected shapeOpacity(progress: number, index: number, total: number): number {
    const start = index / Math.max(1, total);
    const span = 1 / Math.max(1, total);
    return Math.max(0, Math.min(1, (progress - start) / span));
  }

  protected prevPage(): void {
    this.board.prevPage();
  }

  protected nextPage(): void {
    this.board.nextPage();
  }

  protected showPage(index: number): void {
    this.board.showPage(index);
  }

  protected goLive(): void {
    this.board.goLive();
  }

  protected toggleMaximize(): void {
    this.chrome.maximize('board');
  }

  protected toggleFullscreen(): void {
    this.chrome.toggleFullscreen('board');
  }

  protected zoomIn(): void {
    this.setZoom(stepBoardZoom(this.zoom(), 1));
  }

  protected zoomOut(): void {
    this.setZoom(stepBoardZoom(this.zoom(), -1));
  }

  protected fitWidth(): void {
    this.setZoom(BOARD_ZOOM_DEFAULT);
  }

  protected onWheel(event: WheelEvent): void {
    if (!event.ctrlKey && !event.metaKey) {
      return;
    }
    event.preventDefault();
    const direction: 1 | -1 = event.deltaY < 0 ? 1 : -1;
    this.setZoom(stepBoardZoom(this.zoom(), direction));
  }

  protected onPointerDown(event: PointerEvent): void {
    this.pointers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchStartDistance = pointerDistance(a, b);
      this.pinchStartZoom = this.zoom();
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.pointers.has(event.pointerId)) {
      return;
    }
    this.pointers.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY });
    if (this.pointers.size !== 2 || this.pinchStartDistance <= 0) {
      return;
    }
    event.preventDefault();
    const [a, b] = [...this.pointers.values()];
    this.setZoom(pinchBoardZoom(this.pinchStartZoom, this.pinchStartDistance, pointerDistance(a, b)));
  }

  protected onPointerUp(event: PointerEvent): void {
    this.pointers.delete(event.pointerId);
    if (this.pointers.size < 2) {
      this.pinchStartDistance = 0;
    }
  }

  private setZoom(value: number): void {
    this.zoom.set(clampBoardZoom(value));
  }

  private measureZoomSpace(): void {
    if (this.useCssZoom) {
      return;
    }
    const scroller = this.scroller()?.nativeElement;
    const paper = this.paper()?.nativeElement;
    if (!scroller || !paper) {
      return;
    }
    const z = this.zoom();
    const width = scroller.clientWidth;
    this.baseW.set(width);
    requestAnimationFrame(() => {
      const live = this.paper()?.nativeElement;
      if (!live) {
        return;
      }
      this.spaceW.set(Math.ceil(width * z));
      this.spaceH.set(Math.ceil(live.scrollHeight * z));
    });
  }
}

/** Scroll inside the board scroller only — scrollIntoView also moves the page. */
function scrollChildIntoPane(root: HTMLElement, target: HTMLElement): void {
  const rootRect = root.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const delta = targetRect.top + targetRect.height / 2 - (rootRect.top + rootRect.height / 2);
  const max = Math.max(0, root.scrollHeight - root.clientHeight);
  const top = Math.max(0, Math.min(max, root.scrollTop + delta));
  root.scrollTo({ top, behavior: 'smooth' });
}
