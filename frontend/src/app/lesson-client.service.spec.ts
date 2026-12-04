import { LessonClientService } from './lesson-client.service';
import { LessonSocket } from './lesson-socket';
import { OrchestratorService } from './orchestrator.service';

let active: LessonClientService | undefined;

describe('LessonClientService', () => {
  afterEach(() => {
    active?.interrupt();
    active = undefined;
    vi.useRealTimers();
  });

  it('sends the topic over the socket and enqueues events as they arrive', () => {
    const { client, orchestrator, socket } = setup();

    client.start('  binary search  ');
    expect(orchestrator.interrupt).toHaveBeenCalled();
    expect(orchestrator.beginLive).toHaveBeenCalled();
    expect(client.title()).toBe('binary search');
    expect(client.sessionOpen()).toBe(true);

    socket.onopen?.(new Event('open'));
    expect(socket.sent).toEqual([JSON.stringify({ type: 'start', topic: 'binary search' })]);

    socket.onmessage?.(
      message({ type: 'event', event: { id: '1', type: 'say', text: 'Hello' } }),
    );
    expect(orchestrator.enqueue).toHaveBeenCalledWith({ id: '1', type: 'say', text: 'Hello' });

    socket.onmessage?.(message({ type: 'done' }));
    expect(orchestrator.endLive).toHaveBeenCalled();
    expect(socket.closed).toBe(false);
    expect(client.sessionOpen()).toBe(true);
    expect(client.progress()).toBeNull();
  });

  it('shows generation progress then a typed lesson error', () => {
    const { client, socket } = setup();
    client.start('binary search');
    expect(client.progress()?.message).toBe('Planning...');
    socket.onmessage?.(
      message({ type: 'progress', stage: 'writing_board', message: 'Writing board...', percent: 40 }),
    );
    expect(client.progress()).toEqual({
      stage: 'writing_board',
      message: 'Writing board...',
      percent: 40,
    });
    socket.onmessage?.(
      message({
        type: 'error',
        code: 'insufficient_credit',
        message: 'Insufficient API credit',
      }),
    );
    expect(client.error()).toBe('Insufficient API credit');
    expect(client.progress()).toBeNull();
    expect(client.sessionOpen()).toBe(false);
  });

  it('sends projectId and keeps imported files after start', () => {
    const { client, socket, editor } = setup();
    const projectFile = {
      path: 'src/Hello.java',
      language: 'java',
      content: 'class Hello {}',
      tutorContent: 'class Hello {}',
      origin: 'project' as const,
    };
    editor.files = () => [projectFile];
    editor.restore = vi.fn();
    editor.setEditable = vi.fn();

    client.start('explain Hello', 'proj-1');
    socket.onopen?.(new Event('open'));
    expect(socket.sent).toEqual([
      JSON.stringify({ type: 'start', topic: 'explain Hello', projectId: 'proj-1' }),
    ]);
    expect(editor.restore).toHaveBeenCalledWith([projectFile]);
    expect(editor.setEditable).toHaveBeenCalledWith(false);
  });

  it('interrupt tells the backend to cancel the session', () => {
    const { client, orchestrator, socket } = setup();

    client.start('Spring');
    socket.onopen?.(new Event('open'));
    client.interrupt();

    expect(socket.sent).toContain(JSON.stringify({ type: 'interrupt' }));
    expect(socket.closed).toBe(true);
    expect(orchestrator.interrupt).toHaveBeenCalledTimes(2);
    expect(client.sessionOpen()).toBe(false);
  });

  it('ask sends a snapshot and keeps the socket open', () => {
    const { client, orchestrator, socket } = setup();
    orchestrator.lastEventId.mockReturnValue('java-intro');

    client.start('Spring');
    socket.onopen?.(new Event('open'));
    client.ask('  why this mapping?  ');

    expect(orchestrator.holdForFollowUp).toHaveBeenCalled();
    expect(socket.closed).toBe(false);
    const payload = JSON.parse(socket.sent[1] as string) as {
      type: string;
      question: string;
      lastEventId: string;
      files: unknown[];
      spoken: string[];
    };
    expect(payload).toMatchObject({
      type: 'ask',
      question: 'why this mapping?',
      lastEventId: 'java-intro',
      spoken: ['Here is a tiny controller.'],
    });
    expect(payload.files).toEqual([
      {
        path: 'Main.java',
        language: 'java',
        content: 'class Main {}',
        tutorContent: 'class Main {}',
        diff: '',
        origin: 'tutor',
      },
    ]);
  });

  it('review sends files, tutor diff, and last run over the open socket', () => {
    const { client, orchestrator, socket, runner } = setup();
    orchestrator.lastEventId.mockReturnValue('py-run');
    runner.lastResult.mockReturnValue({
      path: 'examples/two_sum.py',
      language: 'python',
      stdout: '',
      stderr: 'SyntaxError: invalid syntax',
      status: 'error',
      figureCount: 0,
    });

    client.start('Spring');
    socket.onopen?.(new Event('open'));
    client.review('run_error');

    expect(orchestrator.holdForFollowUp).toHaveBeenCalled();
    const payload = JSON.parse(socket.sent[1] as string) as {
      type: string;
      reason: string;
      lastEventId: string;
      files: Array<{ diff: string }>;
      lastRun: { status: string; stderr: string; figureCount: number; summary: string };
    };
    expect(payload.type).toBe('review');
    expect(payload.reason).toBe('run_error');
    expect(payload.lastEventId).toBe('py-run');
    expect(payload.lastRun).toMatchObject({
      status: 'error',
      stderr: 'SyntaxError: invalid syntax',
      figureCount: 0,
    });
    expect(payload.lastRun.summary).toContain('figures=0');
    expect(payload.files[0].diff).toBe('');
  });

  it('reportRun sends the real result including figure count', () => {
    const { client, orchestrator, socket, runner } = setup();
    runner.lastResult.mockReturnValue({
      path: 'spectrum_plot.py',
      language: 'python',
      stdout: '',
      stderr: '',
      status: 'ok',
      figureCount: 1,
    });
    client.start('why is the sky blue');
    socket.onopen?.(new Event('open'));
    client.reportRun({ status: 'ok' });
    expect(orchestrator.holdForFollowUp).toHaveBeenCalled();
    const payload = JSON.parse(socket.sent.at(-1) as string) as {
      type: string;
      reason: string;
      lastRun: { status: string; figureCount: number; summary: string };
    };
    expect(payload.type).toBe('review');
    expect(payload.reason).toBe('run_result');
    expect(payload.lastRun.figureCount).toBe(1);
    expect(payload.lastRun.summary).toContain('figures=1');
  });

  it('canReview is true once the session is open and files exist', () => {
    const { client, socket } = setup();
    expect(client.canReview()).toBe(false);
    client.start('Spring');
    socket.onopen?.(new Event('open'));
    expect(client.sessionOpen()).toBe(true);
    expect(client.canReview()).toBe(true);
  });

  it('pauseForStudent cancels the tutor turn without closing the socket', () => {
    const { client, orchestrator, socket } = setup();
    client.start('Spring');
    socket.onopen?.(new Event('open'));
    client.pauseForStudent();
    expect(socket.sent).toContain(JSON.stringify({ type: 'interrupt' }));
    expect(socket.closed).toBe(false);
    expect(orchestrator.pauseForStudent).toHaveBeenCalled();
  });

  it('persists the current files over the live socket', () => {
    const { client, socket, editor } = setup();
    editor.files = () => [
      {
        path: 'notes.py',
        language: 'python',
        content: 'print(1)',
        tutorContent: 'print(1)',
        origin: 'user' as const,
      },
    ];
    client.start('Spring');
    socket.onopen?.(new Event('open'));
    socket.onmessage?.(message({ type: 'session', sessionId: 'abc' }));
    expect(client.persistedId()).toBe('abc');
    client.persistFilesNow();
    const payload = JSON.parse(socket.sent.at(-1) as string) as {
      type: string;
      files: Array<{ name: string; origin: string }>;
    };
    expect(payload.type).toBe('files');
    expect(payload.files[0]).toMatchObject({ name: 'notes.py', origin: 'user' });
  });

  it('answer unblocks ask_user and tells the backend', () => {
    const { client, orchestrator, socket } = setup();
    client.start('Spring');
    socket.onopen?.(new Event('open'));
    client.answer('  the HTTP response  ');
    expect(orchestrator.provideAnswer).toHaveBeenCalledWith('the HTTP response');
    expect(socket.sent).toContain(JSON.stringify({ type: 'answer', text: 'the HTTP response' }));
  });
});

function setup(): {
  client: LessonClientService;
  editor: {
    files: () => unknown[];
    activePath: () => string;
    file: () => string;
    restore?: ReturnType<typeof vi.fn>;
    setEditable?: ReturnType<typeof vi.fn>;
  };
  orchestrator: {
    beginLive: ReturnType<typeof vi.fn>;
    enqueue: ReturnType<typeof vi.fn>;
    endLive: ReturnType<typeof vi.fn>;
    interrupt: ReturnType<typeof vi.fn>;
    holdForFollowUp: ReturnType<typeof vi.fn>;
    setLiveRunHandler: ReturnType<typeof vi.fn>;
    provideAnswer: ReturnType<typeof vi.fn>;
    pauseForStudent: ReturnType<typeof vi.fn>;
    lastEventId: ReturnType<typeof vi.fn>;
    waitingForUser: ReturnType<typeof vi.fn>;
    studentCanEdit: ReturnType<typeof vi.fn>;
  };
  runner: { lastResult: ReturnType<typeof vi.fn> };
  socket: LessonSocket & { sent: string[]; closed: boolean };
} {
  const orchestrator = {
    beginLive: vi.fn(),
    enqueue: vi.fn(),
    endLive: vi.fn(),
    interrupt: vi.fn(),
    holdForFollowUp: vi.fn(),
    setLiveRunHandler: vi.fn(),
    provideAnswer: vi.fn(),
    pauseForStudent: vi.fn(),
    lastEventId: vi.fn(() => ''),
    waitingForUser: vi.fn(() => false),
    studentCanEdit: vi.fn(() => false),
  };
  const editor = {
    files: () => [{ path: 'Main.java', language: 'java', content: 'class Main {}' }],
    activePath: () => 'Main.java',
    file: () => 'Main.java',
    onPersistFiles: undefined as ((handler: () => void) => void) | undefined,
  };
  const session = {
    boardNotes: () => [{ mode: 'text', content: 'API' }],
    spoken: () => ['Here is a tiny controller.'],
  };
  const runner = {
    lastResult: vi.fn(() => null),
  };
  const socket = fakeSocket();
  const client = new LessonClientService(
    orchestrator as unknown as OrchestratorService,
    editor as never,
    session as never,
    runner as never,
    () => socket,
  );
  active = client;
  return { client, orchestrator, runner, socket, editor };
}

function fakeSocket(): LessonSocket & { sent: string[]; closed: boolean } {
  const socket = {
    sent: [] as string[],
    closed: false,
    onopen: null as LessonSocket['onopen'],
    onmessage: null as LessonSocket['onmessage'],
    onerror: null as LessonSocket['onerror'],
    onclose: null as LessonSocket['onclose'],
    send(data: string) {
      this.sent.push(data);
    },
    close() {
      this.closed = true;
    },
  };
  return socket;
}

function message(payload: unknown): MessageEvent<string> {
  return { data: JSON.stringify(payload) } as MessageEvent<string>;
}
