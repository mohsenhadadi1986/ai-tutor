import { confirmInterruptLesson, interruptHint } from './interrupt-confirm';

describe('confirmInterruptLesson', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not prompt when the tutor is not playing or it is the student turn', () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    expect(confirmInterruptLesson(false, false, 'Ask')).toBe(true);
    expect(confirmInterruptLesson(true, true, 'Ask')).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('prompts when a playing lesson would be interrupted', () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    expect(confirmInterruptLesson(true, false, 'Asking a question')).toBe(false);
    expect(confirm).toHaveBeenCalled();
    expect(interruptHint('Ask')).toContain('interrupts the tutor');
  });
});
