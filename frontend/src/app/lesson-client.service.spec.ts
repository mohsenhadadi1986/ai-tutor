import { LessonClientService } from './lesson-client.service';
import { LessonSocket } from './lesson-socket';
import { OrchestratorService } from './orchestrator.service';

describe('LessonClientService', () => {
  it('sends the topic over the socket and enqueues events as they arrive', () => {
    const orchestrator = {
      beginLive: vi.fn(),
      enqueue: vi.fn(),
      endLive: vi.fn(),
      interrupt: vi.fn(),
    };
    const socket = fakeSocket();
    const client = new LessonClientService(
      orchestrator as unknown as OrchestratorService,
      () => socket,
    );

    client.start('  binary search  ');
    expect(orchestrator.interrupt).toHaveBeenCalled();
    expect(orchestrator.beginLive).toHaveBeenCalled();
    expect(client.title()).toBe('binary search');

    socket.onopen?.(new Event('open'));
    expect(socket.sent).toEqual([JSON.stringify({ type: 'start', topic: 'binary search' })]);

    socket.onmessage?.(
      message({ type: 'event', event: { id: '1', type: 'say', text: 'Hello' } }),
    );
    expect(orchestrator.enqueue).toHaveBeenCalledWith({ id: '1', type: 'say', text: 'Hello' });

    socket.onmessage?.(message({ type: 'done' }));
    expect(orchestrator.endLive).toHaveBeenCalled();
  });

  it('interrupt tells the backend to cancel the session', () => {
    const orchestrator = {
      beginLive: vi.fn(),
      enqueue: vi.fn(),
      endLive: vi.fn(),
      interrupt: vi.fn(),
    };
    const socket = fakeSocket();
    const client = new LessonClientService(
      orchestrator as unknown as OrchestratorService,
      () => socket,
    );

    client.start('Spring');
    socket.onopen?.(new Event('open'));
    client.interrupt();

    expect(socket.sent).toContain(JSON.stringify({ type: 'interrupt' }));
    expect(socket.closed).toBe(true);
    expect(orchestrator.interrupt).toHaveBeenCalledTimes(2);
  });
});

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
