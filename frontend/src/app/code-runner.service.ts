import { Inject, Injectable, InjectionToken, Optional, signal } from '@angular/core';
import { CodeSandbox, WorkerCodeSandbox } from './code-sandbox';
import {
  classifyRun,
  pythonRunTimeoutMs,
  RunOptions,
  RunRecord,
  RUN_TIMEOUT_MS,
  unsupportedMessage,
} from './code-run';
import { packagesFromImports } from './python-packages';
import { EditorService } from './editor.service';
import { LessonFile } from './lesson-files';
import { LessonSessionService } from './lesson-session.service';
import { TerminalService } from './terminal.service';

export const CODE_SANDBOX = new InjectionToken<CodeSandbox>('CODE_SANDBOX');

@Injectable({ providedIn: 'root' })
export class CodeRunnerService {
  readonly running = signal(false);
  readonly lastResult = signal<RunRecord | null>(null);

  private token = 0;
  private nextId = 1;
  private readonly sandbox: CodeSandbox;

  constructor(
    private readonly editor: EditorService,
    private readonly terminal: TerminalService,
    private readonly session: LessonSessionService,
    @Optional() @Inject(CODE_SANDBOX) sandbox?: CodeSandbox,
  ) {
    this.sandbox = sandbox ?? new WorkerCodeSandbox();
  }

  async run(options: RunOptions = {}): Promise<RunRecord> {
    const file = this.resolveFile(options.file);
    if (!file) {
      const record = this.finish({
        path: options.file?.trim() || '',
        language: '',
        stdout: '',
        stderr: options.file?.trim()
          ? `No such file: ${options.file.trim()}`
          : 'Nothing to run.',
        status: 'error',
        figureCount: 0,
      });
      this.terminal.writeln(`$ run`);
      this.terminal.writeStderr(record.stderr + '\n');
      return record;
    }

    const kind = classifyRun(file.language, file.path, file.content);
    this.terminal.writeln(`$ run ${file.path}`);
    if (kind === 'unsupported') {
      const message = unsupportedMessage(file.language, file.path, file.content);
      this.terminal.writeln(message);
      return this.finish({
        path: file.path,
        language: file.language,
        stdout: '',
        stderr: message,
        status: 'unsupported',
        figureCount: 0,
      });
    }

    const id = this.nextId++;
    const token = ++this.token;
    this.running.set(true);
    this.terminal.setFigures([]);
    const packages = kind === 'python' ? packagesFromImports(file.content) : [];
    if (kind === 'python') {
      this.terminal.writeln('Loading Python (Pyodide)…');
    }

    let streamed = false;
    try {
      const result = await this.sandbox.execute({
        id,
        kind,
        code: file.content,
        stdin: options.stdin,
        args: options.args,
        packages,
        timeoutMs: kind === 'python' ? pythonRunTimeoutMs(packages, file.content) : RUN_TIMEOUT_MS,
        onStatus: (text) => {
          if (token !== this.token) {
            return;
          }
          this.terminal.writeln(text);
        },
        onOutput: (stream, text) => {
          if (token !== this.token) {
            return;
          }
          streamed = true;
          if (stream === 'stderr') {
            this.terminal.writeStderr(text);
          } else {
            this.terminal.write(text);
          }
        },
      });
      if (token !== this.token) {
        return this.cancelled(file);
      }
      const figures = result.figures ?? [];
      if (!streamed) {
        this.writeResult(result.stdout, result.stderr, result.status, figures.length);
      } else if (result.status === 'timeout' || result.status === 'cancelled') {
        this.terminal.writeStderr((result.stderr || result.status) + '\n');
      } else if (result.status === 'error' && result.stderr) {
        this.terminal.writeStderr(result.stderr.endsWith('\n') ? result.stderr : result.stderr + '\n');
      } else if (!result.stdout.trim() && !result.stderr.trim() && result.status === 'ok' && figures.length === 0) {
        this.terminal.writeln('(no output)');
      }
      if (figures.length) {
        this.terminal.setFigures(figures);
        this.terminal.writeln(
          `${figures.length} figure${figures.length === 1 ? '' : 's'} captured.`,
        );
      }
      return this.finish({
        path: file.path,
        language: file.language,
        stdout: result.stdout,
        stderr: result.stderr,
        status: result.status,
        figureCount: figures.length,
        figures,
      });
    } catch (err) {
      if (token !== this.token) {
        return this.cancelled(file);
      }
      const stderr = err instanceof Error ? err.message : String(err);
      this.terminal.writeStderr(stderr + '\n');
      return this.finish({
        path: file.path,
        language: file.language,
        stdout: '',
        stderr,
        status: 'error',
        figureCount: 0,
      });
    } finally {
      if (token === this.token) {
        this.running.set(false);
      }
    }
  }

  cancel(): void {
    this.token++;
    this.running.set(false);
    this.sandbox.cancel();
  }

  reset(): void {
    this.cancel();
    this.lastResult.set(null);
    this.terminal.clear();
  }

  private resolveFile(path?: string): LessonFile | undefined {
    const files = this.editor.files();
    const named = path?.trim();
    if (named) {
      return files.find((file) => file.path === named);
    }
    const active = this.editor.activePath() || this.editor.file();
    return files.find((file) => file.path === active) ?? files[files.length - 1];
  }

  private writeResult(
    stdout: string,
    stderr: string,
    status: RunRecord['status'],
    figureCount: number,
  ): void {
    if (stdout.trim()) {
      this.terminal.write(stdout.endsWith('\n') ? stdout : stdout + '\n');
    }
    if (stderr.trim()) {
      this.terminal.writeStderr(stderr.endsWith('\n') ? stderr : stderr + '\n');
    }
    if (!stdout.trim() && !stderr.trim() && figureCount === 0) {
      this.terminal.writeln(status === 'ok' ? '(no output)' : `(${status})`);
    }
  }

  private cancelled(file: LessonFile): RunRecord {
    return this.finish({
      path: file.path,
      language: file.language,
      stdout: '',
      stderr: 'Run cancelled.',
      status: 'cancelled',
      figureCount: 0,
    });
  }

  private finish(record: RunRecord): RunRecord {
    this.lastResult.set(record);
    this.session.recordRun(record);
    return record;
  }
}
