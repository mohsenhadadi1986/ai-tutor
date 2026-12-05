import { Component, computed, effect, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AudioService } from './audio.service';
import { BoardPane } from './board-pane';
import { BoardService } from './board.service';
import { ClassroomService } from './classroom.service';
import { CodeRunnerService } from './code-runner.service';
import { EditorPane } from './editor-pane';
import { TerminalPane } from './terminal-pane';
import { EditorService } from './editor.service';
import { confirmInterruptLesson } from './interrupt-confirm';
import {
  buildLocalSave,
  lessonFileName,
  loadLessonFont,
  LocalSaveKind,
  saveBlob,
} from './lesson-export';
import { canRecordTab, recordTab } from './lesson-record';
import { LessonClientService } from './lesson-client.service';
import { LessonSessionService } from './lesson-session.service';
import { OrchestratorService } from './orchestrator.service';
import { ImportedProject, toEditorFiles } from './project-import';
import { ProjectPanel } from './project-panel';
import { SavedLessonDetail } from './saved-lessons';
import { SavedLessonsList } from './saved-lessons-list';
import { toLessonFiles } from './saved-lessons.service';
import { parseSpoken } from './spoken-format';
import { SpeechService } from './speech.service';
import { ThemeService } from './theme.service';
import { TutorEvent } from './tutor-event';
import { followLatest, isPinnedToBottom, talkPaneHeight } from './follow-scroll';
import { turnStatus } from './turn-status';

@Component({
  selector: 'app-classroom',
  imports: [BoardPane, EditorPane, TerminalPane, SavedLessonsList, ProjectPanel, RouterLink],
  templateUrl: './classroom.html',
  styleUrl: './classroom.css',
})
export class Classroom {
  private readonly orchestrator = inject(OrchestratorService);
  private readonly lessons = inject(LessonClientService);
  private readonly editor = inject(EditorService);
  private readonly board = inject(BoardService);
  private readonly session = inject(LessonSessionService);
  private readonly speech = inject(SpeechService);
  private readonly audio = inject(AudioService);
  private readonly runner = inject(CodeRunnerService);
  protected readonly theme = inject(ThemeService);
  protected readonly chrome = inject(ClassroomService);
  protected readonly playing = this.orchestrator.playing;
  protected readonly spoken = this.session.spoken;
  protected readonly waitingForUser = this.orchestrator.waitingForUser;
  protected readonly words = this.audio.words;
  protected readonly currentWord = this.audio.currentWord;
  protected readonly muted = this.audio.muted;
  protected readonly rate = this.audio.rate;
  protected readonly rateLabel = computed(() => String(this.rate()));
  protected readonly ttsProvider = this.audio.provider;
  protected readonly micTranscript = this.speech.transcript;
  protected readonly savedEvents = signal<TutorEvent[]>([]);
  protected readonly speakOnReplay = signal(true);
  protected readonly turn = computed(() =>
    turnStatus({
      listening: this.speech.listening(),
      speaking: this.audio.speaking(),
      typing: this.editor.typing(),
      playing: this.playing(),
      sessionOpen: this.lessons.sessionOpen(),
      waitingForUser: this.waitingForUser(),
      pausedForStudent: this.orchestrator.pausedForStudent(),
      progressLabel: this.progress()?.message,
    }),
  );
  private readonly talkLog = viewChild<ElementRef<HTMLElement>>('talkLog');
  protected readonly followTalk = signal(true);
  protected readonly sessionOpen = this.lessons.sessionOpen;
  protected readonly listening = this.speech.listening;
  protected readonly error = this.lessons.error;
  protected readonly progress = this.lessons.progress;
  protected readonly elapsedLabel = this.lessons.elapsedLabel;
  protected readonly title = this.lessons.title;
  protected readonly question = signal('');
  protected readonly exporting = signal(false);
  protected readonly recording = signal(false);
  private recordStop: (() => void) | null = null;
  protected readonly canDownload = computed(
    () => this.session.hasContent() || this.editor.files().length > 0,
  );
  protected readonly topic = signal(
    'Python HTTP API: a /hello endpoint that returns JSON',
  );
  protected readonly projectId = signal('');

  constructor() {
    effect(() => {
      this.spoken();
      this.currentWord();
      const follow = this.followTalk();
      queueMicrotask(() => {
        if (!follow) {
          return;
        }
        const el = this.talkLog()?.nativeElement;
        if (el) {
          followLatest(el);
        }
      });
    });
  }

  protected talkPaneHeight(): number {
    const viewport = typeof window === 'undefined' ? 1080 : window.innerHeight;
    return talkPaneHeight(this.chrome.transcriptMode(), this.chrome.talkHeight(), viewport);
  }

  protected onTalkScroll(event: Event): void {
    const el = event.target as HTMLElement;
    this.followTalk.set(isPinnedToBottom(el));
  }

  protected jumpToLatest(): void {
    this.followTalk.set(true);
    const el = this.talkLog()?.nativeElement;
    if (el) {
      followLatest(el);
    }
  }

  protected startTalkSplit(event: PointerEvent): void {
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = this.talkPaneHeight();
    const onMove = (move: PointerEvent) => {
      const viewport = window.innerHeight;
      this.chrome.resizeTalk(startHeight + (startY - move.clientY), viewport);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  protected stageCols(): string {
    if (this.chrome.stageMax() !== 'none') {
      return '1fr';
    }
    const board = this.chrome.boardShare();
    return `minmax(0, ${board}fr) 6px minmax(0, ${100 - board}fr)`;
  }

  protected workRows(): string {
    if (!this.chrome.terminalExpanded()) {
      return 'minmax(0, 1fr) 6px 32px';
    }
    const editor = this.chrome.editorShare();
    return `minmax(0, ${editor}fr) 6px minmax(4.5rem, ${100 - editor}fr)`;
  }

  protected startBoardSplit(event: PointerEvent): void {
    event.preventDefault();
    const stage = (event.currentTarget as HTMLElement).parentElement;
    if (!stage) {
      return;
    }
    const onMove = (move: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0) {
        return;
      }
      const pct = Math.round(((move.clientX - rect.left) / rect.width) * 100);
      this.chrome.boardShare.set(Math.min(70, Math.max(30, pct)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  protected startSplit(event: PointerEvent): void {
    event.preventDefault();
    this.chrome.terminalExpanded.set(true);
    const work = (event.currentTarget as HTMLElement).parentElement;
    if (!work) {
      return;
    }
    const onMove = (move: PointerEvent) => {
      const rect = work.getBoundingClientRect();
      if (rect.height <= 0) {
        return;
      }
      const pct = Math.round(((move.clientY - rect.top) / rect.height) * 100);
      this.chrome.editorShare.set(Math.min(88, Math.max(45, pct)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  protected teach(event: Event): void {
    event.preventDefault();
    this.savedEvents.set([]);
    const projectId = this.projectId();
    if (projectId) {
      this.lessons.start(this.topic(), projectId);
    } else {
      this.lessons.start(this.topic());
    }
  }

  protected useProject(project: ImportedProject): void {
    this.projectId.set(project.id);
    this.editor.restore(toEditorFiles(project));
    this.editor.setEditable(false);
  }

  protected clearProject(): void {
    this.projectId.set('');
    this.editor.reset();
  }

  protected openSaved(detail: SavedLessonDetail): void {
    this.speech.abort();
    this.audio.stop();
    this.lessons.interrupt();
    this.topic.set(detail.topic);
    this.lessons.title.set(detail.topic);
    this.lessons.error.set('');
    this.lessons.rememberLesson(detail.id);
    this.savedEvents.set(detail.events);
    this.orchestrator.restoreSaved(detail.events, toLessonFiles(detail.files));
  }

  protected openAndReplay(detail: SavedLessonDetail): void {
    this.openSaved(detail);
    this.replay();
  }

  protected spokenParts(line: string) {
    return parseSpoken(line);
  }

  protected canReplay(): boolean {
    return this.savedEvents().length > 0 && !this.sessionOpen() && !this.playing();
  }

  protected replay(): void {
    if (!this.canReplay()) {
      return;
    }
    void this.orchestrator.replay(this.savedEvents(), { speak: this.speakOnReplay() });
  }

  protected toggleMute(): void {
    this.audio.setMuted(!this.muted());
  }

  protected changeRate(event: Event): void {
    this.audio.setRate(Number((event.target as HTMLSelectElement).value));
  }

  protected liveLine(index: number): boolean {
    return index === this.spoken().length - 1 && this.currentWord() >= 0 && this.words().length > 0;
  }

  protected interrupt(): void {
    this.speech.abort();
    this.audio.stop();
    this.lessons.interrupt();
  }

  protected askPlaceholder(): string {
    if (this.waitingForUser()) {
      return 'Type or speak your answer…';
    }
    if (this.listening()) {
      return 'Listening…';
    }
    if (this.playing() && this.sessionOpen()) {
      return 'Ask a question (interrupts the tutor)';
    }
    if (this.speech.supported) {
      return 'Ask a question, or press Mic';
    }
    return 'Ask a question (typed)';
  }

  protected canSubmitQuestion(): boolean {
    return this.sessionOpen() && this.question().trim().length > 0;
  }

  protected canListen(): boolean {
    return this.speech.supported && this.sessionOpen();
  }

  protected submitQuestion(event: Event): void {
    event.preventDefault();
    this.dispatchQuestion(this.question().trim());
  }

  protected stopMic(): void {
    if (!this.listening()) {
      return;
    }
    this.speech.stop();
  }

  protected toggleMic(): void {
    if (!this.canListen()) {
      return;
    }
    if (this.listening()) {
      this.speech.stop();
      return;
    }
    if (
      !this.waitingForUser() &&
      !confirmInterruptLesson(this.playing(), false, 'Using the microphone')
    ) {
      return;
    }
    this.audio.stop();
    void this.speech
      .listen(() => {
        if (!this.waitingForUser()) {
          this.lessons.prepareAsk();
        }
      })
      .then((text) => this.dispatchQuestion(text, true))
      .catch(() => {
        // aborted, no-speech, or unsupported — typed Send still works
      });
  }

  @HostListener('document:click')
  protected onDocumentClick(): void {
    this.chrome.closeSettings();
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.chrome.handleEscape()) {
        event.preventDefault();
        return;
      }
      if (this.playing() || this.sessionOpen() || this.listening()) {
        event.preventDefault();
        this.interrupt();
      }
      return;
    }
    if (!event.altKey || event.repeat) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 't') {
      event.preventDefault();
      if (!this.playing() && this.topic().trim()) {
        this.teach(event);
      }
    } else if (key === 'i') {
      event.preventDefault();
      this.interrupt();
    } else if (key === 'm') {
      event.preventDefault();
      this.toggleMic();
    } else if (key === 'c') {
      event.preventDefault();
      this.checkCode();
    } else if (key === 'r') {
      event.preventDefault();
      void this.runCode();
    }
  }

  private dispatchQuestion(text: string, alreadyConfirmed = false): void {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    if (
      !alreadyConfirmed &&
      !this.waitingForUser() &&
      !confirmInterruptLesson(this.playing(), false, 'Asking a question')
    ) {
      return;
    }
    this.speech.abort();
    if (this.waitingForUser()) {
      this.lessons.answer(trimmed);
    } else {
      this.lessons.ask(trimmed);
    }
    this.question.set('');
  }

  private checkCode(): void {
    if (!this.lessons.canReview() || !this.orchestrator.studentCanEdit()) {
      return;
    }
    this.lessons.review(this.orchestrator.waitingForUser() ? 'exercise' : 'check');
  }

  private async runCode(): Promise<void> {
    if (this.editor.files().length === 0 || this.runner.running() || !this.orchestrator.studentCanEdit()) {
      return;
    }
    const record = await this.runner.run();
    if (record?.status === 'error' && this.lessons.canReview()) {
      this.lessons.review('run_error');
    }
  }

  protected canSaveBoard(): boolean {
    return this.session.boardNotes().length > 0 || this.board.pages().some((page) => page.marks.length > 0);
  }

  protected canSaveCode(): boolean {
    return this.editor.files().length > 0 || (this.session.runs().length ?? 0) > 0;
  }

  protected canRecord(): boolean {
    return canRecordTab();
  }

  protected async download(kind: LocalSaveKind = 'both'): Promise<void> {
    const allowed =
      kind === 'board' ? this.canSaveBoard() : kind === 'code' ? this.canSaveCode() : this.canDownload();
    if (!allowed || this.exporting()) {
      return;
    }
    this.exporting.set(true);
    try {
      const fontBytes = await loadLessonFont();
      const result = await buildLocalSave(
        {
          title: this.title(),
          spoken: this.session.spoken(),
          board: this.session.boardNotes(),
          files: this.editor.files(),
          runs: this.session.runs(),
          pages: this.board.pages(),
        },
        kind,
        { fontBytes },
      );
      saveBlob(result.blob, result.name);
    } catch {
      this.lessons.error.set('Could not save the lesson on this device.');
    } finally {
      this.exporting.set(false);
    }
  }

  protected async toggleRecord(): Promise<void> {
    if (this.recording()) {
      this.recordStop?.();
      return;
    }
    if (!canRecordTab() || this.exporting()) {
      return;
    }
    this.recording.set(true);
    try {
      const result = await recordTab({
        onStart: (stop) => {
          this.recordStop = stop;
        },
      });
      if (result) {
        saveBlob(result, `${lessonFileName(this.title()).replace(/-lesson\.zip$/, '')}-recording.webm`);
      }
    } catch {
      this.lessons.error.set('Could not record this tab. Pick this classroom tab in the browser prompt.');
    } finally {
      this.recordStop = null;
      this.recording.set(false);
    }
  }
}
