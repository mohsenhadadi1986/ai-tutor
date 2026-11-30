export interface LessonFile {
  path: string;
  language: string;
  content: string;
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

export function upsertFile(files: LessonFile[], next: LessonFile): LessonFile[] {
  const index = files.findIndex((file) => file.path === next.path);
  if (index < 0) {
    return [...files, next];
  }
  const copy = files.slice();
  copy[index] = next;
  return copy;
}
