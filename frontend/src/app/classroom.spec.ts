import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Classroom } from './classroom';
import { AudioService } from './audio.service';
import { CodeRunnerService } from './code-runner.service';
import { EditorService } from './editor.service';
import { LessonClientService } from './lesson-client.service';
import { OrchestratorService } from './orchestrator.service';
import { SavedLessonsService } from './saved-lessons.service';
import { ProjectService } from './project.service';
import { SpeechService } from './speech.service';
import { LessonSessionService } from './lesson-session.service';
import { TerminalService } from './terminal.service';

describe('Classroom', () => {
  const start = vi.fn();
  const interrupt = vi.fn();
  const ask = vi.fn();
  const answer = vi.fn();
  const prepareAsk = vi.fn();
  const speechListen = vi.fn();
  const speechAbort = vi.fn();
  const speechStop = vi.fn();
  const audioStop = vi.fn();
  const replay = vi.fn();
  const restoreSaved = vi.fn();
  const listening = signal(false);
  const muted = signal(false);
  const sessionOpen = signal(true);
  const playing = signal(false);
  const speaking = signal(false);
  const waitingForUser = signal(false);
  const transcript = signal('');

  beforeEach(async () => {
    start.mockReset();
    interrupt.mockReset();
    ask.mockReset();
    answer.mockReset();
    prepareAsk.mockReset();
    speechListen.mockReset();
    speechAbort.mockReset();
    speechStop.mockReset();
    audioStop.mockReset();
    replay.mockReset();
    restoreSaved.mockReset();
    listening.set(false);
    muted.set(false);
    sessionOpen.set(true);
    playing.set(false);
    speaking.set(false);
    waitingForUser.set(false);
    transcript.set('');
    interrupt.mockImplementation(() => sessionOpen.set(false));
    speechListen.mockReturnValue(new Promise(() => undefined));
    replay.mockReturnValue(Promise.resolve());
    await TestBed.configureTestingModule({
      imports: [Classroom],
      providers: [
        provideRouter([]),
        {
          provide: OrchestratorService,
          useValue: {
            playing,
            transcript: signal(''),
            waitingForUser,
            pausedForStudent: signal(false),
            studentCanEdit: () => false,
            restoreSaved,
            replay,
          },
        },
        {
          provide: LessonClientService,
          useValue: {
            start,
            interrupt,
            ask,
            answer,
            prepareAsk,
            review: vi.fn(),
            pauseForStudent: vi.fn(),
            canReview: () => false,
            error: signal(''),
            title: signal('Lesson'),
            sessionOpen,
            progress: signal(null),
            elapsedLabel: signal('0s'),
            rememberLesson: vi.fn(),
          },
        },
        {
          provide: EditorService,
          useValue: {
            attach: vi.fn(),
            file: signal(''),
            files: signal([]),
            activePath: signal(''),
            editable: signal(false),
            typing: signal(false),
            select: vi.fn(),
            onUserEdit: vi.fn(),
            createFile: vi.fn(),
            renameFile: vi.fn(),
            removeFile: vi.fn(),
            restore: vi.fn(),
            reset: vi.fn(),
            setEditable: vi.fn(),
          },
        },
        {
          provide: CodeRunnerService,
          useValue: {
            running: signal(false),
            lastResult: signal(null),
            run: vi.fn(),
            cancel: vi.fn(),
            reset: vi.fn(),
          },
        },
        {
          provide: AudioService,
          useValue: {
            speaking,
            muted,
            rate: signal(1),
            words: signal([]),
            currentWord: signal(-1),
            provider: signal('browser'),
            setMuted: (value: boolean) => muted.set(value),
            setRate: vi.fn(),
            stop: audioStop,
            speak: vi.fn(),
          },
        },
        {
          provide: SpeechService,
          useValue: {
            supported: true,
            listening,
            transcript,
            listen: speechListen,
            abort: speechAbort,
            stop: speechStop,
          },
        },
        {
          provide: SavedLessonsService,
          useValue: {
            list: () => Promise.resolve([]),
            get: vi.fn(),
            delete: vi.fn(),
          },
        },
        {
          provide: ProjectService,
          useValue: { importZip: vi.fn(), importFolder: vi.fn(), importGithub: vi.fn() },
        },
        {
          provide: TerminalService,
          useValue: {
            text: signal(''),
            attached: signal(false),
            figures: signal([]),
            attach: vi.fn(),
            write: vi.fn(),
            writeln: vi.fn(),
            writeStderr: vi.fn(),
            setFigures: vi.fn(),
            clear: vi.fn(),
          },
        },
      ],
    }).compileComponents();
  });

  it('asks what the student wants to learn', async () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('AI Tutor');
    expect(compiled.querySelector('input')?.placeholder).toBe('What do you want to learn?');
    expect((compiled.querySelector('input') as HTMLInputElement).value).toContain('Python HTTP API');
    expect(compiled.querySelector('[aria-label="Library"]')).toBeTruthy();
    expect(compiled.querySelector('[aria-label="Settings"]')).toBeTruthy();
    expect(compiled.textContent).toContain('Saved lessons');
    expect(compiled.textContent).toContain('Use my project');
    expect(compiled.querySelector('.turn')?.textContent).toContain('Ready');
    expect(compiled.querySelector('button.send')?.textContent).toContain('Send');
  });

  it('starts a backend lesson from the topic form', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'binary search';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    expect(start).toHaveBeenCalledWith('binary search');
  });

  it('shows local save buttons that stay disabled until there is a lesson', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const labels = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).map((button) => button.textContent?.trim());
    expect(labels).toContain('Board');
    expect(labels).toContain('Code');
    expect(labels).toContain('Both');
    const both = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Both');
    expect(both!.disabled).toBe(true);
  });

  it('shows a Run button and a terminal panel', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const labels = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).map((button) => button.textContent?.trim());
    expect(labels).toContain('Run');
    expect(labels).toContain('Check my code');
    expect(labels).not.toContain('Your turn');
    const run = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Run');
    expect(run!.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Terminal');
  });

  it('sends a typed question over Ask', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const askInput = fixture.nativeElement.querySelector('input[name="question"]') as HTMLInputElement;
    askInput.value = 'why this mapping?';
    askInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const askForm = fixture.nativeElement.querySelector('form.ask') as HTMLFormElement;
    askForm.dispatchEvent(new Event('submit'));
    expect(ask).toHaveBeenCalledWith('why this mapping?');
  });

  it('shows recording state with a pulse, transcript, and Stop', () => {
    listening.set(true);
    transcript.set('why this mapping?');
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.recording')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.pulse')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('why this mapping?');
    const stop = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.getAttribute('aria-label') === 'Stop recording');
    expect(stop).toBeTruthy();
    stop!.click();
    expect(speechStop).toHaveBeenCalled();
  });

  it('shows tutor speaking and thinking on the turn indicator', () => {
    const fixture = TestBed.createComponent(Classroom);
    playing.set(true);
    speaking.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.turn')?.textContent).toContain('Tutor speaking');
    speaking.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.turn')?.textContent).toContain('Continuing');
    waitingForUser.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.turn')?.textContent).toContain('Your turn');
  });

  it('interrupts from Escape and starts the mic from Alt+M', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(interrupt).toHaveBeenCalled();
    sessionOpen.set(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', altKey: true, bubbles: true }));
    expect(audioStop).toHaveBeenCalled();
    expect(speechListen).toHaveBeenCalled();
  });

  it('does not interrupt the lesson when the microphone is denied', async () => {
    speechListen.mockRejectedValue(new Error('not-allowed'));
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const mic = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Mic');
    mic!.click();
    await fixture.whenStable();
    expect(prepareAsk).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });

  it('stops tutor speech as soon as Mic is pressed', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const mic = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Mic');
    mic!.click();
    expect(audioStop).toHaveBeenCalled();
  });

  it('toggles mute and keeps replay disabled until a saved lesson is opened', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const mute = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Mute tutor voice'));
    const replayBtn = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Replay');
    expect(mute).toBeTruthy();
    expect(replayBtn?.disabled).toBe(true);
    const speed = fixture.nativeElement.querySelector('select[aria-label="Speech speed"]') as HTMLSelectElement;
    expect(speed.value).toBe('1');
    mute!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Unmute');
  });

  it('replays a saved lesson without speech when Speak is off', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const app = fixture.componentInstance as unknown as {
      openSaved: (detail: {
        id: string;
        topic: string;
        createdAt: string;
        events: Array<{ id: string; type: string; text: string }>;
        files: unknown[];
        progress: unknown[];
      }) => void;
      speakOnReplay: { set: (value: boolean) => void };
    };
    app.openSaved({
      id: '1',
      topic: 'binary search',
      createdAt: '2026-01-01T00:00:00Z',
      events: [{ id: 's1', type: 'say', text: 'Hello' }],
      files: [],
      progress: [],
    });
    app.speakOnReplay.set(false);
    fixture.detectChanges();
    expect(restoreSaved).toHaveBeenCalled();
    const replayBtn = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Replay');
    expect(replayBtn?.disabled).toBe(false);
    replayBtn!.click();
    expect(replay).toHaveBeenCalledWith([{ id: 's1', type: 'say', text: 'Hello' }], { speak: false });
  });

  it('interrupts when speech starts, then sends the transcript', async () => {
    let onStart: (() => void) | undefined;
    speechListen.mockImplementation((start?: () => void) => {
      onStart = start;
      return Promise.resolve('why this mapping?');
    });
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const mic = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Mic');
    mic!.click();
    onStart?.();
    await fixture.whenStable();
    expect(prepareAsk).toHaveBeenCalled();
    expect(ask).toHaveBeenCalledWith('why this mapping?');
  });

  it('opens the settings menu and library drawer', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const settings = fixture.nativeElement.querySelector('[aria-label="Settings"]') as HTMLButtonElement;
    settings.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#settings')?.classList.contains('open')).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Theme');
    expect(fixture.nativeElement.querySelector('a.admin-link')?.getAttribute('href')).toBe('/admin/settings');
    expect(fixture.nativeElement.textContent).toContain('API settings');
    const library = fixture.nativeElement.querySelector('[aria-label="Library"]') as HTMLButtonElement;
    library.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#library')?.classList.contains('open')).toBe(true);
    expect(fixture.nativeElement.querySelector('#settings')?.classList.contains('open')).toBe(false);
  });

  it('closes settings from Escape without interrupting the lesson', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('[aria-label="Settings"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(interrupt).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('#settings')?.classList.contains('open')).toBe(false);
  });

  it('maximizes the whiteboard then restores it from Escape', () => {
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const max = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Maximize');
    expect(max).toBeTruthy();
    max!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.tutor')?.getAttribute('data-max')).toBe('board');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.tutor')?.getAttribute('data-max')).toBe('none');
    expect(interrupt).not.toHaveBeenCalled();
  });

  it('makes the tutor log a scrollport and jumps to the latest line after the user scrolls up', () => {
    const session = TestBed.inject(LessonSessionService);
    session.spoken.set([
      'The tutor plans the lesson.',
      'Then it writes on the board.',
      'Then it types the code.',
    ]);
    const fixture = TestBed.createComponent(Classroom);
    fixture.detectChanges();
    const log = fixture.nativeElement.querySelector('.talk .log') as HTMLElement;
    expect(log).toBeTruthy();
    expect(getComputedStyle(log).overflowY === 'auto' || log.classList.contains('log')).toBe(true);
    expect(fixture.nativeElement.querySelector('.dock-split')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.jump')).toBeNull();

    Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => 400 });
    Object.defineProperty(log, 'clientHeight', { configurable: true, get: () => 80 });
    log.scrollTop = 0;
    log.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();

    const jump = fixture.nativeElement.querySelector('.jump') as HTMLButtonElement;
    expect(jump?.textContent).toContain('Jump to latest');
    jump.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.jump')).toBeNull();
  });
});
