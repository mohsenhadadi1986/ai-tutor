import {
  executeJavaScript,
  PYODIDE_INDEX_URL,
  RUN_TIMEOUT_MS,
  TYPESCRIPT_CDN,
} from './code-run';

export const PYTHON_LOAD_TIMEOUT_MS = 60_000;

export interface SandboxRequest {
  id: number;
  kind: 'python' | 'javascript' | 'typescript';
  code: string;
  stdin?: string;
  args?: string[];
  timeoutMs?: number;
  onOutput?: (stream: 'stdout' | 'stderr', text: string) => void;
}

export interface SandboxResult {
  stdout: string;
  stderr: string;
  status: 'ok' | 'error' | 'timeout' | 'cancelled';
}

export interface CodeSandbox {
  execute(request: SandboxRequest): Promise<SandboxResult>;
  cancel(id?: number): void;
}

interface WorkerJob {
  id: number;
  stdout: string;
  stderr: string;
  onOutput?: (stream: 'stdout' | 'stderr', text: string) => void;
  resolve: (result: SandboxResult) => void;
  timer: ReturnType<typeof setTimeout> | null;
}

/** Browser workers: Pyodide for Python, a blob worker for JS/TS. */
export class WorkerCodeSandbox implements CodeSandbox {
  private python: Worker | null = null;
  private pythonReady: Promise<Worker> | null = null;
  private pythonReadyReject: ((error: Error) => void) | null = null;
  private pythonLoadTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly jobs = new Map<number, WorkerJob>();

  execute(request: SandboxRequest): Promise<SandboxResult> {
    const timeoutMs = request.timeoutMs ?? RUN_TIMEOUT_MS;
    if (request.kind === 'python') {
      return this.runPython(request, timeoutMs);
    }
    return this.runScript(request, timeoutMs);
  }

  cancel(id?: number): void {
    if (id != null) {
      this.finish(id, { stdout: '', stderr: 'Run cancelled.', status: 'cancelled' });
      return;
    }
    for (const jobId of [...this.jobs.keys()]) {
      this.finish(jobId, { stdout: '', stderr: 'Run cancelled.', status: 'cancelled' });
    }
    this.resetPython();
  }

  private runScript(request: SandboxRequest, timeoutMs: number): Promise<SandboxResult> {
    if (typeof Worker === 'undefined') {
      return this.runScriptFallback(request, timeoutMs);
    }
    return new Promise((resolve) => {
      const worker = new Worker(jsWorkerUrl());
      this.track(request, timeoutMs, resolve, () => worker.terminate());
      worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
        this.handleMessage(request.id, event.data, () => worker.terminate());
      };
      worker.onerror = () => {
        this.finish(request.id, {
          stdout: this.jobs.get(request.id)?.stdout ?? '',
          stderr: 'JavaScript worker failed.',
          status: 'error',
        });
        worker.terminate();
      };
      worker.postMessage({
        id: request.id,
        kind: request.kind,
        code: request.code,
        stdin: request.stdin ?? '',
        args: request.args ?? [],
        typescriptCdn: TYPESCRIPT_CDN,
      });
    });
  }

  private async runScriptFallback(
    request: SandboxRequest,
    timeoutMs: number,
  ): Promise<SandboxResult> {
    if (request.kind === 'typescript') {
      return {
        stdout: '',
        stderr: 'TypeScript needs a Web Worker to transpile in the browser.',
        status: 'error',
      };
    }
    const raced = await raceTimeout(
      Promise.resolve(executeJavaScript(request.code, request)),
      timeoutMs,
    );
    if (raced === 'timeout') {
      return { stdout: '', stderr: `Timed out after ${timeoutMs / 1000}s.`, status: 'timeout' };
    }
    return raced;
  }

  private async runPython(request: SandboxRequest, timeoutMs: number): Promise<SandboxResult> {
    if (typeof Worker === 'undefined') {
      return {
        stdout: '',
        stderr: 'Python needs a Web Worker (Pyodide) in the browser.',
        status: 'error',
      };
    }
    try {
      const worker = await this.ensurePython();
      return await new Promise((resolve) => {
        const onMessage = (event: MessageEvent<WorkerMessage>) => {
          this.handleMessage(request.id, event.data, () => this.resetPython());
        };
        this.track(request, timeoutMs, (result) => {
          worker.removeEventListener('message', onMessage);
          resolve(result);
        }, () => this.resetPython());
        worker.addEventListener('message', onMessage);
        worker.postMessage({
          id: request.id,
          kind: 'python',
          code: request.code,
          stdin: request.stdin ?? '',
          args: request.args ?? [],
        });
      });
    } catch (err) {
      return {
        stdout: '',
        stderr: err instanceof Error ? err.message : String(err),
        status: 'error',
      };
    }
  }

  private ensurePython(): Promise<Worker> {
    if (this.python && this.pythonReady) {
      return this.pythonReady;
    }
    const worker = new Worker(pythonWorkerUrl());
    this.python = worker;
    this.pythonReady = new Promise<Worker>((resolve, reject) => {
      this.pythonReadyReject = reject;
      this.pythonLoadTimer = setTimeout(() => {
        this.resetPython(new Error('Timed out loading Python (Pyodide).'));
      }, PYTHON_LOAD_TIMEOUT_MS);
      const onMessage = (event: MessageEvent<WorkerMessage>) => {
        if (event.data?.type === 'ready') {
          this.clearPythonLoadTimer();
          this.pythonReadyReject = null;
          worker.removeEventListener('message', onMessage);
          resolve(worker);
        }
        if (event.data?.type === 'fatal') {
          worker.removeEventListener('message', onMessage);
          this.resetPython(new Error(event.data.text || 'Could not load Python (Pyodide).'));
        }
      };
      worker.addEventListener('message', onMessage);
      worker.onerror = () => {
        this.resetPython(new Error('Could not start the Python worker.'));
      };
      worker.postMessage({ type: 'init', indexURL: PYODIDE_INDEX_URL });
    });
    return this.pythonReady;
  }

  private track(
    request: SandboxRequest,
    timeoutMs: number,
    resolve: (result: SandboxResult) => void,
    onTimeout: () => void,
  ): WorkerJob {
    const job: WorkerJob = {
      id: request.id,
      stdout: '',
      stderr: '',
      onOutput: request.onOutput,
      resolve,
      timer: setTimeout(() => {
        onTimeout();
        this.finish(request.id, {
          stdout: job.stdout,
          stderr: job.stderr || `Timed out after ${timeoutMs / 1000}s.`,
          status: 'timeout',
        });
      }, timeoutMs),
    };
    this.jobs.set(request.id, job);
    return job;
  }

  private handleMessage(id: number, message: WorkerMessage, kill: () => void): void {
    const job = this.jobs.get(id);
    if (!job || message.id !== id) {
      return;
    }
    if (message.type === 'stdout') {
      job.stdout += message.text ?? '';
      job.onOutput?.('stdout', message.text ?? '');
      return;
    }
    if (message.type === 'stderr') {
      job.stderr += message.text ?? '';
      job.onOutput?.('stderr', message.text ?? '');
      return;
    }
    if (message.type === 'done') {
      this.finish(id, {
        stdout: pickOutput(job.stdout, message.stdout),
        stderr: pickOutput(job.stderr, message.stderr),
        status: 'ok',
      });
      return;
    }
    if (message.type === 'error') {
      this.finish(id, {
        stdout: pickOutput(job.stdout, message.stdout),
        stderr: pickOutput(job.stderr, message.stderr || message.text || 'Run failed.'),
        status: 'error',
      });
      return;
    }
    if (message.type === 'fatal') {
      kill();
      this.finish(id, {
        stdout: job.stdout,
        stderr: message.text || 'Sandbox crashed.',
        status: 'error',
      });
    }
  }

  private finish(id: number, result: SandboxResult): void {
    const job = this.jobs.get(id);
    if (!job) {
      return;
    }
    this.jobs.delete(id);
    if (job.timer) {
      clearTimeout(job.timer);
    }
    job.resolve(result);
  }

  private resetPython(error?: Error): void {
    const rejectReady = this.pythonReadyReject;
    this.pythonReadyReject = null;
    this.clearPythonLoadTimer();
    this.python?.terminate();
    this.python = null;
    this.pythonReady = null;
    rejectReady?.(error ?? new Error('Run cancelled.'));
  }

  private clearPythonLoadTimer(): void {
    if (this.pythonLoadTimer) {
      clearTimeout(this.pythonLoadTimer);
      this.pythonLoadTimer = null;
    }
  }
}

interface WorkerMessage {
  id?: number;
  type?: string;
  text?: string;
  stdout?: string;
  stderr?: string;
}

function pickOutput(streamed: string, extra?: string): string {
  if (!extra) {
    return streamed;
  }
  if (!streamed) {
    return extra;
  }
  return streamed.includes(extra) ? streamed : extra;
}

function raceTimeout<T>(promise: Promise<T>, ms: number): Promise<T | 'timeout'> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve('timeout'), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

let jsUrl: string | null = null;
let pythonUrl: string | null = null;

function jsWorkerUrl(): string {
  jsUrl ??= URL.createObjectURL(new Blob([JS_WORKER_SOURCE], { type: 'application/javascript' }));
  return jsUrl;
}

function pythonWorkerUrl(): string {
  pythonUrl ??= URL.createObjectURL(
    new Blob([PYTHON_WORKER_SOURCE], { type: 'application/javascript' }),
  );
  return pythonUrl;
}

const JS_WORKER_SOURCE = `
self.onmessage = async (event) => {
  const { id, kind, code, stdin, args, typescriptCdn } = event.data;
  const stdout = [];
  const stderr = [];
  const write = (target, values) => target.push(values.map((v) => stringify(v)).join(' '));
  const consoleLike = {
    log: (...values) => write(stdout, values),
    info: (...values) => write(stdout, values),
    debug: (...values) => write(stdout, values),
    warn: (...values) => write(stderr, values),
    error: (...values) => write(stderr, values),
  };
  try {
    let source = code;
    if (kind === 'typescript') {
      if (typeof self.ts === 'undefined') {
        importScripts(typescriptCdn);
      }
      if (!self.ts || typeof self.ts.transpile !== 'function') {
        throw new Error('Could not load the TypeScript compiler.');
      }
      source = self.ts.transpile(code, {
        target: self.ts.ScriptTarget.ES2022,
        module: self.ts.ModuleKind.ESNext,
      });
    }
    const fn = new Function('stdin', 'args', 'console', source);
    const result = fn(stdin || '', args || [], consoleLike);
    if (result !== undefined) {
      stdout.push(stringify(result));
    }
    self.postMessage({ id, type: 'done', stdout: stdout.join('\\n'), stderr: stderr.join('\\n') });
  } catch (err) {
    stderr.push(err && err.message ? err.message : String(err));
    self.postMessage({ id, type: 'error', stdout: stdout.join('\\n'), stderr: stderr.join('\\n') });
  }
};
function stringify(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || value == null) return String(value);
  try { return JSON.stringify(value); } catch { return String(value); }
}
`;

const PYTHON_WORKER_SOURCE = `
let pyodide = null;
let booting = null;

self.onmessage = async (event) => {
  const data = event.data || {};
  if (data.type === 'init') {
    try {
      await ensure(data.indexURL);
      self.postMessage({ type: 'ready' });
    } catch (err) {
      self.postMessage({
        type: 'fatal',
        text: err && err.message ? err.message : String(err),
      });
    }
    return;
  }
  const { id, code, stdin, args } = data;
  try {
    await ensure(data.indexURL);
    const stdout = [];
    const stderr = [];
    pyodide.setStdout({
      batched: (text) => {
        stdout.push(text);
        self.postMessage({ id, type: 'stdout', text: withNewline(text) });
      },
    });
    pyodide.setStderr({
      batched: (text) => {
        stderr.push(text);
        self.postMessage({ id, type: 'stderr', text: withNewline(text) });
      },
    });
    pyodide.globals.set('__tutor_stdin', stdin || '');
    pyodide.globals.set('__tutor_args_json', JSON.stringify(args || []));
    await pyodide.runPythonAsync(
      "import json, sys\\nfrom io import StringIO\\nsys.stdin = StringIO(__tutor_stdin)\\nsys.argv = ['main.py'] + json.loads(__tutor_args_json)\\n"
    );
    await pyodide.runPythonAsync(code);
    self.postMessage({ id, type: 'done', stdout: stdout.join(''), stderr: stderr.join('') });
  } catch (err) {
    const text = err && err.message ? err.message : String(err);
    self.postMessage({ id, type: 'error', text: text });
  }
};

function withNewline(text) {
  return text.endsWith('\\n') ? text : text + '\\n';
}

function ensure(indexURL) {
  if (pyodide) {
    return Promise.resolve(pyodide);
  }
  if (!booting) {
    const root = indexURL || '${PYODIDE_INDEX_URL}';
    importScripts(root + 'pyodide.js');
    booting = loadPyodide({ indexURL: root }).then((loaded) => {
      pyodide = loaded;
      return pyodide;
    });
  }
  return booting;
}
`;
