import { BOARD_TEXT_MAX_CHARS, revealLines, splitOutlineItems, wrapBoardText } from './board-text';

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

  it('wraps a long line so no row exceeds the board width', () => {
    const line =
      'What is a BST? properties, invariants, left smaller, right larger, and inorder traversal';
    const lines = wrapBoardText(line);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((row) => row.length <= BOARD_TEXT_MAX_CHARS)).toBe(true);
    expect(lines.join(' ').replace(/\s+/g, ' ')).toContain('What is a BST?');
  });

  it('does not overflow the jammed outline when wrapping', () => {
    const lines = wrapBoardText(
      '=== LESSON OUTLINE === 1. What is a BST? (properties, inv...) 2. Insert a key 3. Search',
    );
    expect(lines.every((row) => row.length <= BOARD_TEXT_MAX_CHARS)).toBe(true);
    expect(lines.length).toBeGreaterThan(2);
  });

  it('reveals wrapped lines in order', () => {
    expect(revealLines(['Hello', 'world'], 0.5).join('|')).toBe('Hello');
    expect(revealLines(['Hello', 'world'], 0.6).join('|')).toBe('Hello|w');
  });
});
