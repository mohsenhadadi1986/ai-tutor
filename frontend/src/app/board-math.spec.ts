import {
  fallbackMathHtml,
  isBoardMath,
  isProseLabel,
  looksLikeMath,
  normalizeEmphasis,
  toDisplayLatex,
  unwrapMathDelimiters,
} from './board-math';
import { boardWriteDuration, revealLines, splitBoardWriteDurations, wrapBoardText } from './board-text';

describe('board math', () => {
  it('defaults unknown emphasis to normal', () => {
    expect(normalizeEmphasis(undefined)).toBe('normal');
    expect(normalizeEmphasis('neon')).toBe('normal');
    expect(normalizeEmphasis('formula')).toBe('formula');
  });

  it('detects formulas and not HTTP status lines', () => {
    expect(looksLikeMath('$E_n = n^2 \\pi^2 \\hbar^2 / (2 m L^2)$')).toBe(true);
    expect(isBoardMath('H psi = E psi', 'formula')).toBe(true);
    expect(looksLikeMath('status = 200')).toBe(false);
    expect(looksLikeMath('GET /hello')).toBe(false);
    expect(looksLikeMath('=== LESSON OUTLINE === 1. Insert 2. Search')).toBe(false);
    expect(looksLikeMath('/hello?name=Mohsen should greet Mohsen')).toBe(false);
    expect(isBoardMath('name=Mohsen should greet Mohsen', 'formula')).toBe(false);
    expect(isBoardMath('a=2&b=3 should return a sum', 'formula')).toBe(false);
    expect(looksLikeMath('hello_api.py')).toBe(false);
    expect(looksLikeMath('H psi = E psi')).toBe(true);
  });

  it('unwraps dollar delimiters and maps ascii names', () => {
    expect(toDisplayLatex('$E_n = n^2 pi^2 hbar^2 / (2 m L^2)$')).toContain('\\pi');
    expect(toDisplayLatex('$E_n = n^2 pi^2 hbar^2 / (2 m L^2)$')).toContain('\\hbar');
    expect(fallbackMathHtml('<H>')).toContain('&lt;');
  });

  it('treats Energy scale as handwriting, not KaTeX', () => {
    for (const label of ['Energy scale', '$Energy scale$']) {
      expect(isProseLabel(label)).toBe(true);
      expect(looksLikeMath(label)).toBe(false);
      expect(isBoardMath(label, 'formula')).toBe(false);
    }
    expect(unwrapMathDelimiters('$Energy scale$')).toBe('Energy scale');
    const lines = wrapBoardText('Energy scale');
    expect(lines.some((line) => line.includes('Energyscale'))).toBe(false);
    expect(lines.join(' ')).toMatch(/Energy\s+scale/);
    expect(revealLines(['Energy scale'], 1)).toEqual(['Energy scale']);
  });

  it('treats Radial eq as handwriting, not KaTeX', () => {
    for (const label of ['Radial eq', '$Radial eq$']) {
      expect(isProseLabel(label)).toBe(true);
      expect(looksLikeMath(label)).toBe(false);
      expect(isBoardMath(label, 'formula')).toBe(false);
    }
    const lines = wrapBoardText('Radial eq');
    expect(lines.some((line) => line.includes('Radialeq'))).toBe(false);
    expect(lines.join(' ')).toMatch(/Radial\s+eq/);
    expect(revealLines(['Radial eq'], 1)).toEqual(['Radial eq']);
  });

  it('treats z-axis as handwriting and does not misspell it as z-axit', () => {
    for (const label of ['z-axis', '$z-axis$']) {
      expect(isProseLabel(label)).toBe(true);
      expect(looksLikeMath(label)).toBe(false);
      expect(isBoardMath(label, 'formula')).toBe(false);
    }
    expect(unwrapMathDelimiters('$z-axis$')).toBe('z-axis');
    expect(wrapBoardText('z-axis').join('\n')).toBe('z-axis');
    expect(revealLines(['z-axis'], 1)).toEqual(['z-axis']);
    expect(revealLines(['z-axis'], 1)[0]).not.toBe('z-axit');
    expect(toDisplayLatex('$z-axis$')).toBe('z-axis');
  });

  it('slows writing for long formulas and keeps short labels readable', () => {
    expect(boardWriteDuration('map', 1000)).toBe(1000);
    expect(boardWriteDuration('$E_n = n^2 \\pi^2 \\hbar^2 / (2 m L^2)$', 800)).toBeGreaterThan(900);
  });

  it('splits one spoken line across N board writes', () => {
    const durations = splitBoardWriteDurations(
      [
        { mode: 'text', content: 'one' },
        { mode: 'text', content: 'two' },
        { mode: 'text', content: 'three' },
      ],
      3000,
    );
    expect(durations).toHaveLength(3);
    expect(durations.reduce((sum, ms) => sum + ms, 0)).toBe(3000);
    expect(splitBoardWriteDurations([{ mode: 'text', content: 'map' }], 2400)).toEqual([2400]);
  });
});
