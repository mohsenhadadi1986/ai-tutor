import { BoardMark, BoardPage, BOARD_PAGE_MAX_HEIGHT } from './board.service';
import { BOARD_PAD_TOP, BOARD_VIEW_WIDTH } from './board-text';
import { plotView } from './board-plot';
import { drawView } from './board-draw';

export interface BoardPageImage {
  index: number;
  svg: string;
  width: number;
  height: number;
}

export function boardPagesForExport(pages: readonly BoardPage[]): BoardPage[] {
  return pages.filter((page) => page.marks.length > 0);
}

export function serializeBoardPage(page: BoardPage, index: number): BoardPageImage {
  const bottom = page.marks.reduce((max, mark) => Math.max(max, mark.top + mark.height), BOARD_PAD_TOP);
  const height = Math.max(320, Math.min(BOARD_PAGE_MAX_HEIGHT + 48, Math.ceil(bottom + 32)));
  const body = page.marks.map((mark) => markSvg(mark)).join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${BOARD_VIEW_WIDTH}" height="${height}" viewBox="0 0 ${BOARD_VIEW_WIDTH} ${height}">` +
    `<rect width="100%" height="100%" fill="#f7f1e3"/>` +
    `<text x="16" y="18" font-size="11" fill="#7a6a58">Page ${index + 1}</text>` +
    body +
    `</svg>`;
  return { index, svg, width: BOARD_VIEW_WIDTH, height };
}

export async function svgToPngBlob(svg: string, width: number, height: number): Promise<Blob | null> {
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    return null;
  }
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return null;
  }
  try {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const image = new Image();
      image.width = width;
      image.height = height;
      const loaded = new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('svg'));
      });
      image.src = url;
      await loaded;
      const canvas = document.createElement('canvas');
      canvas.width = width * 2;
      canvas.height = height * 2;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return null;
      }
      ctx.scale(2, 2);
      ctx.drawImage(image, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      return blob;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

function markSvg(mark: BoardMark): string {
  const y = mark.top;
  const text = escapeXml((mark.lines.length ? mark.lines : [mark.content]).join('\n'));
  if (mark.mode === 'image' && mark.content.startsWith('data:image/png')) {
    return `<image href="${escapeXml(mark.content)}" x="24" y="${y}" width="${Math.min(mark.width || 560, 592)}" height="${mark.height}" />`;
  }
  if (mark.mode === 'plot') {
    const plot = plotView(mark.content);
    if (plot) {
      return `<g transform="translate(24 ${y})">${plotInner(plot)}</g>`;
    }
  }
  if (mark.mode === 'draw' || mark.mode === 'shape') {
    const drawing = drawView(mark.content);
    if (drawing) {
      return `<g transform="translate(24 ${y})"><text x="0" y="16" font-size="16" fill="#1d140c">${escapeXml(drawing.title || 'Diagram')}</text></g>`;
    }
  }
  if (mark.mode === 'box') {
    return (
      `<g transform="translate(24 ${y})">` +
      `<rect x="0" y="0" width="${mark.width}" height="${mark.height}" rx="8" fill="none" stroke="#1d140c" />` +
      `<text x="12" y="22" font-size="18" font-family="Caveat, cursive" fill="#1d140c">${text}</text>` +
      `</g>`
    );
  }
  if (mark.mode === 'arrow') {
    const width = mark.arrowWidth || mark.width || 200;
    return (
      `<g transform="translate(24 ${y})">` +
      `<text x="0" y="20" font-size="20" font-family="Caveat, cursive" fill="#1d140c">${text}</text>` +
      `<line x1="0" y1="${mark.height - 8}" x2="${width}" y2="${mark.height - 8}" stroke="#1d140c" stroke-width="2" />` +
      `</g>`
    );
  }
  const lines = (mark.lines.length ? mark.lines : [mark.content]).map(
    (line, i) =>
      `<text x="24" y="${y + 24 + i * (mark.lineHeight || 28)}" font-size="22" font-family="Caveat, cursive" fill="#1d140c">${escapeXml(line)}</text>`,
  );
  return lines.join('');
}

function plotInner(plot: { title?: string; width: number; height: number }): string {
  const title = plot.title ? `<text x="${plot.width / 2}" y="16" text-anchor="middle" font-size="14">${escapeXml(plot.title)}</text>` : '';
  return `<rect width="${plot.width}" height="${plot.height}" fill="#fffdf8" stroke="#d9cbb8" />${title}`;
}

function escapeXml(value: string): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
