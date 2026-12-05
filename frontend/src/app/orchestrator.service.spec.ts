import { TestBed } from '@angular/core/testing';
import { AudioService, SpeechHandle } from './audio.service';
import { BoardService } from './board.service';
import { CodeRunnerService } from './code-runner.service';
import { EditorService } from './editor.service';
import { LessonSessionService } from './lesson-session.service';
import { OrchestratorService } from './orchestrator.service';
import { TutorEvent } from './tutor-event';

interface Gate {
  promise: Promise<void>;
  resolve: () => void;
}

function gate(): Gate {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('OrchestratorService', () => {
  let speech: Gate[];
  let typing: Gate[];
  let said: string[];
  let typed: { code: string; durationMs: number }[];
  let highlighted: number[][];
  let audio: { speak: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> };
  let editor: {
    setLanguage: ReturnType<typeof vi.fn>;
    setFile: ReturnType<typeof vi.fn>;
    type: ReturnType<typeof vi.fn>;
    highlight: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
    setEditable: ReturnType<typeof vi.fn>;
    restore: ReturnType<typeof vi.fn>;
    files: ReturnType<typeof vi.fn>;
  };
  let board: {
    write: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
    restore: ReturnType<typeof vi.fn>;
    clearCurrent: ReturnType<typeof vi.fn>;
  };
  let runs: Gate[];
  let runner: {
    run: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
  };
  let service: OrchestratorService;

  beforeEach(() => {
    speech = [];
    typing = [];
    said = [];
    typed = [];
    highlighted = [];
    audio = {
      speak: vi.fn((text: string): SpeechHandle => {
        said.push(text);
        const pending = gate();
        speech.push(pending);
        return {
          estimatedDurationMs: 1000,
          durationMs: 1000,
          started: Promise.resolve(),
          finished: pending.promise,
        };
      }),
      stop: vi.fn(() => speech.shift()?.resolve()),
    };
    editor = {
      setLanguage: vi.fn(),
      setFile: vi.fn(),
      type: vi.fn((code: string, durationMs: number) => {
        typed.push({ code, durationMs });
        const pending = gate();
        typing.push(pending);
        return pending.promise;
      }),
      highlight: vi.fn((lines: number[]) => highlighted.push(lines)),
      stop: vi.fn(() => typing.shift()?.resolve()),
      reset: vi.fn(),
      setEditable: vi.fn(),
      restore: vi.fn(),
      files: vi.fn(() => []),
    };
    board = {
      write: vi.fn(() => Promise.resolve()),
      stop: vi.fn(),
      clear: vi.fn(),
      restore: vi.fn(),
      clearCurrent: vi.fn(),
    };
    runs = [];
    runner = {
      run: vi.fn(() => {
        const pending = gate();
        runs.push(pending);
        return pending.promise;
      }),
      cancel: vi.fn(() => runs.shift()?.resolve()),
      reset: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        OrchestratorService,
        LessonSessionService,
        { provide: AudioService, useValue: audio },
        { provide: EditorService, useValue: editor },
        { provide: BoardService, useValue: board },
        { provide: CodeRunnerService, useValue: runner },
      ],
    });
    service = TestBed.inject(OrchestratorService);
  });

  it('runs events one group at a time', async () => {
    const done = service.play([
      say('1', 'one'),
      say('2', 'two'),
      { id: '3', type: 'highlight', lines: [1, 2] },
    ]);

    expect(said).toEqual(['one']);
    expect(highlighted).toEqual([]);

    speech[0].resolve();
    await flush();
    expect(said).toEqual(['one', 'two']);
    expect(highlighted).toEqual([]);

    speech[1].resolve();
    await done;
    expect(highlighted).toEqual([[1, 2]]);
    expect(service.playing()).toBe(false);
  });

  it('starts a parallel event while the previous one is still running', async () => {
    const done = service.play([
      say('s', 'Hello'),
      {
        id: 'e',
        type: 'editor_type',
        parallelWithPrev: true,
        language: 'python',
        code: 'abc',
        speed: 'auto',
      },
    ]);

    expect(said).toEqual(['Hello']);
    expect(typed).toEqual([{ code: 'abc', durationMs: 1000 }]);
    expect(editor.setLanguage).toHaveBeenCalledWith('python');

    speech[0].resolve();
    typing[0].resolve();
    await done;
  });

  it('writes on the board while speech is still running', async () => {
    const done = service.play([
      say('s', 'Hello'),
      { id: 'b', type: 'board_write', parallelWithPrev: true, mode: 'text', content: 'map' },
    ]);

    expect(said).toEqual(['Hello']);
    await flush();
    expect(board.write).toHaveBeenCalledWith(
      'text',
      'map',
      1000,
      expect.objectContaining({ emphasis: 'normal' }),
    );
    expect(speech[0]).toBeDefined();

    speech[0].resolve();
    await done;
  });

  it('waits for speech to start and splits duration across N board writes', async () => {
    let markStarted!: () => void;
    audio.speak.mockImplementation((text: string) => {
      said.push(text);
      const pending = gate();
      speech.push(pending);
      const handle = {
        estimatedDurationMs: 1000,
        durationMs: 1000,
        started: new Promise<void>((resolve) => {
          markStarted = resolve;
        }),
        finished: pending.promise,
      };
      return handle;
    });

    const done = service.play([
      say('s', 'Hello'),
      { id: 'b1', type: 'board_write', parallelWithPrev: true, mode: 'text', content: 'one' },
      { id: 'b2', type: 'board_write', parallelWithPrev: true, mode: 'text', content: 'two' },
      { id: 'b3', type: 'board_write', parallelWithPrev: true, mode: 'text', content: 'three' },
    ]);

    await flush();
    expect(board.write).not.toHaveBeenCalled();
    const handle = audio.speak.mock.results[0]?.value as { durationMs: number };
    handle.durationMs = 3000;
    markStarted();
    for (let i = 0; i < 20 && board.write.mock.calls.length < 3; i++) {
      await flush();
    }
    const durations = board.write.mock.calls.map((call) => call[2] as number);
    expect(durations).toHaveLength(3);
    expect(durations.reduce((sum, ms) => sum + ms, 0)).toBe(3000);
    expect(durations.every((ms) => ms >= 180)).toBe(true);
    expect(speech[0]).toBeDefined();
    speech[0].resolve();
    await done;
  });

  it('holdForFollowUp and pauseForStudent cancel the runner without resetting it', async () => {
    const live = service.beginLive();
    service.enqueue(say('1', 'one'));
    await flush();
    runner.reset.mockClear();
    runner.cancel.mockClear();
    service.holdForFollowUp();
    expect(runner.cancel).toHaveBeenCalled();
    expect(runner.reset).not.toHaveBeenCalled();
    service.pauseForStudent();
    expect(runner.cancel).toHaveBeenCalled();
    expect(runner.reset).not.toHaveBeenCalled();
    await live;
  });

  it('keeps spoken notes after interrupt so the lesson can be downloaded', async () => {
    const session = TestBed.inject(LessonSessionService);
    const done = service.play([say('1', 'one'), say('2', 'two')]);
    expect(session.spoken()).toEqual(['one']);
    service.interrupt();
    await done;
    expect(session.spoken()).toEqual(['one']);
  });

  it('interrupt stops audio and drops the rest of the queue', async () => {
    const done = service.play([say('1', 'one'), say('2', 'two'), say('3', 'three')]);
    expect(said).toEqual(['one']);

    service.interrupt();
    await done;

    expect(audio.stop).toHaveBeenCalled();
    expect(editor.stop).toHaveBeenCalled();
    expect(runner.cancel).toHaveBeenCalled();
    expect(board.stop).toHaveBeenCalled();
    expect(said).toEqual(['one']);
    expect(service.playing()).toBe(false);
  });

  it('plays streamed events as they arrive, including a later parallel event', async () => {
    const done = service.beginLive();
    service.enqueue(say('s', 'Hello'));
    await flush();
    expect(said).toEqual(['Hello']);
    expect(typed).toEqual([]);

    service.enqueue({
      id: 'e',
      type: 'editor_type',
      parallelWithPrev: true,
      language: 'java',
      file: 'Hello.java',
      code: 'class Hello {}',
      speed: 'auto',
    });
    await flush();
    expect(editor.setFile).toHaveBeenCalledWith('Hello.java');
    expect(editor.setLanguage).toHaveBeenCalledWith('java');
    expect(typed[0]?.code).toBe('class Hello {}');

    speech[0].resolve();
    typing[0].resolve();
    service.endLive();
    await done;
    expect(service.playing()).toBe(false);
  });

  it('does not attach a later section to the group that is still speaking', async () => {
    const done = service.beginLive();
    service.enqueue(say('s', 'Hello'));
    await flush();
    service.enqueue(say('next', 'Now the API'));
    service.enqueue({
      id: 'code',
      type: 'editor_type',
      parallelWithPrev: true,
      language: 'java',
      file: 'Api.java',
      code: 'class Api {}',
      speed: 'auto',
    });
    await flush();
    expect(said).toEqual(['Hello']);
    expect(typed).toEqual([]);

    speech[0].resolve();
    await flush();
    expect(said).toEqual(['Hello', 'Now the API']);
    expect(editor.setFile).toHaveBeenCalledWith('Api.java');
    expect(typed[0]?.code).toBe('class Api {}');

    speech[1].resolve();
    typing[0].resolve();
    service.endLive();
    await done;
  });

  it('waits for run output before the next spoken explanation', async () => {
    const done = service.play([
      {
        id: 'e',
        type: 'editor_type',
        language: 'python',
        file: 'main.py',
        code: 'print(1)',
        speed: 'auto',
      },
      { id: 'r', type: 'run' },
      say('out', 'It printed 1'),
    ]);

    expect(runner.run).not.toHaveBeenCalled();
    typing[0].resolve();
    await flush();
    expect(runner.run).toHaveBeenCalledWith({ file: undefined });
    expect(said).toEqual([]);

    runs[0].resolve();
    await flush();
    expect(said).toEqual(['It printed 1']);
    speech[0].resolve();
    await done;
  });

  it('runs a named file when the event includes file', async () => {
    const done = service.play([{ id: 'r', type: 'run', file: 'examples/two_sum.py' }]);
    expect(runner.run).toHaveBeenCalledWith({ file: 'examples/two_sum.py' });
    runs[0].resolve();
    await done;
  });

  it('pauses on ask_user until the student answers', async () => {
    const done = service.play([
      say('1', 'one'),
      { id: 'q', type: 'ask_user', text: 'What breaks?' },
      say('2', 'two'),
    ]);

    speech[0].resolve();
    await flush();
    expect(said).toEqual(['one', 'What breaks?']);
    expect(service.waitingForUser()).toBe(true);
    expect(service.lastEventId()).toBe('q');

    speech[1].resolve();
    await flush();
    expect(said).toEqual(['one', 'What breaks?']);

    service.provideAnswer('HTTP');
    await flush();
    expect(service.waitingForUser()).toBe(false);
    expect(said).toEqual(['one', 'What breaks?', 'two']);

    speech[2].resolve();
    await done;
    expect(service.playing()).toBe(false);
  });

  it('unlocks the editor on ask_user and pauseForStudent', async () => {
    const done = service.play([{ id: 'q', type: 'ask_user', text: 'Now you try' }]);
    await flush();
    expect(editor.setEditable).toHaveBeenCalledWith(true);
    expect(service.studentCanEdit()).toBe(true);
    speech[0].resolve();
    service.provideAnswer('ok');
    await done;

    editor.files.mockReturnValue([{ path: 'main.py' }]);
    editor.setEditable.mockClear();
    const live = service.beginLive();
    service.enqueue(say('1', 'one'));
    await flush();
    service.pauseForStudent();
    await live;
    expect(editor.setEditable).toHaveBeenCalledWith(true);
    expect(service.pausedForStudent()).toBe(true);
    expect(service.playing()).toBe(false);
    expect(service.studentCanEdit()).toBe(true);
  });

  it('holdForFollowUp keeps files and waits for new events', async () => {
    const first = service.beginLive();
    service.enqueue(say('1', 'one'));
    await flush();
    expect(service.lastEventId()).toBe('1');

    editor.reset.mockClear();
    service.holdForFollowUp();
    await first;
    expect(editor.reset).not.toHaveBeenCalled();
    expect(service.playing()).toBe(true);
    expect(service.lastEventId()).toBe('1');

    service.enqueue(say('2', 'because the mapping is the HTTP path'));
    await flush();
    expect(said).toEqual(['one', 'because the mapping is the HTTP path']);
    speech[0].resolve();
    service.endLive();
  });

  it('replays a saved lesson without runs and can skip speech', async () => {
    const done = service.replay(
      [
        say('1', 'one'),
        { id: 'r', type: 'run', file: 'main.py' },
        { id: 'q', type: 'ask_user', text: 'What next?' },
        say('2', 'two'),
      ],
      { speak: false },
    );
    await done;
    expect(said).toEqual([]);
    expect(runner.run).not.toHaveBeenCalled();
    expect(service.waitingForUser()).toBe(false);
    expect(service.playing()).toBe(false);
    expect(TestBed.inject(LessonSessionService).spoken()).toEqual(['one', 'What next?', 'two']);
  });

  it('replays with speech and does not wait on ask_user', async () => {
    const done = service.replay(
      [say('1', 'one'), { id: 'q', type: 'ask_user', text: 'Ready?' }, say('2', 'two')],
      { speak: true },
    );
    expect(said).toEqual(['one']);
    speech[0].resolve();
    await flush();
    expect(said).toEqual(['one', 'Ready?']);
    expect(service.waitingForUser()).toBe(false);
    speech[1].resolve();
    await flush();
    expect(said).toEqual(['one', 'Ready?', 'two']);
    speech[2].resolve();
    await done;
    expect(service.playing()).toBe(false);
  });

  it('restores a saved lesson without speaking or running', () => {
    service.restoreSaved(
      [
        { id: '1', type: 'say', text: 'Hello' },
        { id: '2', type: 'board_write', mode: 'text', content: 'API' },
        { id: '3', type: 'editor_type', language: 'python', code: 'print(1)', file: 'main.py' },
      ],
      [{ path: 'main.py', language: 'python', content: 'print(2)', tutorContent: 'print(1)' }],
    );
    expect(audio.speak).not.toHaveBeenCalled();
    expect(runner.run).not.toHaveBeenCalled();
    expect(editor.restore).toHaveBeenCalledWith([
      { path: 'main.py', language: 'python', content: 'print(2)', tutorContent: 'print(1)' },
    ]);
    expect(board.restore).toHaveBeenCalledWith([{ mode: 'text', content: 'API', emphasis: 'normal' }]);
    expect(service.transcript()).toBe('Hello');
    expect(service.lastEventId()).toBe('3');
    expect(service.playing()).toBe(false);
  });

  it('notifies a live-run handler with the real run record', async () => {
    const seen: Array<{ figureCount: number; status: string }> = [];
    service.setLiveRunHandler((record) => seen.push(record));
    runner.run.mockImplementationOnce(() => {
      const pending = gate();
      runs.push(pending);
      return pending.promise.then(() => ({
        path: 'spectrum_plot.py',
        language: 'python',
        stdout: '',
        stderr: '',
        status: 'ok' as const,
        figureCount: 1,
      }));
    });
    const done = service.beginLive();
    service.enqueue({ id: 'r', type: 'run' });
    await flush();
    runs[0].resolve();
    await flush();
    expect(seen).toEqual([expect.objectContaining({ status: 'ok', figureCount: 1 })]);
    service.endLive();
    await done;
  });
});

function say(id: string, text: string): TutorEvent {
  return { id, type: 'say', text };
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}
