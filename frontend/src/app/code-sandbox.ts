import {
  executeJavaScript,
  PYODIDE_INDEX_URL,
  PYTHON_PACKAGE_TIMEOUT_MS,
  PYTHON_RUN_TIMEOUT_MS,
  RUN_TIMEOUT_MS,
  TYPESCRIPT_CDN,
} from './code-run';
import { MATPLOTLIB_CAPTURE_PY, normalizeFigures } from './python-packages';

export const PYTHON_LOAD_TIMEOUT_MS = 60_000;
export const PYTHON_INPUT_EOF =
  'input() is not connected in this classroom. Put values in the code instead of reading from the keyboard.';

const PYTHON_BOOTSTRAP_PY = [
  'import json, sys, builtins',
  'from io import StringIO',
  'sys.stdin = StringIO(__tutor_stdin)',
  "sys.argv = ['main.py'] + json.loads(__tutor_args_json)",
  'def __tutor_input(prompt=""):',
  '    line = sys.stdin.readline()',
  '    if line == "":',
  `        raise EOFError(${JSON.stringify(PYTHON_INPUT_EOF)})`,
  '    return line.rstrip("\\n")',
  'builtins.input = __tutor_input',
].join('\n');

export interface SandboxRequest {
  id: number;
  kind: 'python' | 'javascript' | 'typescript';
  code: string;
  stdin?: string;
  args?: string[];
  packages?: string[];
  timeoutMs?: number;
  packageTimeoutMs?: number;
  onOutput?: (stream: 'stdout' | 'stderr', text: string) => void;
  onStatus?: (text: string) => void;
}

export interface SandboxResult {
  stdout: string;
  stderr: string;
  status: 'ok' | 'error' | 'timeout' | 'cancelled';
  figures: string[];
}

export interface CodeSandbox {
  execute(request: SandboxRequest): Promise<SandboxResult>;
  cancel(id?: number): void;
  /** True while a Python worker exists (tests: hold/pause must not kill it). */
  pythonAlive?(): boolean;
}

interface WorkerJob {
  id: number;
  stdout: string;
  stderr: string;
  figures: string[];
  timeoutMs: number;
  onTimeout: () => void;
  onOutput?: (stream: 'stdout' | 'stderr', text: string) => void;
  onStatus?: (text: string) => void;
  resolve: (result: SandboxResult) => void;
  timer: ReturnType<typeof setTimeout> | null;
}

/** Browser workers: Pyodide for Python, a blob worker for JS/TS. */
export class WorkerCodeSandbox implements CodeSandbox {
  private python: Worker | null = null;
  private pythonReady: Promise<Worker> | null = null;
  private pythonReadyReject: ((error: Error) => void) | null = null;
  private pythonLoadTimer: ReturnType<typeof setTimeout> | null = null;
  private pythonBusyId: number | null = null;
  private pythonBusy = false;
  private readonly pythonWaiters: Array<() => void> = [];
  private initStatus: ((text: string) => void) | null = null;
  private readonly jobs = new Map<number, WorkerJob>();

  pythonAlive(): boolean {
    return this.python !== null;
  }

  execute(request: SandboxRequest): Promise<SandboxResult> {
    if (request.kind === 'python') {
      return this.runPython(
        request,
        request.timeoutMs ?? PYTHON_RUN_TIMEOUT_MS,
        request.packageTimeoutMs ?? PYTHON_PACKAGE_TIMEOUT_MS,
      );
    }
    return this.runScript(request, request.timeoutMs ?? RUN_TIMEOUT_MS);
  }

  cancel(id?: number): void {
    if (id != null) {
      this.finish(id, { stdout: '', stderr: 'Run cancelled.', status: 'cancelled', figures: [] });
      return;
    }
    for (const jobId of [...this.jobs.keys()]) {
      this.finish(jobId, { stdout: '', stderr: 'Run cancelled.', status: 'cancelled', figures: [] });
    }
  }

  private runScript(request: SandboxRequest, timeoutMs: number): Promise<SandboxResult> {
    if (typeof Worker === 'undefined') {
      return this.runScriptFallback(request, timeoutMs);
    }
    return new Promise((resolve) => {
      const worker = new Worker(jsWorkerUrl());
      this.track(request, timeoutMs, timeoutMs, resolve, () => worker.terminate());
      worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
        this.handleMessage(request.id, event.data, () => worker.terminate());
      };
      worker.onerror = () => {
        this.finish(request.id, {
          stdout: this.jobs.get(request.id)?.stdout ?? '',
          stderr: 'JavaScript worker failed.',
          status: 'error',
          figures: [],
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
        figures: [],
      };
    }
    const raced = await raceTimeout(
      Promise.resolve(executeJavaScript(request.code, request)),
      timeoutMs,
    );
    if (raced === 'timeout') {
      return { stdout: '', stderr: `Timed out after ${timeoutMs / 1000}s.`, status: 'timeout', figures: [] };
    }
    return { ...raced, figures: [] };
  }

  private async runPython(
    request: SandboxRequest,
    timeoutMs: number,
    packageTimeoutMs: number,
  ): Promise<SandboxResult> {
    if (typeof Worker === 'undefined') {
      return {
        stdout: '',
        stderr: 'Python needs a Web Worker (Pyodide) in the browser.',
        status: 'error',
        figures: [],
      };
    }
    await this.acquirePythonSlot();
    this.pythonBusyId = request.id;
    return await new Promise((resolve) => {
      let worker: Worker | null = null;
      const onMessage = (event: MessageEvent<WorkerMessage>) => {
        this.handleMessage(request.id, event.data, () => this.resetPython());
      };
      this.track(
        request,
        packageTimeoutMs,
        timeoutMs,
        (result) => {
          worker?.removeEventListener('message', onMessage);
          resolve(result);
        },
        () => this.resetPython(),
      );
      void this.ensurePython((text) => request.onStatus?.(text))
        .then((ready) => {
          if (!this.jobs.has(request.id)) {
            this.releasePythonSlot(request.id);
            return;
          }
          worker = ready;
          ready.addEventListener('message', onMessage);
          ready.postMessage({
            id: request.id,
            kind: 'python',
            code: request.code,
            stdin: request.stdin ?? '',
            args: request.args ?? [],
            packages: request.packages ?? [],
          });
        })
        .catch((err) => {
          this.finish(request.id, {
            stdout: '',
            stderr: err instanceof Error ? err.message : String(err),
            status: 'error',
            figures: [],
          });
          this.releasePythonSlot(request.id);
        });
    });
  }

  private acquirePythonSlot(): Promise<void> {
    if (!this.pythonBusy) {
      this.pythonBusy = true;
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => this.pythonWaiters.push(resolve));
  }

  private releasePythonSlot(id?: number): void {
    if (id != null && this.pythonBusyId !== id && this.pythonBusyId != null) {
      return;
    }
    this.pythonBusyId = null;
    const next = this.pythonWaiters.shift();
    if (next) {
      next();
      return;
    }
    this.pythonBusy = false;
  }

  private ensurePython(onStatus?: (text: string) => void): Promise<Worker> {
    if (onStatus) {
      this.initStatus = onStatus;
    }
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
        if (event.data?.type === 'status' && event.data.text) {
          this.initStatus?.(event.data.text);
        }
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
    initialTimeoutMs: number,
    runTimeoutMs: number,
    resolve: (result: SandboxResult) => void,
    onTimeout: () => void,
  ): WorkerJob {
    const job: WorkerJob = {
      id: request.id,
      stdout: '',
      stderr: '',
      figures: [],
      timeoutMs: runTimeoutMs,
      onTimeout,
      onOutput: request.onOutput,
      onStatus: request.onStatus,
      resolve,
      timer: null,
    };
    this.armTimer(job, initialTimeoutMs);
    this.jobs.set(request.id, job);
    return job;
  }

  private armTimer(job: WorkerJob, timeoutMs: number): void {
    if (job.timer) {
      clearTimeout(job.timer);
    }
    job.timer = setTimeout(() => {
      job.onTimeout();
      this.finish(job.id, {
        stdout: job.stdout,
        stderr: job.stderr || `Timed out after ${timeoutMs / 1000}s.`,
        status: 'timeout',
        figures: job.figures,
      });
    }, timeoutMs);
  }

  private handleMessage(id: number, message: WorkerMessage, kill: () => void): void {
    const job = this.jobs.get(id);
    if (!job || (message.id != null && message.id !== id)) {
      if (isPythonTerminal(message) && (message.id == null || message.id === id || message.id === this.pythonBusyId)) {
        this.releasePythonSlot(typeof message.id === 'number' ? message.id : id);
      }
      if (message.type === 'fatal') {
        kill();
      }
      return;
    }
    if (message.type === 'status') {
      const text = message.text ?? '';
      if (text) {
        job.onStatus?.(text);
      }
      this.armTimer(job, PYTHON_PACKAGE_TIMEOUT_MS);
      return;
    }
    if (message.type === 'running') {
      this.armTimer(job, job.timeoutMs);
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
        figures: mergeFigures(job.figures, message.figures),
      });
      this.releasePythonSlot(id);
      return;
    }
    if (message.type === 'error') {
      this.finish(id, {
        stdout: pickOutput(job.stdout, message.stdout),
        stderr: pickOutput(job.stderr, message.stderr || message.text || 'Run failed.'),
        status: 'error',
        figures: mergeFigures(job.figures, message.figures),
      });
      this.releasePythonSlot(id);
      return;
    }
    if (message.type === 'fatal') {
      kill();
      this.finish(id, {
        stdout: job.stdout,
        stderr: message.text || 'Sandbox crashed.',
        status: 'error',
        figures: job.figures,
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
    const busyId = this.pythonBusyId;
    this.releasePythonSlot(busyId ?? undefined);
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
  figures?: unknown;
}

function mergeFigures(streamed: string[], extra?: unknown): string[] {
  const fromJob = streamed.length ? streamed : [];
  const fromMessage = normalizeFigures(extra);
  if (!fromMessage.length) {
    return fromJob;
  }
  if (!fromJob.length) {
    return fromMessage;
  }
  return [...fromJob, ...fromMessage.filter((item) => !fromJob.includes(item))];
}

function isPythonTerminal(message: WorkerMessage): boolean {
  return message.type === 'done' || message.type === 'error' || message.type === 'fatal';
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
const loaded = new Set();
const capturePy = ${JSON.stringify(MATPLOTLIB_CAPTURE_PY)};
const bootstrapPy = ${JSON.stringify(PYTHON_BOOTSTRAP_PY)};

self.onmessage = async (event) => {
  const data = event.data || {};
  if (data.type === 'init') {
    try {
      self.postMessage({ type: 'status', text: 'Loading Python (Pyodide)…' });
      await ensure(data.indexURL);
      self.postMessage({ type: 'status', text: 'Loading micropip…' });
      await loadNamed(['micropip'], 0, '');
      self.postMessage({ type: 'ready' });
    } catch (err) {
      self.postMessage({
        type: 'fatal',
        text: err && err.message ? err.message : String(err),
      });
    }
    return;
  }
  const { id, code, stdin, args, packages } = data;
  const stdout = [];
  const stderr = [];
  try {
    await ensure(data.indexURL);
    await loadNamed(['micropip', ...((packages && packages.length) ? packages : [])], id, loadLabel(packages));
    self.postMessage({ id, type: 'status', text: 'Loading packages from imports…' });
    try {
      await pyodide.loadPackagesFromImports(code);
    } catch (loadErr) {
      stderr.push(loadErr && loadErr.message ? loadErr.message : String(loadErr));
    }
    self.postMessage({ id, type: 'running' });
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
    await pyodide.runPythonAsync(bootstrapPy);
    await pyodide.runPythonAsync(capturePy);
    await pyodide.runPythonAsync(code);
    const figures = await takeFigures();
    self.postMessage({ id, type: 'done', stdout: stdout.join(''), stderr: stderr.join(''), figures: figures });
  } catch (err) {
    const text = (err && err.message ? err.message : String(err)).replace(/^PythonError:\\s*/, '');
    let figures = [];
    try { figures = await takeFigures(); } catch (ignored) {}
    self.postMessage({ id, type: 'error', text: text, stdout: stdout.join(''), stderr: stderr.join('') || text, figures: figures });
  }
};

function loadLabel(packages) {
  const names = (packages || []).filter((name) => name !== 'micropip');
  if (!names.length) {
    return (packages || []).includes('micropip') ? 'Loading micropip…' : '';
  }
  return 'Loading ' + names.join(', ') + '…';
}

async function loadNamed(names, id, label) {
  const missing = [...new Set(names)].filter((name) => name && !loaded.has(name));
  if (!missing.length) {
    return;
  }
  if (id && label) {
    self.postMessage({ id, type: 'status', text: label });
  }
  await pyodide.loadPackage(missing);
  missing.forEach((name) => loaded.add(name));
}

async function takeFigures() {
  try {
    const raw = await pyodide.runPythonAsync(
      '__tutor_capture_open()\\n__tutor_taken_figures() if "__tutor_taken_figures" in globals() else []'
    );
    if (!raw) {
      return [];
    }
    const list = typeof raw.toJs === 'function' ? Array.from(raw.toJs()) : [];
    if (typeof raw.destroy === 'function') {
      raw.destroy();
    }
    return list.filter((item) => typeof item === 'string');
  } catch (err) {
    return [];
  }
}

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
    booting = loadPyodide({ indexURL: root }).then((loadedRuntime) => {
      pyodide = loadedRuntime;
      return pyodide;
    });
  }
  return booting;
}
`;
