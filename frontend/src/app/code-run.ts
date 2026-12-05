import { fileNameOf } from './lesson-files';

export type RunKind = 'python' | 'javascript' | 'typescript' | 'unsupported';

export type RunStatus = 'ok' | 'error' | 'timeout' | 'cancelled' | 'unsupported';

export interface RunOptions {
  file?: string;
  stdin?: string;
  args?: string[];
}

export interface RunRecord {
  path: string;
  language: string;
  stdout: string;
  stderr: string;
  status: RunStatus;
  figureCount: number;
  figures?: string[];
}

export const RUN_TIMEOUT_MS = 8000;
export const PYTHON_RUN_TIMEOUT_MS = 20_000;
export const PYTHON_HEAVY_RUN_TIMEOUT_MS = 45_000;
export const PYTHON_PACKAGE_TIMEOUT_MS = 90_000;
const PYTHON_HEAVY_PACKAGES = new Set([
  'matplotlib',
  'scipy',
  'scikit-learn',
  'pandas',
  'numpy',
  'pillow',
  'sympy',
]);

/** First plots and scientific imports need a longer run window after packages load. */
export function pythonRunTimeoutMs(packages: readonly string[] = [], code = ''): number {
  if (packages.some((name) => PYTHON_HEAVY_PACKAGES.has(name))) {
    return PYTHON_HEAVY_RUN_TIMEOUT_MS;
  }
  if (/\b(matplotlib|pyplot|plt\.|scipy|sklearn|pandas)\b/.test(code)) {
    return PYTHON_HEAVY_RUN_TIMEOUT_MS;
  }
  return PYTHON_RUN_TIMEOUT_MS;
}
export const RUN_OUTPUT_LIMIT = 4000;
export const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/';
export const TYPESCRIPT_CDN = 'https://cdn.jsdelivr.net/npm/typescript@5.9.2/lib/typescript.js';

export function extensionOf(path: string): string {
  const name = fileNameOf(path);
  const at = name.lastIndexOf('.');
  return at >= 0 ? name.slice(at + 1).toLowerCase() : '';
}

export function looksLikeAngularProject(path: string, code: string): boolean {
  const blob = `${path}\n${code}`;
  return /from\s+['"]@angular\//.test(blob) || /['"]@angular\//.test(code);
}

export function looksLikeSpring(path: string, code: string): boolean {
  const blob = `${path}\n${code}`.toLowerCase();
  return blob.includes('springframework') || blob.includes('spring boot') || blob.includes('springboot');
}

export function classifyRun(language: string, path: string, code: string): RunKind {
  const lang = (language || '').toLowerCase();
  const ext = extensionOf(path);
  if (lang === 'python' || ext === 'py') {
    return 'python';
  }
  if (lang === 'javascript' || ext === 'js' || ext === 'mjs' || ext === 'cjs') {
    return 'javascript';
  }
  if (lang === 'typescript' || ext === 'ts' || ext === 'tsx') {
    if (looksLikeAngularProject(path, code)) {
      return 'unsupported';
    }
    return 'typescript';
  }
  return 'unsupported';
}

export function unsupportedMessage(language: string, path: string, code: string): string {
  if (looksLikeAngularProject(path, code)) {
    return 'Angular projects are not runnable in the browser yet.';
  }
  if ((language || '').toLowerCase() === 'java' || extensionOf(path) === 'java') {
    if (looksLikeSpring(path, code)) {
      return 'Spring Boot is not runnable in the browser yet.';
    }
    return 'Java is not runnable in the browser yet.';
  }
  const label = prettyLanguage(language, path);
  return `${label} is not runnable in the browser yet.`;
}

export function prettyLanguage(language: string, path: string): string {
  const lang = (language || '').trim();
  if (lang) {
    return lang.charAt(0).toUpperCase() + lang.slice(1);
  }
  const ext = extensionOf(path);
  return ext ? ext.toUpperCase() : 'This language';
}

export function executeJavaScript(
  code: string,
  options: { stdin?: string; args?: string[] } = {},
): { stdout: string; stderr: string; status: 'ok' | 'error' } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const write = (target: string[], args: unknown[]) => {
    target.push(args.map(stringify).join(' '));
  };
  const consoleLike = {
    log: (...args: unknown[]) => write(stdout, args),
    info: (...args: unknown[]) => write(stdout, args),
    debug: (...args: unknown[]) => write(stdout, args),
    warn: (...args: unknown[]) => write(stderr, args),
    error: (...args: unknown[]) => write(stderr, args),
  };
  try {
    const fn = new Function('stdin', 'args', 'console', code);
    const result = fn(options.stdin ?? '', options.args ?? [], consoleLike);
    if (result !== undefined) {
      stdout.push(stringify(result));
    }
    return { stdout: stdout.join('\n'), stderr: stderr.join('\n'), status: 'ok' };
  } catch (err) {
    stderr.push(err instanceof Error ? err.message : String(err));
    return { stdout: stdout.join('\n'), stderr: stderr.join('\n'), status: 'error' };
  }
}

export function formatRunLog(record: RunRecord): string {
  const lines = [`$ run ${record.path} (${record.status})`];
  if (record.figureCount > 0) {
    lines.push(`${record.figureCount} figure${record.figureCount === 1 ? '' : 's'}`);
  }
  if (record.stdout.trim()) {
    lines.push(record.stdout.replace(/\s+$/, ''));
  }
  if (record.stderr.trim()) {
    lines.push(record.stderr.replace(/\s+$/, ''));
  }
  if (!record.stdout.trim() && !record.stderr.trim() && record.figureCount === 0) {
    lines.push('(no output)');
  }
  return lines.join('\n');
}

/** Compact run result for the tutor. Never includes figure bytes. */
export function formatRunResult(record: {
  path: string;
  status: RunStatus;
  stdout: string;
  stderr: string;
  figureCount: number;
}): string {
  const figures = Number.isFinite(record.figureCount) ? Math.max(0, record.figureCount) : 0;
  const lines = [`status=${record.status} file=${record.path} figures=${figures}`];
  const stdout = clipRunOutput(record.stdout);
  const stderr = clipRunOutput(record.stderr);
  if (stdout) {
    lines.push('stdout:', stdout);
  }
  if (stderr) {
    lines.push('stderr:', stderr);
  }
  if (!stdout && !stderr && figures === 0) {
    lines.push(record.status === 'ok' ? '(no output, no figures)' : `(${record.status})`);
  }
  return lines.join('\n');
}

export function clipRunOutput(text: string, max = RUN_OUTPUT_LIMIT): string {
  const value = (text ?? '').replace(/\s+$/, '');
  if (value.length <= max) {
    return value;
  }
  return value.slice(0, max) + '\n…(truncated)';
}

function stringify(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean' || value == null) {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
