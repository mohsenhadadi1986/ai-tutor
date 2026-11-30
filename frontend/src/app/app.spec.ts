import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { CodeRunnerService } from './code-runner.service';
import { EditorService } from './editor.service';
import { LessonClientService } from './lesson-client.service';
import { OrchestratorService } from './orchestrator.service';
import { SavedLessonsService } from './saved-lessons.service';
import { SpeechService } from './speech.service';
import { TerminalService } from './terminal.service';

describe('App', () => {
  const start = vi.fn();
  const interrupt = vi.fn();
  const ask = vi.fn();
  const answer = vi.fn();
  const prepareAsk = vi.fn();
  const speechListen = vi.fn();
  const speechAbort = vi.fn();
  const listening = signal(false);

  beforeEach(async () => {
    start.mockReset();
    interrupt.mockReset();
    ask.mockReset();
    answer.mockReset();
    prepareAsk.mockReset();
    speechListen.mockReset();
    speechAbort.mockReset();
    listening.set(false);
    speechListen.mockReturnValue(new Promise(() => undefined));
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        {
          provide: OrchestratorService,
          useValue: {
            playing: signal(false),
            transcript: signal(''),
            waitingForUser: signal(false),
            pausedForStudent: signal(false),
            studentCanEdit: () => false,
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
            sessionOpen: signal(true),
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
          provide: SpeechService,
          useValue: {
            supported: true,
            listening,
            transcript: signal(''),
            listen: speechListen,
            abort: speechAbort,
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
          provide: TerminalService,
          useValue: {
            text: signal(''),
            attached: signal(false),
            attach: vi.fn(),
            write: vi.fn(),
            writeln: vi.fn(),
            writeStderr: vi.fn(),
            clear: vi.fn(),
          },
        },
      ],
    }).compileComponents();
  });

  it('asks what the student wants to learn', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Lesson');
    expect(compiled.querySelector('input')?.placeholder).toBe('What do you want to learn?');
    expect(compiled.textContent).toContain('My lessons');
  });

  it('starts a backend lesson from the topic form', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'binary search';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    expect(start).toHaveBeenCalledWith('binary search');
  });

  it('shows a download button that stays disabled until there is a lesson', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const download = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Download lesson'));
    expect(download).toBeTruthy();
    expect(download!.disabled).toBe(true);
  });

  it('shows a Run button and a terminal panel', () => {
    const fixture = TestBed.createComponent(App);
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
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const askInput = fixture.nativeElement.querySelector('input[name="question"]') as HTMLInputElement;
    askInput.value = 'why this mapping?';
    askInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const askForm = fixture.nativeElement.querySelector('form.ask') as HTMLFormElement;
    askForm.dispatchEvent(new Event('submit'));
    expect(ask).toHaveBeenCalledWith('why this mapping?');
  });

  it('does not interrupt the lesson when the microphone is denied', async () => {
    speechListen.mockRejectedValue(new Error('not-allowed'));
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const mic = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.trim() === 'Mic');
    mic!.click();
    await fixture.whenStable();
    expect(prepareAsk).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });

  it('interrupts when speech starts, then sends the transcript', async () => {
    let onStart: (() => void) | undefined;
    speechListen.mockImplementation((start?: () => void) => {
      onStart = start;
      return Promise.resolve('why this mapping?');
    });
    const fixture = TestBed.createComponent(App);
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
});
