import { PYTHON_PACKAGE_TIMEOUT_MS } from './code-run';
import { WorkerCodeSandbox } from './code-sandbox';

class FakeWorker {
  terminated = false;
  posted: unknown[] = [];
  listeners: Array<(event: MessageEvent) => void> = [];
  onerror: ((error: ErrorEvent) => void) | null = null;

  addEventListener(_type: string, listener: (event: MessageEvent) => void): void {
    this.listeners.push(listener);
  }

  removeEventListener(_type: string, listener: (event: MessageEvent) => void): void {
    this.listeners = this.listeners.filter((item) => item !== listener);
  }

  postMessage(data: unknown): void {
    this.posted.push(data);
  }

  terminate(): void {
    this.terminated = true;
  }

  emit(data: unknown): void {
    const event = { data } as MessageEvent;
    for (const listener of [...this.listeners]) {
      listener(event);
    }
  }
}

describe('WorkerCodeSandbox python worker', () => {
  const workers: FakeWorker[] = [];

  beforeEach(() => {
    workers.length = 0;
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          const worker = new FakeWorker();
          workers.push(worker);
          return worker;
        }
      },
    );
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:python' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('does not terminate the worker on cancel', async () => {
    const sandbox = new WorkerCodeSandbox();
    const pending = sandbox.execute({ id: 1, kind: 'python', code: 'print(1)' });
    await Promise.resolve();
    await Promise.resolve();
    workers[0].emit({ type: 'ready' });
    await Promise.resolve();
    await Promise.resolve();
    expect(sandbox.pythonAlive()).toBe(true);
    sandbox.cancel();
    const result = await pending;
    expect(result.status).toBe('cancelled');
    expect(workers[0].terminated).toBe(false);
    expect(sandbox.pythonAlive()).toBe(true);
  });

  it('queues a second python job until the first worker run finishes', async () => {
    const sandbox = new WorkerCodeSandbox();
    const first = sandbox.execute({ id: 1, kind: 'python', code: 'print(1)' });
    await Promise.resolve();
    await Promise.resolve();
    workers[0].emit({ type: 'ready' });
    await Promise.resolve();
    await Promise.resolve();
    const jobPosts = () => workers[0].posted.filter((item) => (item as { id?: number }).id != null);
    expect(jobPosts()).toHaveLength(1);

    const second = sandbox.execute({ id: 2, kind: 'python', code: 'print(2)' });
    await Promise.resolve();
    await Promise.resolve();
    expect(jobPosts()).toHaveLength(1);

    workers[0].emit({ id: 1, type: 'done', stdout: '1', stderr: '', figures: [] });
    await first;
    for (let i = 0; i < 20 && jobPosts().length < 2; i++) {
      await Promise.resolve();
    }
    expect(jobPosts()).toHaveLength(2);
    workers[0].emit({ id: 2, type: 'done', stdout: '2', stderr: '', figures: [] });
    await expect(second).resolves.toEqual(expect.objectContaining({ status: 'ok', stdout: '2' }));
  });

  it('terminates the worker on timeout', async () => {
    vi.useFakeTimers();
    const sandbox = new WorkerCodeSandbox();
    const pending = sandbox.execute({ id: 1, kind: 'python', code: 'print(1)' });
    await Promise.resolve();
    await Promise.resolve();
    workers[0].emit({ type: 'ready' });
    await Promise.resolve();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(PYTHON_PACKAGE_TIMEOUT_MS);
    const result = await pending;
    expect(result.status).toBe('timeout');
    expect(workers[0].terminated).toBe(true);
    expect(sandbox.pythonAlive()).toBe(false);
  });
});
