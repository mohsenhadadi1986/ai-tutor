import {
  BOARD_BOX_PAD_X,
  BOARD_INNER_WIDTH,
  BOARD_LABEL_SIZE,
  BOARD_TEXT_SIZE,
  estimateTextWidth,
  layoutBoardMark,
  revealLines,
  splitOutlineItems,
  wrapBoardText,
} from './board-text';

const LONG_OUTLINE =
  'Lesson Outline 1. Architecture & Request Flow 2. Spring Boot Project Setup 3. Angular Client 4. End-to-end request';
const LONG_FLOW =
  'Spring Boot (port 8080) <---> Angular (port 4200) REST API: GET/POST/PUT/DELETE';

describe('board text layout', () => {
  it('splits a jammed outline into separate list items', () => {
    const items = splitOutlineItems(
      '=== LESSON OUTLINE === 1. What is a BST? (properties, invariants) 2. Insert 3. Search',
    );
    expect(items[0].toLowerCase()).toContain('lesson outline');
    expect(items.some((item) => item.startsWith('1.'))).toBe(true);
    expect(items.some((item) => item.startsWith('2.'))).toBe(true);
    expect(items.some((item) => item.startsWith('3.'))).toBe(true);
  });

  it('keeps explicit newlines as separate items', () => {
    expect(splitOutlineItems('left\nright')).toEqual(['left', 'right']);
  });

  it('does not treat port numbers as outline items', () => {
    expect(splitOutlineItems('Angular frontend (port 4200) HttpClient JSON')).toEqual([
      'Angular frontend (port 4200) HttpClient JSON',
    ]);
    expect(
      splitOutlineItems(
        'Spring Boot (port 8080) <---> Angular (port 4200) REST API: GET/POST/PUT/DELETE',
      ),
    ).toHaveLength(1);
  });

  it('wraps a long line so no row exceeds the board width', () => {
    const lines = wrapBoardText(LONG_OUTLINE);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((row) => estimateTextWidth(row, BOARD_TEXT_SIZE) <= BOARD_INNER_WIDTH + 1)).toBe(
      true,
    );
  });

  it('wraps LLM-style request-flow text instead of clipping it', () => {
    const lines = wrapBoardText(LONG_FLOW);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.some((row) => row.includes('GET'))).toBe(true);
    expect(lines.every((row) => estimateTextWidth(row, BOARD_TEXT_SIZE) <= BOARD_INNER_WIDTH + 1)).toBe(
      true,
    );
  });

  it('grows a box so wrapped labels stay inside it', () => {
    const layout = layoutBoardMark('box', LONG_FLOW);
    expect(layout.lines.length).toBeGreaterThan(1);
    expect(layout.width).toBeLessThanOrEqual(BOARD_INNER_WIDTH);
    const inner = layout.width - BOARD_BOX_PAD_X * 2;
    expect(layout.lines.every((row) => estimateTextWidth(row, BOARD_LABEL_SIZE) <= inner + 1)).toBe(true);
    expect(layout.height).toBeGreaterThan(40);
  });

  it('places arrow labels above the shaft so they do not overlap', () => {
    const layout = layoutBoardMark('arrow', LONG_FLOW);
    expect(layout.arrowY).toBeGreaterThan(layout.lines.length * layout.lineHeight - 1);
    expect(layout.height).toBeGreaterThan(layout.arrowY);
    expect(layout.lines.every((row) => estimateTextWidth(row, BOARD_LABEL_SIZE) <= BOARD_INNER_WIDTH + 1)).toBe(
      true,
    );
  });

  it('keeps a formula as one item', () => {
    const formula = 'E_n = n^2 \\pi^2 \\hbar^2 / (2 m L^2)';
    expect(splitOutlineItems(formula)).toEqual([formula]);
  });

  it('reveals wrapped lines in order', () => {
    expect(revealLines(['Hello', 'world'], 0.5).join('|')).toBe('Hello');
    expect(revealLines(['Hello', 'world'], 0.6).join('|')).toBe('Hello|w');
  });
});
