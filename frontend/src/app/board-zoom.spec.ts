import {
  BOARD_ZOOM_DEFAULT,
  clampBoardZoom,
  fitWidthZoom,
  pinchBoardZoom,
  pointerDistance,
  stepBoardZoom,
} from './board-zoom';

describe('board zoom', () => {
  it('clamps and steps zoom', () => {
    expect(clampBoardZoom(0.1)).toBe(0.8);
    expect(clampBoardZoom(9)).toBe(2.6);
    expect(stepBoardZoom(1, 1)).toBeGreaterThan(1);
    expect(stepBoardZoom(1, -1)).toBeLessThan(1);
  });

  it('pinches from two pointer distances', () => {
    expect(pinchBoardZoom(1, 100, 150)).toBe(1.5);
    expect(pointerDistance({ clientX: 0, clientY: 0 }, { clientX: 3, clientY: 4 })).toBe(5);
  });

  it('fits content to the pane width', () => {
    expect(fitWidthZoom(320, 320)).toBe(BOARD_ZOOM_DEFAULT);
    expect(fitWidthZoom(320, 640)).toBe(0.8);
  });
});
