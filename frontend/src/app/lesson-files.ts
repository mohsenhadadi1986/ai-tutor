export type FileOrigin = 'tutor' | 'user' | 'project';

export function originOf(origin?: string): FileOrigin {
  if (origin === 'user' || origin === 'project') {
    return origin;
  }
  return 'tutor';
}

export interface LessonFile {
  path: string;
  language: string;
  content: string;
  /** Last complete version the tutor typed. User edits change `content` only. */
  tutorContent?: string;
  origin?: FileOrigin;
}

export interface FileReviewSnap {
  path: string;
  language: string;
  content: string;
  tutorContent: string;
  diff: string;
  origin?: FileOrigin;
}

export function lessonFilePath(file?: string, language?: string): string {
  const raw = file?.trim();
  if (!raw) {
    return defaultFileName(language);
  }
  const cleaned = raw
    .replace(/\\/g, '/')
    .split('/')
    .filter((part) => part && part !== '.' && part !== '..')
    .join('/');
  return cleaned || defaultFileName(language);
}

export function defaultFileName(language?: string): string {
  switch ((language ?? '').toLowerCase()) {
    case 'python':
      return 'main.py';
    case 'java':
      return 'Main.java';
    case 'typescript':
      return 'main.ts';
    case 'javascript':
      return 'main.js';
    default:
      return 'snippet.txt';
  }
}

export function fileNameOf(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] || path;
}

export function dirNameOf(path: string): string {
  const at = path.lastIndexOf('/');
  return at > 0 ? path.slice(0, at) : '';
}

export function languageFromPath(path: string): string {
  const name = fileNameOf(path).toLowerCase();
  const at = name.lastIndexOf('.');
  const ext = at >= 0 ? name.slice(at + 1) : '';
  switch (ext) {
    case 'py':
      return 'python';
    case 'java':
      return 'java';
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'js':
    case 'mjs':
    case 'cjs':
      return 'javascript';
    case 'json':
      return 'json';
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
      return 'css';
    case 'md':
      return 'markdown';
    case 'xml':
      return 'xml';
    case 'yml':
    case 'yaml':
      return 'yaml';
    case 'sh':
      return 'shell';
    default:
      return 'plaintext';
  }
}

export function uniqueLessonPath(files: readonly LessonFile[], wanted: string, language?: string): string {
  const path = lessonFilePath(wanted, language);
  if (!files.some((file) => file.path === path)) {
    return path;
  }
  const at = path.lastIndexOf('.');
  const stem = at >= 0 ? path.slice(0, at) : path;
  const ext = at >= 0 ? path.slice(at) : '';
  let n = 2;
  while (files.some((file) => file.path === `${stem}-${n}${ext}`)) {
    n++;
  }
  return `${stem}-${n}${ext}`;
}

export function isUserFile(file: Pick<LessonFile, 'origin'> | undefined): boolean {
  return file?.origin === 'user';
}

export function upsertFile(files: LessonFile[], next: LessonFile): LessonFile[] {
  const index = files.findIndex((file) => file.path === next.path);
  if (index < 0) {
    return [...files, next];
  }
  const copy = files.slice();
  const previous = copy[index];
  copy[index] = {
    ...previous,
    ...next,
    tutorContent: next.tutorContent ?? previous.tutorContent,
    origin: next.origin ?? previous.origin,
  };
  return copy;
}

export function hasUserEdits(file: LessonFile): boolean {
  return file.content !== (file.tutorContent ?? file.content);
}

export function fileDiff(from: string, to: string): string {
  if (from === to) {
    return '';
  }
  const left = from.split('\n');
  const right = to.split('\n');
  const lines: string[] = [];
  const n = Math.max(left.length, right.length);
  for (let i = 0; i < n; i++) {
    const a = left[i];
    const b = right[i];
    if (a === b) {
      continue;
    }
    if (a !== undefined) {
      lines.push(`-${a}`);
    }
    if (b !== undefined) {
      lines.push(`+${b}`);
    }
  }
  return lines.join('\n');
}

export function reviewFiles(files: readonly LessonFile[]): FileReviewSnap[] {
  return files.map((file) => {
    const tutorContent = file.tutorContent ?? file.content;
    return {
      path: file.path,
      language: file.language,
      content: file.content,
      tutorContent,
      diff: fileDiff(tutorContent, file.content),
      origin: originOf(file.origin),
    };
  });
}

export function persistFilesPayload(files: readonly LessonFile[]): Array<{
  name: string;
  path: string;
  language: string;
  content: string;
  tutorContent: string;
  origin: FileOrigin;
}> {
  return files.map((file) => ({
    name: file.path,
    path: file.path,
    language: file.language,
    content: file.content ?? '',
    tutorContent: file.tutorContent ?? file.content ?? '',
    origin: originOf(file.origin),
  }));
}
