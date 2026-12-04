export const TALK_HEIGHT_MIN = 56;
export const TALK_HEIGHT_COMPACT = 112;
export const TALK_HEIGHT_COLLAPSED = 40;
export const TALK_PIN_THRESHOLD = 24;

export function isPinnedToBottom(
  el: { scrollHeight: number; scrollTop: number; clientHeight: number },
  threshold: number = TALK_PIN_THRESHOLD,
): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
}

export function clampTalkHeight(px: number, viewportHeight: number): number {
  const raw = Number.isFinite(px) ? px : TALK_HEIGHT_COMPACT;
  const max = Math.max(TALK_HEIGHT_MIN, Math.round(viewportHeight * 0.45));
  return Math.min(max, Math.max(TALK_HEIGHT_MIN, Math.round(raw)));
}

export function talkPaneHeight(
  mode: 'collapsed' | 'compact' | 'expanded',
  talkHeight: number,
  viewportHeight: number,
): number {
  if (mode === 'collapsed') {
    return TALK_HEIGHT_COLLAPSED;
  }
  const compact = clampTalkHeight(talkHeight, viewportHeight);
  if (mode === 'expanded') {
    return Math.max(compact, Math.round(viewportHeight * 0.4));
  }
  return compact;
}

export function followLatest(el: { scrollHeight: number; scrollTop: number }): void {
  el.scrollTop = el.scrollHeight;
}
