import { boardPagesForExport, serializeBoardPage, svgToPngBlob } from './board-page-export';
import { BoardPage } from './board.service';
import { splitOutlineItems } from './board-text';
import { formatRunLog, RunRecord } from './code-run';
import { LessonFile, fileNameOf } from './lesson-files';

export type LocalSaveKind = 'board' | 'code' | 'both';

export interface LessonSnapshot {
  title: string;
  spoken: string[];
  board: Array<{ mode: string; content: string }>;
  files: LessonFile[];
  runs?: RunRecord[];
  pages?: BoardPage[];
}

export interface LocalSaveResult {
  blob: Blob;
  name: string;
}

export function lessonOutline(snapshot: LessonSnapshot): string[] {
  const items: string[] = [];
  for (const note of snapshot.board) {
    if (note.mode === 'plot' || note.mode === 'draw' || note.mode === 'shape' || note.mode === 'new_page' || note.mode === 'clear') {
      continue;
    }
    items.push(...splitOutlineItems(note.content));
  }
  return items;
}

export function lessonFileName(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
    .toLowerCase();
  return `${slug || 'lesson'}-lesson.zip`;
}

export async function buildLessonZip(
  snapshot: LessonSnapshot,
  options?: { fontBytes?: Uint8Array },
): Promise<Blob> {
  const result = await buildLocalSave(snapshot, 'both', options);
  return result.blob;
}

export async function buildLocalSave(
  snapshot: LessonSnapshot,
  kind: LocalSaveKind,
  options?: { fontBytes?: Uint8Array },
): Promise<LocalSaveResult> {
  const slug = lessonFileName(snapshot.title).replace(/-lesson\.zip$/, '');
  if (kind === 'code') {
    return buildCodeSave(snapshot, slug);
  }
  if (kind === 'board') {
    return buildBoardSave(snapshot, slug, options?.fontBytes);
  }
  return buildBothSave(snapshot, slug, options?.fontBytes);
}

async function buildCodeSave(snapshot: LessonSnapshot, slug: string): Promise<LocalSaveResult> {
  const files = snapshot.files ?? [];
  const runs = snapshot.runs ?? [];
  if (files.length === 1 && runs.length === 0) {
    const file = files[0];
    return {
      blob: new Blob([file.content ?? ''], { type: 'text/plain' }),
      name: fileNameOf(file.path) || `${slug}.txt`,
    };
  }
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  addCodeAndOutput(zip, snapshot);
  return { blob: await zip.generateAsync({ type: 'blob' }), name: `${slug}-code.zip` };
}

async function buildBoardSave(
  snapshot: LessonSnapshot,
  slug: string,
  fontBytes?: Uint8Array,
): Promise<LocalSaveResult> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  await addBoardPages(zip, snapshot, fontBytes);
  return { blob: await zip.generateAsync({ type: 'blob' }), name: `${slug}-board.zip` };
}

async function buildBothSave(
  snapshot: LessonSnapshot,
  slug: string,
  fontBytes?: Uint8Array,
): Promise<LocalSaveResult> {
  const [{ default: JSZip }, pdfBytes] = await Promise.all([
    import('jszip'),
    buildLessonPdf(snapshot, fontBytes),
  ]);
  const zip = new JSZip();
  zip.file('lesson.pdf', pdfBytes);
  zip.file('lesson.md', lessonMarkdown(snapshot));
  zip.file('lesson.json', JSON.stringify(lessonJson(snapshot), null, 2));
  addCodeAndOutput(zip, snapshot);
  await addBoardPages(zip, snapshot, fontBytes);
  return { blob: await zip.generateAsync({ type: 'blob' }), name: `${slug}-lesson.zip` };
}

function addCodeAndOutput(zip: { file: (name: string, data: string | Uint8Array | Blob) => unknown }, snapshot: LessonSnapshot): void {
  for (const file of snapshot.files) {
    zip.file(file.path, file.content ?? '');
  }
  const runs = snapshot.runs ?? [];
  runs.forEach((run, index) => {
    const name = run.path.replace(/[^\w./-]+/g, '_').replace(/^\/+/, '') || 'snippet';
    zip.file(`output/run-${index + 1}-${fileNameOf(name)}.txt`, formatRunLog(run) + '\n');
    (run.figures ?? []).forEach((src, figIndex) => {
      const bytes = pngBytesFromDataUrl(src);
      if (bytes) {
        zip.file(`output/run-${index + 1}-figure-${figIndex + 1}.png`, bytes);
      }
    });
  });
}

async function addBoardPages(
  zip: { file: (name: string, data: string | Uint8Array | Blob) => unknown },
  snapshot: LessonSnapshot,
  fontBytes?: Uint8Array,
): Promise<void> {
  const pages = boardPagesForExport(snapshot.pages ?? []);
  const images: Array<{ png: Blob | null; svg: string; index: number; width: number; height: number }> = [];
  for (const [index, page] of pages.entries()) {
    const image = serializeBoardPage(page, index);
    const png = await svgToPngBlob(image.svg, image.width, image.height);
    zip.file(`board/page-${index + 1}.svg`, image.svg);
    if (png) {
      zip.file(`board/page-${index + 1}.png`, png);
    }
    images.push({ png, svg: image.svg, index, width: image.width, height: image.height });
  }
  zip.file('board.pdf', await buildBoardPdf(snapshot, images, fontBytes));
}

export function lessonMarkdown(snapshot: LessonSnapshot): string {
  const lines = [`# ${snapshot.title || 'Lesson'}`, ''];
  if (snapshot.spoken.length) {
    lines.push('## Explanation', ...snapshot.spoken.map((text) => `- ${text}`), '');
  }
  if (snapshot.board.length) {
    lines.push('## Board');
    for (const note of snapshot.board) {
      if (note.mode === 'new_page' || note.mode === 'clear') {
        lines.push('', '---', '');
        continue;
      }
      lines.push(`- (${note.mode}) ${note.content}`);
    }
    lines.push('');
  }
  if (snapshot.files.length) {
    lines.push('## Code');
    for (const file of snapshot.files) {
      lines.push(`### ${file.path}`, '', '```' + (file.language || ''), file.content || '', '```', '');
    }
  }
  return lines.join('\n');
}

export function lessonJson(snapshot: LessonSnapshot): Record<string, unknown> {
  return {
    title: snapshot.title,
    spoken: snapshot.spoken,
    board: snapshot.board,
    files: snapshot.files.map((file) => ({ path: file.path, language: file.language, content: file.content })),
    runs: (snapshot.runs ?? []).map((run) => ({
      path: run.path,
      language: run.language,
      status: run.status,
      stdout: run.stdout,
      stderr: run.stderr,
      figureCount: run.figureCount,
    })),
  };
}

function pngBytesFromDataUrl(src: string): Uint8Array | null {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/.exec((src ?? '').trim());
  if (!match) {
    return null;
  }
  try {
    const binary = atob(match[1].replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function buildBoardPdf(
  snapshot: LessonSnapshot,
  images: Array<{ png: Blob | null; width: number; height: number }>,
  fontBytes?: Uint8Array,
): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  registerUnicodeFont(doc as unknown as PdfFontDoc, fontBytes);
  if (images.length === 0) {
    doc.setFontSize(14);
    doc.text(snapshot.title || 'Board', 52, 64);
    doc.setFontSize(11);
    doc.text('No board pages were written.', 52, 88);
    return new Uint8Array(doc.output('arraybuffer'));
  }
  for (let i = 0; i < images.length; i++) {
    if (i > 0) {
      doc.addPage();
    }
    const image = images[i];
    if (image.png) {
      const dataUrl = await blobToDataUrl(image.png);
      const pageWidth = doc.internal.pageSize.getWidth() - 48;
      const scale = pageWidth / image.width;
      const height = image.height * scale;
      doc.addImage(dataUrl, 'PNG', 24, 24, pageWidth, height);
    } else {
      doc.setFontSize(12);
      doc.text(`Board page ${i + 1}`, 52, 64);
    }
  }
  return new Uint8Array(doc.output('arraybuffer'));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function buildLessonPdf(
  snapshot: LessonSnapshot,
  fontBytes?: Uint8Array,
): Promise<Uint8Array> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const fontName = registerUnicodeFont(doc as unknown as PdfFontDoc, fontBytes);
  const margin = 52;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const width = pageWidth - margin * 2;
  let y = margin;

  const useFont = (style: 'normal' | 'bold' = 'normal', size = 11) => {
    if (fontName) {
      doc.setFont(fontName, style === 'bold' ? 'normal' : 'normal');
    } else {
      doc.setFont('helvetica', style);
    }
    doc.setFontSize(size);
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const writeWrapped = (text: string, size: number, gap = 6) => {
    useFont('normal', size);
    const lines = doc.splitTextToSize(text, width) as string[];
    for (const line of lines) {
      ensureSpace(size + 8);
      doc.text(line, margin, y);
      y += size + 4;
    }
    y += gap;
  };

  const heading = (text: string) => {
    y += 8;
    useFont('bold', 14);
    ensureSpace(28);
    doc.text(text, margin, y);
    y += 20;
  };

  useFont('bold', 20);
  writeWrapped(snapshot.title || 'Lesson', 20, 10);

  const outline = lessonOutline(snapshot);
  heading('Outline');
  if (outline.length === 0) {
    writeWrapped('No outline was written on the board.', 11);
  } else {
    for (const item of outline) {
      writeWrapped(item, 11, 2);
    }
  }

  heading('Explanation');
  if (snapshot.spoken.length === 0) {
    writeWrapped('No spoken explanation was recorded.', 11);
  } else {
    snapshot.spoken.forEach((text, index) => {
      writeWrapped(`${index + 1}. ${text}`, 11, 8);
    });
  }

  if (snapshot.board.length === 0) {
    heading('Whiteboard');
    writeWrapped('The board was empty.', 11);
  } else {
    let page = 1;
    heading(`Whiteboard page ${page}`);
    for (const note of snapshot.board) {
      if (note.mode === 'new_page' || note.mode === 'clear') {
        page += 1;
        heading(`Whiteboard page ${page}`);
        continue;
      }
      if (note.mode === 'plot' || note.mode === 'draw' || note.mode === 'shape') {
        writeWrapped(`[${note.mode}] ${note.content.slice(0, 180)}`, 10, 4);
        continue;
      }
      writeWrapped(`[${note.mode}] ${note.content}`, 11, 4);
    }
  }

  heading('Code');
  if (snapshot.files.length === 0) {
    writeWrapped('No code files were typed.', 11);
  } else {
    for (const file of snapshot.files) {
      useFont('bold', 12);
      ensureSpace(24);
      doc.text(file.path || fileNameOf(file.path), margin, y);
      y += 16;
      writeWrapped(file.content || '(empty)', 9, 12);
    }
  }

  heading('Run output');
  const runs = snapshot.runs ?? [];
  if (runs.length === 0) {
    writeWrapped('No programs were run.', 11);
  } else {
    for (const run of runs) {
      writeWrapped(formatRunLog(run), 10, 10);
    }
  }

  const buffer = doc.output('arraybuffer');
  return new Uint8Array(buffer);
}

export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

interface PdfFontDoc {
  addFileToVFS(file: string, data: string): void;
  addFont(file: string, name: string, style: string, weight?: string, encoding?: string): string;
  setFont(name: string): void;
}

function registerUnicodeFont(doc: PdfFontDoc, fontBytes?: Uint8Array): string | null {
  if (!fontBytes || fontBytes.byteLength < 100) {
    return null;
  }
  const vfsName = 'NotoSans-Regular.ttf';
  doc.addFileToVFS(vfsName, bytesToBase64(fontBytes));
  doc.addFont(vfsName, 'NotoSans', 'normal', 'normal', 'Identity-H');
  doc.setFont('NotoSans');
  return 'NotoSans';
}

export async function loadLessonFont(): Promise<Uint8Array | undefined> {
  try {
    const response = await fetch('/fonts/NotoSans-Regular.ttf');
    if (!response.ok) {
      return undefined;
    }
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return undefined;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    binary += String.fromCharCode.apply(null, Array.from(slice));
  }
  return btoa(binary);
}
