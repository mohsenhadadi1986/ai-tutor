import { drawView } from './board-draw';

describe('board draw', () => {
  it('builds paths for arrows, rects, and labels', () => {
    const view = drawView(
      JSON.stringify({
        title: 'Request flow',
        shapes: [
          { type: 'rect', x: 6, y: 28, w: 26, h: 22, label: 'client', color: '#6d28d9' },
          { type: 'arrow', x1: 34, y1: 39, x2: 46, y2: 39 },
          { type: 'circle', cx: 70, cy: 40, r: 8 },
        ],
      }),
    );
    expect(view).not.toBeNull();
    expect(view?.title).toBe('Request flow');
    expect(view?.shapes.length).toBe(3);
    expect(view?.shapes[1].d.startsWith('M')).toBe(true);
    expect(view?.shapes[0].label).toBe('client');
  });

  it('returns null for empty or non-json content', () => {
    expect(drawView('')).toBeNull();
    expect(drawView('<svg></svg>')).toBeNull();
    expect(drawView(JSON.stringify({ shapes: [] }))).toBeNull();
  });
});
