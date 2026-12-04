import { Injectable, signal } from '@angular/core';
import { clampTalkHeight, TALK_HEIGHT_COMPACT } from './follow-scroll';

export type StageMax = 'none' | 'board' | 'editor';
export type TranscriptMode = 'collapsed' | 'compact' | 'expanded';
export type FullscreenTarget = 'none' | 'board' | 'editor';

@Injectable({ providedIn: 'root' })
export class ClassroomService {
  readonly settingsOpen = signal(false);
  readonly libraryOpen = signal(false);
  readonly stageMax = signal<StageMax>('none');
  readonly filesCollapsed = signal(false);
  readonly terminalExpanded = signal(false);
  readonly transcriptMode = signal<TranscriptMode>('compact');
  readonly fullscreen = signal<FullscreenTarget>('none');
  readonly boardShare = signal(50);
  readonly editorShare = signal(78);
  readonly talkHeight = signal(TALK_HEIGHT_COMPACT);

  private boardHost: HTMLElement | null = null;
  private editorHost: HTMLElement | null = null;
  private listening = false;

  constructor() {
    if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth < 1280) {
      this.filesCollapsed.set(true);
    }
  }

  registerBoard(el: HTMLElement | null): void {
    this.boardHost = el;
    this.listenFullscreen();
  }

  registerEditor(el: HTMLElement | null): void {
    this.editorHost = el;
    this.listenFullscreen();
  }

  toggleSettings(): void {
    const open = !this.settingsOpen();
    this.settingsOpen.set(open);
    if (open) {
      this.libraryOpen.set(false);
    }
  }

  closeSettings(): void {
    this.settingsOpen.set(false);
  }

  toggleLibrary(): void {
    const open = !this.libraryOpen();
    this.libraryOpen.set(open);
    if (open) {
      this.settingsOpen.set(false);
    }
  }

  closeLibrary(): void {
    this.libraryOpen.set(false);
  }

  maximize(which: 'board' | 'editor'): void {
    this.stageMax.update((current) => (current === which ? 'none' : which));
  }

  restore(): void {
    this.stageMax.set('none');
  }

  async enterFullscreen(which: 'board' | 'editor'): Promise<void> {
    const el = which === 'board' ? this.boardHost : this.editorHost;
    if (!el || typeof el.requestFullscreen !== 'function') {
      this.fullscreen.set(which);
      return;
    }
    await el.requestFullscreen();
    this.fullscreen.set(which);
  }

  async exitFullscreen(): Promise<void> {
    if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
    this.fullscreen.set('none');
  }

  toggleFullscreen(which: 'board' | 'editor'): void {
    if (this.fullscreen() === which) {
      void this.exitFullscreen();
      return;
    }
    void this.enterFullscreen(which);
  }

  toggleFiles(): void {
    this.filesCollapsed.update((on) => !on);
  }

  toggleTerminal(): void {
    this.terminalExpanded.update((on) => !on);
  }

  cycleTranscript(): void {
    const order: TranscriptMode[] = ['compact', 'collapsed', 'expanded'];
    const index = order.indexOf(this.transcriptMode());
    this.transcriptMode.set(order[(index + 1) % order.length]);
  }

  resizeTalk(px: number, viewportHeight: number): void {
    this.talkHeight.set(clampTalkHeight(px, viewportHeight));
    if (this.transcriptMode() === 'collapsed') {
      this.transcriptMode.set('compact');
    }
  }

  /** True when Escape should not interrupt the lesson. */
  handleEscape(): boolean {
    if (this.settingsOpen() || this.libraryOpen()) {
      this.settingsOpen.set(false);
      this.libraryOpen.set(false);
      return true;
    }
    if (
      this.fullscreen() !== 'none' ||
      (typeof document !== 'undefined' && document.fullscreenElement)
    ) {
      void this.exitFullscreen();
      return true;
    }
    if (this.stageMax() !== 'none') {
      this.restore();
      return true;
    }
    return false;
  }

  private listenFullscreen(): void {
    if (this.listening || typeof document === 'undefined') {
      return;
    }
    this.listening = true;
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement) {
        this.fullscreen.set('none');
      }
    });
  }
}
