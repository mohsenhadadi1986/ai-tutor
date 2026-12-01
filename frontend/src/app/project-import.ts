import { LessonFile, languageFromPath, lessonFilePath, originOf } from './lesson-files';

const IGNORED_DIRS = new Set([
  'node_modules',
  'target',
  'build',
  'dist',
  '.git',
  '.svn',
  '.idea',
  '.gradle',
  '.next',
  '__pycache__',
  'coverage',
  'vendor',
  'bin',
  'obj',
  'out',
]);

const IGNORED_NAMES = new Set([
  '.ds_store',
  'thumbs.db',
  '.env',
  '.env.local',
  '.env.production',
  'id_rsa',
  'id_ed25519',
  'credentials',
  'credentials.json',
]);

const IGNORED_EXT = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'ico',
  'pdf',
  'zip',
  'jar',
  'war',
  'class',
  'exe',
  'dll',
  'so',
  'dylib',
  'woff',
  'woff2',
  'ttf',
  'eot',
  'mp3',
  'mp4',
  'wasm',
  'pem',
  'key',
  'p12',
  'jks',
]);

export const MAX_PROJECT_FILES = 80;
export const MAX_PROJECT_FILE_BYTES = 200_000;
export const MAX_PROJECT_TOTAL_BYTES = 2_000_000;

export interface ImportedProjectFile {
  path: string;
  language: string;
  content: string;
}

export interface ImportedProject {
  id: string;
  source: string;
  label: string;
  index: {
    tree: string[];
    languages: string[];
    keyFiles: string[];
    fileCount: number;
    skipped: number;
  };
  files: ImportedProjectFile[];
}

export function sanitizeProjectPath(raw: string): string {
  return lessonFilePath(raw || '', undefined);
}

export function shouldIgnoreProjectPath(path: string): boolean {
  const parts = path.split('/').filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const lower = parts[i].toLowerCase();
    const last = i === parts.length - 1;
    if (!last && IGNORED_DIRS.has(lower)) {
      return true;
    }
    if (last) {
      if (IGNORED_NAMES.has(lower) || lower.startsWith('.env.')) {
        return true;
      }
      const at = lower.lastIndexOf('.');
      if (at >= 0 && IGNORED_EXT.has(lower.slice(at + 1))) {
        return true;
      }
    }
  }
  return parts.length === 0;
}

export async function readBrowserFiles(list: ArrayLike<File>): Promise<{
  label: string;
  files: Array<{ path: string; content: string }>;
  skipped: number;
}> {
  const incoming = Array.from(list);
  let label = 'folder';
  const first = incoming[0] as File & { webkitRelativePath?: string };
  const rel = first?.webkitRelativePath || first?.name || '';
  if (rel.includes('/')) {
    label = rel.split('/')[0] || label;
  }
  const files: Array<{ path: string; content: string }> = [];
  let skipped = 0;
  let total = 0;
  for (const file of incoming) {
    const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const path = sanitizeProjectPath(relative);
    if (!path || shouldIgnoreProjectPath(path) || file.size <= 0 || file.size > MAX_PROJECT_FILE_BYTES) {
      skipped++;
      continue;
    }
    if (files.length >= MAX_PROJECT_FILES || total + file.size > MAX_PROJECT_TOTAL_BYTES) {
      skipped++;
      continue;
    }
    const content = await file.text();
    if (content.includes('\0')) {
      skipped++;
      continue;
    }
    total += file.size;
    files.push({ path, content });
  }
  return { label, files, skipped };
}

export function toEditorFiles(project: ImportedProject): LessonFile[] {
  return project.files.map((file) => ({
    path: file.path,
    language: file.language || languageFromPath(file.path),
    content: file.content ?? '',
    tutorContent: file.content ?? '',
    origin: originOf('project'),
  }));
}

export function projectSummary(project: ImportedProject): string {
  const langs = project.index?.languages?.length ? project.index.languages.join(', ') : 'files';
  const count = project.index?.fileCount ?? project.files.length;
  return `${project.label} (${count} ${langs})`;
}
