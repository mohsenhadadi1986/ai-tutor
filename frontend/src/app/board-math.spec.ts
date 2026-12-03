import { fallbackMathHtml, isBoardMath, looksLikeMath, normalizeEmphasis, toDisplayLatex } from './board-math';
import { boardWriteDuration } from './board-text';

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

  it('slows writing for long formulas and keeps short labels readable', () => {
    expect(boardWriteDuration('map', 1000)).toBe(1000);
    expect(boardWriteDuration('$E_n = n^2 \\pi^2 \\hbar^2 / (2 m L^2)$', 800)).toBeGreaterThan(900);
  });
});
