import { serializeBoardPage } from './board-page-export';

describe('board page export', () => {
  it('serializes a text page to svg', () => {
    const image = serializeBoardPage(
      {
        id: '1',
        marks: [
          {
            id: 'm1',
            mode: 'text',
            content: 'hash map',
            emphasis: 'normal',
            math: false,
            current: false,
            lines: ['hash map'],
            revealed: 'hash map',
            revealedLines: ['hash map'],
            progress: 1,
            top: 24,
            height: 34,
            width: 200,
            textX: 24,
            textBaseline: 48,
            lineHeight: 34,
            arrowY: 0,
            arrowWidth: 0,
          },
        ],
      },
      0,
    );
    expect(image.svg).toContain('hash map');
    expect(image.svg).toContain('<svg');
    expect(image.width).toBe(640);
  });
});
