import { plotView } from './board-plot';

describe('board plots', () => {
  it('builds paths for expressions, polylines, and energy lines', () => {
    const view = plotView(
      JSON.stringify({
        title: 'Infinite well',
        xLabel: 'x',
        yLabel: 'psi',
        xMin: 0,
        xMax: 1,
        series: [
          { label: 'n=1', expr: 'sqrt(2)*sin(pi*x)', color: '#1d4ed8' },
          { label: 'V', points: [[0, 3], [0, 0], [1, 0], [1, 3]], color: '#243044' },
          { label: 'E1', y: 1.5, style: 'hline', color: '#c2410c' },
        ],
      }),
    );
    expect(view).not.toBeNull();
    expect(view?.title).toBe('Infinite well');
    expect(view?.curves).toHaveLength(3);
    expect(view?.curves[0].d.startsWith('M')).toBe(true);
    expect(view?.curves[2].kind).toBe('hline');
    expect(view?.grid.length).toBeGreaterThan(0);
  });

  it('returns null for hostile expressions', () => {
    expect(plotView(JSON.stringify({ xMin: 0, xMax: 1, series: [{ expr: 'eval(x)' }] }))).toBeNull();
  });
});
