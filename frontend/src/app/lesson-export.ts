import { splitOutlineItems } from './board-text';
import { formatRunLog, RunRecord } from './code-run';
import { LessonFile, fileNameOf } from './lesson-files';

export interface LessonSnapshot {
  title: string;
  spoken: string[];
  board: Array<{ mode: string; content: string }>;
  files: LessonFile[];
  runs?: RunRecord[];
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
  const [{ default: JSZip }, pdfBytes] = await Promise.all([
    import('jszip'),
    buildLessonPdf(snapshot, options?.fontBytes),
  ]);
  const zip = new JSZip();
  zip.file('lesson.pdf', pdfBytes);
  for (const file of snapshot.files) {
    zip.file(file.path, file.content ?? '');
  }
  const runs = snapshot.runs ?? [];
  runs.forEach((run, index) => {
    const name = run.path.replace(/[^\w./-]+/g, '_').replace(/^\/+/, '') || 'snippet';
    zip.file(`output/run-${index + 1}-${fileNameOf(name)}.txt`, formatRunLog(run) + '\n');
  });
  return zip.generateAsync({ type: 'blob' });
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
