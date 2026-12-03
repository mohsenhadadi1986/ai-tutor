import { evalSafeExpr, parseSafeExpr } from './board-expr';

describe('safe board expressions', () => {
  it('evaluates wavefunctions without eval', () => {
    expect(evalSafeExpr('sin(0)', 0)).toBeCloseTo(0);
    expect(evalSafeExpr('sqrt(2)*sin(pi*x)', 0)).toBeCloseTo(0);
    expect(evalSafeExpr('sqrt(2)*sin(pi*x)', 0.5)).toBeGreaterThan(1.4);
    expect(evalSafeExpr('exp(-x^2)', 0)).toBeCloseTo(1);
    expect(evalSafeExpr('2x', 3)).toBeCloseTo(6);
  });

  it('rejects unknown names', () => {
    expect(() => parseSafeExpr('eval(1)')).toThrow();
    expect(() => parseSafeExpr('y+1')).toThrow();
    expect(() => parseSafeExpr('constructor')).toThrow();
  });
});
