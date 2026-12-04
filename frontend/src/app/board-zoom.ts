export const BOARD_ZOOM_MIN = 0.8;
export const BOARD_ZOOM_MAX = 2.6;
export const BOARD_ZOOM_STEP = 0.15;
export const BOARD_ZOOM_DEFAULT = 1;

export function clampBoardZoom(value: number): number {
  if (!Number.isFinite(value)) {
    return BOARD_ZOOM_DEFAULT;
  }
  return Math.min(BOARD_ZOOM_MAX, Math.max(BOARD_ZOOM_MIN, Math.round(value * 100) / 100));
}

export function stepBoardZoom(current: number, direction: 1 | -1): number {
  return clampBoardZoom(current + direction * BOARD_ZOOM_STEP);
}

export function pinchBoardZoom(startZoom: number, startDistance: number, currentDistance: number): number {
  if (!(startDistance > 0) || !(currentDistance > 0)) {
    return clampBoardZoom(startZoom);
  }
  return clampBoardZoom(startZoom * (currentDistance / startDistance));
}

export function pointerDistance(
  a: { clientX: number; clientY: number },
  b: { clientX: number; clientY: number },
): number {
  const dx = a.clientX - b.clientX;
  const dy = a.clientY - b.clientY;
  return Math.hypot(dx, dy);
}

/** Fit content to the pane width. Zoom 1 already fills the pane; pinch-in can go below that. */
export function fitWidthZoom(viewportWidth: number, contentWidth: number): number {
  if (!(viewportWidth > 0) || !(contentWidth > 0)) {
    return BOARD_ZOOM_DEFAULT;
  }
  return clampBoardZoom(viewportWidth / contentWidth);
}
