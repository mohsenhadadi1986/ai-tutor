import { looksLikeMath } from './board-math';
import { DRAW_HEIGHT, DRAW_WIDTH } from './board-draw';
import { PLOT_HEIGHT, PLOT_WIDTH } from './board-plot';

/** ViewBox width of the board. Text must wrap inside this. */
export const BOARD_VIEW_WIDTH = 640;
export const BOARD_PAD_X = 24;
export const BOARD_PAD_TOP = 24;
export const BOARD_TEXT_SIZE = 28;
export const BOARD_LABEL_SIZE = 20;
export const BOARD_TEXT_LINE_HEIGHT = 34;
export const BOARD_BOX_LINE_HEIGHT = 24;
export const BOARD_MARK_GAP = 18;
export const BOARD_BOX_PAD_X = 16;
export const BOARD_BOX_PAD_Y = 14;
export const BOARD_ARROW_GAP = 10;
export const BOARD_ARROW_SIZE = 14;
export const BOARD_INNER_WIDTH = BOARD_VIEW_WIDTH - BOARD_PAD_X * 2;
/** @deprecated pixel wrap is the source of truth; kept for older tests */
export const BOARD_TEXT_MAX_CHARS = 26;
export const BOARD_BOX_MAX_CHARS = 22;
export const BOARD_TEXT_MAX_WIDTH = BOARD_INNER_WIDTH;

export type BoardMode = 'text' | 'arrow' | 'box' | 'clear' | 'new_page' | 'plot' | 'draw' | 'shape' | 'image';

export function isNewPage(mode: BoardMode | string | undefined): boolean {
  return mode === 'clear' || mode === 'new_page';
}

export interface BoardLayout {
  lines: string[];
  width: number;
  height: number;
  textX: number;
  textBaseline: number;
  lineHeight: number;
  fontSize: number;
  arrowY: number;
  arrowWidth: number;
}

/**
 * Caveat is a wide handwriting face. 0.72em is a safe average; wide glyphs cost more.
 * Prefer canvas measurement when the font is available.
 */
export function estimateTextWidth(text: string, fontSize: number): number {
  const measured = measureWithCanvas(text, fontSize);
  if (measured !== null) {
    return measured;
  }
  let width = 0;
  for (const ch of text) {
    width += glyphWidth(ch, fontSize);
  }
  return width;
}

export function wrapBoardText(
  content: string,
  maxWidth: number = BOARD_INNER_WIDTH,
  fontSize: number = BOARD_TEXT_SIZE,
): string[] {
  const items = splitOutlineItems(content);
  const lines: string[] = [];
  for (const item of items) {
    lines.push(...wrapLine(item, maxWidth, fontSize));
  }
  return lines.length > 0 ? lines : [''];
}

export function splitOutlineItems(content: string): string[] {
  const source = content ?? '';
  const items: string[] = [];
  for (const paragraph of source.split(/\r?\n/)) {
    items.push(...splitLine(paragraph.trim()));
  }
  return items.map((item) => item.trim()).filter((item) => item.length > 0);
}

export function layoutBoardMark(mode: BoardMode, content: string): BoardLayout {
  if (isNewPage(mode)) {
    return {
      lines: [],
      width: BOARD_INNER_WIDTH,
      height: 0,
      textX: BOARD_PAD_X,
      textBaseline: 0,
      lineHeight: BOARD_TEXT_LINE_HEIGHT,
      fontSize: BOARD_TEXT_SIZE,
      arrowY: 0,
      arrowWidth: 0,
    };
  }
  if (mode === 'draw' || mode === 'shape') {
    return {
      lines: [],
      width: DRAW_WIDTH,
      height: DRAW_HEIGHT,
      textX: BOARD_PAD_X,
      textBaseline: 0,
      lineHeight: BOARD_TEXT_LINE_HEIGHT,
      fontSize: BOARD_TEXT_SIZE,
      arrowY: 0,
      arrowWidth: 0,
    };
  }
  if (mode === 'plot' || mode === 'image') {
    return {
      lines: [],
      width: PLOT_WIDTH,
      height: PLOT_HEIGHT,
      textX: BOARD_PAD_X,
      textBaseline: 0,
      lineHeight: BOARD_TEXT_LINE_HEIGHT,
      fontSize: BOARD_TEXT_SIZE,
      arrowY: 0,
      arrowWidth: 0,
    };
  }
  if (mode === 'text' && looksLikeMath(content)) {
    return {
      lines: [content],
      width: BOARD_INNER_WIDTH,
      height: Math.max(BOARD_TEXT_LINE_HEIGHT, 48),
      textX: BOARD_PAD_X,
      textBaseline: BOARD_TEXT_SIZE * 0.82,
      lineHeight: BOARD_TEXT_LINE_HEIGHT,
      fontSize: BOARD_TEXT_SIZE,
      arrowY: 0,
      arrowWidth: 0,
    };
  }
  if (mode === 'box') {
    const fontSize = BOARD_LABEL_SIZE;
    const lineHeight = BOARD_BOX_LINE_HEIGHT;
    const maxInner = BOARD_INNER_WIDTH - BOARD_BOX_PAD_X * 2;
    const lines = wrapBoardText(content, maxInner, fontSize);
    const longest = Math.max(...lines.map((line) => estimateTextWidth(line, fontSize)), 0);
    const width = clamp(Math.ceil(longest + BOARD_BOX_PAD_X * 2), 140, BOARD_INNER_WIDTH);
    const height = BOARD_BOX_PAD_Y * 2 + Math.max(1, lines.length) * lineHeight;
    return {
      lines,
      width,
      height,
      textX: BOARD_PAD_X + BOARD_BOX_PAD_X,
      textBaseline: BOARD_BOX_PAD_Y + fontSize * 0.82,
      lineHeight,
      fontSize,
      arrowY: 0,
      arrowWidth: 0,
    };
  }
  if (mode === 'arrow') {
    const fontSize = BOARD_LABEL_SIZE;
    const lineHeight = BOARD_BOX_LINE_HEIGHT;
    const lines = wrapBoardText(content, BOARD_INNER_WIDTH, fontSize);
    const longest = Math.max(...lines.map((line) => estimateTextWidth(line, fontSize)), 80);
    const textHeight = Math.max(1, lines.length) * lineHeight;
    const arrowWidth = clamp(Math.ceil(longest), 160, BOARD_INNER_WIDTH);
    return {
      lines,
      width: arrowWidth,
      height: textHeight + BOARD_ARROW_GAP + BOARD_ARROW_SIZE,
      textX: BOARD_PAD_X,
      textBaseline: fontSize * 0.82,
      lineHeight,
      fontSize,
      arrowY: textHeight + BOARD_ARROW_GAP,
      arrowWidth,
    };
  }
  const fontSize = BOARD_TEXT_SIZE;
  const lineHeight = BOARD_TEXT_LINE_HEIGHT;
  const lines = wrapBoardText(content, BOARD_INNER_WIDTH, fontSize);
  return {
    lines,
    width: BOARD_INNER_WIDTH,
    height: Math.max(1, lines.length) * lineHeight,
    textX: BOARD_PAD_X,
    textBaseline: fontSize * 0.82,
    lineHeight,
    fontSize,
    arrowY: 0,
    arrowWidth: 0,
  };
}

export function markHeight(mode: BoardMode, lineCount: number): number {
  return layoutBoardMark(mode, 'x'.repeat(Math.max(1, lineCount))).height;
}

export function revealLines(lines: readonly string[], progress: number): string[] {
  const total = Math.max(1, lines.reduce((sum, line) => sum + line.length, 0));
  let remaining = Math.ceil(Math.min(1, Math.max(0, progress)) * total);
  const revealed: string[] = [];
  for (const line of lines) {
    if (remaining <= 0) {
      break;
    }
    revealed.push(line.slice(0, remaining));
    remaining -= line.length;
  }
  return revealed;
}

function splitLine(line: string): string[] {
  if (!line) {
    return [];
  }
  const parts: string[] = [];
  const heading = /={2,}\s*([^=]+?)\s*={2,}/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = heading.exec(line)) !== null) {
    parts.push(...splitList(line.slice(last, match.index)));
    parts.push(match[1].trim());
    last = match.index + match[0].length;
  }
  parts.push(...splitList(line.slice(last)));
  return parts;
}

function splitList(chunk: string): string[] {
  const trimmed = chunk.trim();
  if (!trimmed) {
    return [];
  }
  if (keepTogether(trimmed)) {
    return [trimmed];
  }
  return trimmed
    .split(/\s+(?=(?:[1-9]\d?[.)]\s+|[-•*]\s+))/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function keepTogether(chunk: string): boolean {
  if (!looksLikeMath(chunk)) {
    return false;
  }
  const marks = chunk.match(/(?:^|\s)(?:[1-9]\d?[.)]\s+|[-•*]\s+)/g);
  return (marks?.length ?? 0) < 2;
}

export function boardWriteDuration(content: string, speechMs: number | null): number {
  const chars = Math.max(1, (content ?? '').trim().length);
  const readable = Math.min(3600, Math.max(900, 420 + chars * 48));
  if (speechMs && speechMs > 0) {
    return Math.min(3600, Math.max(readable, Math.min(speechMs, readable + 600)));
  }
  return readable;
}

export function boardWriteWeight(mode: string | undefined, content: string): number {
  if (mode === 'plot' || mode === 'draw' || mode === 'shape') {
    return 1600;
  }
  if (mode === 'image') {
    return 400;
  }
  if (isNewPage(mode)) {
    return 180;
  }
  return boardWriteDuration(content, null);
}

/** Split one spoken line across N serialized board writes so ink ends with speech. */
export function splitBoardWriteDurations(
  items: Array<{ mode?: string; content?: string }>,
  speechMs: number | null,
): number[] {
  if (items.length === 0) {
    return [];
  }
  const weights = items.map((item) => boardWriteWeight(item.mode, item.content ?? ''));
  if (!speechMs || speechMs <= 0) {
    return weights;
  }
  if (items.length === 1) {
    return [Math.max(180, Math.round(speechMs))];
  }
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const durations = weights.map((weight) => Math.max(180, Math.round((speechMs * weight) / total)));
  const diff = Math.round(speechMs) - durations.reduce((sum, ms) => sum + ms, 0);
  const index = durations.indexOf(Math.max(...durations));
  durations[index] = Math.max(180, durations[index] + diff);
  return durations;
}

function wrapLine(text: string, maxWidth: number, fontSize: number): string[] {
  const limit = Math.max(24, maxWidth);
  if (estimateTextWidth(text, fontSize) <= limit) {
    return [text];
  }
  const tokens = tokenize(text);
  const lines: string[] = [];
  let current = '';
  const flush = () => {
    const trimmed = current.trim();
    if (trimmed) {
      lines.push(trimmed);
    }
    current = '';
  };
  for (const token of tokens) {
    if (!token) {
      continue;
    }
    if (estimateTextWidth(token.trim(), fontSize) > limit) {
      flush();
      lines.push(...breakLongToken(token.trim(), limit, fontSize));
      continue;
    }
    const next = current ? current + token : token;
    if (current && estimateTextWidth(next.trim(), fontSize) > limit) {
      flush();
      current = token.trimStart();
    } else {
      current = next;
    }
  }
  flush();
  return lines.length > 0 ? lines : [text];
}

function tokenize(text: string): string[] {
  return text.split(/(\s+|<--+>+|↔|→|←|—)/).filter((token) => token.length > 0);
}

function breakLongToken(token: string, maxWidth: number, fontSize: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const ch of token) {
    const next = current + ch;
    if (current && estimateTextWidth(next, fontSize) > maxWidth) {
      lines.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

function glyphWidth(ch: string, fontSize: number): number {
  if (ch === ' ') {
    return fontSize * 0.32;
  }
  if ("ilIjtfr.,:;!'|[]()/".includes(ch)) {
    return fontSize * 0.3;
  }
  if ('mwMW@%—–…↔'.includes(ch) || ch === '→' || ch === '←') {
    return fontSize * 0.95;
  }
  const code = ch.charCodeAt(0);
  if (code > 0x2e80) {
    return fontSize;
  }
  return fontSize * 0.74;
}

function measureWithCanvas(text: string, fontSize: number): number | null {
  if (typeof document === 'undefined') {
    return null;
  }
  try {
    const ctx = canvasContext();
    if (!ctx) {
      return null;
    }
    ctx.font = `${fontSize}px Caveat, cursive`;
    const width = ctx.measureText(text).width;
    if (!width || !Number.isFinite(width)) {
      return null;
    }
    // jsdom's measureText is often ~1px/char, which would under-wrap.
    if (width < text.length * fontSize * 0.35) {
      return null;
    }
    return width;
  } catch {
    return null;
  }
}

let cachedContext: CanvasRenderingContext2D | null | undefined;

function canvasContext(): CanvasRenderingContext2D | null {
  if (cachedContext !== undefined) {
    return cachedContext;
  }
  if (typeof document === 'undefined') {
    cachedContext = null;
    return null;
  }
  const canvas = document.createElement('canvas');
  cachedContext = canvas.getContext('2d');
  return cachedContext;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
