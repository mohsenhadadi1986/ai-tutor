import {
  clampTalkHeight,
  followLatest,
  isPinnedToBottom,
  talkPaneHeight,
  TALK_HEIGHT_COLLAPSED,
  TALK_HEIGHT_COMPACT,
  TALK_HEIGHT_MIN,
} from './follow-scroll';

describe('follow-scroll', () => {
  it('pins to the bottom within a small threshold', () => {
    expect(isPinnedToBottom({ scrollHeight: 400, scrollTop: 320, clientHeight: 80 })).toBe(true);
    expect(isPinnedToBottom({ scrollHeight: 400, scrollTop: 0, clientHeight: 80 })).toBe(false);
    expect(isPinnedToBottom({ scrollHeight: 80, scrollTop: 0, clientHeight: 80 })).toBe(true);
  });

  it('clamps transcript height so the board stays on screen', () => {
    expect(clampTalkHeight(10, 1080)).toBe(TALK_HEIGHT_MIN);
    expect(clampTalkHeight(900, 1080)).toBe(Math.round(1080 * 0.45));
    expect(clampTalkHeight(TALK_HEIGHT_COMPACT, 1080)).toBe(TALK_HEIGHT_COMPACT);
  });

  it('maps collapse / compact / expand to a bounded pane height', () => {
    expect(talkPaneHeight('collapsed', 200, 1080)).toBe(TALK_HEIGHT_COLLAPSED);
    expect(talkPaneHeight('compact', 200, 1080)).toBe(200);
    expect(talkPaneHeight('expanded', 80, 1000)).toBe(400);
  });

  it('follows the latest line by scrolling to the end', () => {
    const el = { scrollHeight: 500, scrollTop: 0 };
    followLatest(el);
    expect(el.scrollTop).toBe(500);
  });
});
