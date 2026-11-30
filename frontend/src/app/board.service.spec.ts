import { BoardService } from './board.service';

describe('BoardService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes text one character at a time', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const pending = board.write('text', 'Hi', 200);

    expect(board.marks()[0].revealed).toBe('H');
    await vi.advanceTimersByTimeAsync(200);
    await pending;
    expect(board.marks()[0].revealed).toBe('Hi');
    expect(board.marks()[0].progress).toBe(1);
  });

  it('draws an arrow before it writes the label', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const pending = board.write('arrow', 'go', 200);

    expect(board.marks()[0].progress).toBeGreaterThan(0);
    expect(board.marks()[0].revealed).toBe('');
    await vi.advanceTimersByTimeAsync(200);
    await pending;
    expect(board.marks()[0].revealed).toBe('go');
  });

  it('draws a box and then its label', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const pending = board.write('box', 'seen', 200);
    expect(board.marks()[0].mode).toBe('box');
    expect(board.marks()[0].revealed).toBe('');
    await vi.advanceTimersByTimeAsync(200);
    await pending;
    expect(board.marks()[0].revealed).toBe('seen');
  });

  it('stop keeps the partial handwriting', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const pending = board.write('text', 'Hello', 500);
    const partial = board.marks()[0].revealed;
    board.stop();
    await vi.advanceTimersByTimeAsync(500);
    await pending;
    expect(board.marks()[0].revealed).toBe(partial);
    expect(partial.length).toBeLessThan('Hello'.length);
  });
});
