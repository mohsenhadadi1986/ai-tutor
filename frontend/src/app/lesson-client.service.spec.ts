import { LessonClientService } from './lesson-client.service';
import { LessonSocket } from './lesson-socket';
import { OrchestratorService } from './orchestrator.service';

describe('LessonClientService', () => {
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
    expect(payload.files).toEqual([{ path: 'Main.java', language: 'java', content: 'class Main {}' }]);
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
  orchestrator: {
    beginLive: ReturnType<typeof vi.fn>;
    enqueue: ReturnType<typeof vi.fn>;
    endLive: ReturnType<typeof vi.fn>;
    interrupt: ReturnType<typeof vi.fn>;
    holdForFollowUp: ReturnType<typeof vi.fn>;
    provideAnswer: ReturnType<typeof vi.fn>;
    lastEventId: ReturnType<typeof vi.fn>;
    waitingForUser: ReturnType<typeof vi.fn>;
  };
  socket: LessonSocket & { sent: string[]; closed: boolean };
} {
  const orchestrator = {
    beginLive: vi.fn(),
    enqueue: vi.fn(),
    endLive: vi.fn(),
    interrupt: vi.fn(),
    holdForFollowUp: vi.fn(),
    provideAnswer: vi.fn(),
    lastEventId: vi.fn(() => ''),
    waitingForUser: vi.fn(() => false),
  };
  const editor = {
    files: () => [{ path: 'Main.java', language: 'java', content: 'class Main {}' }],
  };
  const session = {
    boardNotes: () => [{ mode: 'text', content: 'API' }],
    spoken: () => ['Here is a tiny controller.'],
  };
  const socket = fakeSocket();
  const client = new LessonClientService(
    orchestrator as unknown as OrchestratorService,
    editor as never,
    session as never,
    () => socket,
  );
  return { client, orchestrator, socket };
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
