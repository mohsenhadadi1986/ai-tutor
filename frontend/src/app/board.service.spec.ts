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

  it('stacks marks below the previous one instead of overlapping', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const first = board.write('text', 'Plan', 80);
    await vi.advanceTimersByTimeAsync(80);
    await first;
    const second = board.write('box', 'Angular UI', 80);
    await vi.advanceTimersByTimeAsync(80);
    await second;
    const [a, b] = board.marks();
    expect(b.top).toBeGreaterThanOrEqual(a.top + a.height);
  });

  it('wraps a long outline onto multiple lines that stay on the board', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const pending = board.write(
      'text',
      '=== LESSON OUTLINE === 1. What is a BST? (properties, invariants) 2. Insert 3. Search',
      80,
    );
    await vi.advanceTimersByTimeAsync(80);
    await pending;
    const mark = board.marks()[0];
    expect(mark.lines.length).toBeGreaterThan(1);
    expect(mark.width).toBeLessThanOrEqual(592);
    expect(mark.height).toBeGreaterThan(40);
  });

  it('wraps a long box label inside a box that grows with the text', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const pending = board.write(
      'box',
      'Spring Boot (port 8080) <---> Angular (port 4200) REST API: GET/POST/PUT/DELETE',
      80,
    );
    await vi.advanceTimersByTimeAsync(80);
    await pending;
    const mark = board.marks()[0];
    expect(mark.lines.length).toBeGreaterThan(1);
    expect(mark.width).toBeLessThanOrEqual(592);
    expect(mark.height).toBeGreaterThan(52);
  });

  it('keeps arrow text above the shaft', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const pending = board.write('arrow', 'Spring Boot (port 8080) <---> Angular (port 4200)', 80);
    await vi.advanceTimersByTimeAsync(80);
    await pending;
    const mark = board.marks()[0];
    expect(mark.arrowY).toBeGreaterThan(mark.lineHeight);
    expect(mark.arrowY + 8).toBeLessThanOrEqual(mark.height);
  });

  it('restores saved board marks fully revealed', () => {
    const board = new BoardService();
    board.restore([
      { mode: 'text', content: 'Plan' },
      { mode: 'box', content: 'API' },
    ]);
    expect(board.marks()).toHaveLength(2);
    expect(board.marks()[0].revealed).toBe('Plan');
    expect(board.marks()[0].progress).toBe(1);
    expect(board.marks()[1].mode).toBe('box');
    expect(board.marks()[1].top).toBeGreaterThan(board.marks()[0].top);
  });

  it('restore keeps earlier pages when a later clear starts a new page', () => {
    const board = new BoardService();
    board.restore([
      { mode: 'text', content: 'Old' },
      { mode: 'clear', content: '' },
      { mode: 'text', content: 'New' },
    ]);
    expect(board.pages()).toHaveLength(2);
    expect(board.marks()[0].content).toBe('New');
    board.showPage(0);
    expect(board.marks()[0].content).toBe('Old');
    expect(board.followingLive()).toBe(false);
    board.goLive();
    expect(board.marks()[0].content).toBe('New');
  });

  it('turns a new page instead of erasing earlier writing', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const first = board.write('text', 'Old', 80);
    await vi.advanceTimersByTimeAsync(80);
    await first;
    await board.write('new_page', '', 0);
    expect(board.pages()).toHaveLength(2);
    expect(board.pageLabel()).toBe('2/2');
    const second = board.write('text', 'New', 80);
    await vi.advanceTimersByTimeAsync(80);
    await second;
    expect(board.marks()).toHaveLength(1);
    expect(board.marks()[0].content).toBe('New');
    board.prevPage();
    expect(board.marks()[0].content).toBe('Old');
    expect(board.followingLive()).toBe(false);
  });

  it('starts a new page when the live page would overflow', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    for (let i = 0; i < 18; i++) {
      const pending = board.write('text', `Line ${i} on the board`, 40);
      await vi.advanceTimersByTimeAsync(40);
      await pending;
    }
    expect(board.pages().length).toBeGreaterThan(1);
    expect(board.followingLive()).toBe(true);
  });

  it('does not render query strings as math even with formula emphasis', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const pending = board.write('text', 'name=Mohsen should greet Mohsen', 80, { emphasis: 'formula' });
    await vi.advanceTimersByTimeAsync(80);
    await pending;
    expect(board.marks()[0].math).toBe(false);
    expect(board.marks()[0].emphasis).toBe('formula');
    expect(board.marks()[0].revealed).toBe('name=Mohsen should greet Mohsen');
  });

  it('marks the current item and can join a parallel group', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const first = board.write('text', 'One', 80, { emphasis: 'definition' });
    await vi.advanceTimersByTimeAsync(80);
    await first;
    const second = board.write('text', 'Two', 80, { joinCurrent: true, emphasis: 'formula' });
    await vi.advanceTimersByTimeAsync(80);
    await second;
    expect(board.marks()[0].current).toBe(true);
    expect(board.marks()[1].current).toBe(true);
    expect(board.marks()[0].emphasis).toBe('definition');
    expect(board.marks()[1].emphasis).toBe('formula');
    board.clearCurrent();
    expect(board.marks().every((mark) => !mark.current)).toBe(true);
  });

  it('keeps Energy scale, Radial eq, and z-axis as handwriting with spaces', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    for (const label of ['Energy scale', '$Radial eq$', 'z-axis'] as const) {
      const pending = board.write('text', label, 80, { emphasis: 'formula' });
      await vi.advanceTimersByTimeAsync(80);
      await pending;
    }
    const [energy, radial, axis] = board.marks();
    expect(energy.math).toBe(false);
    expect(energy.revealed).toContain('Energy scale');
    expect(energy.revealed).not.toContain('Energyscale');
    expect(radial.math).toBe(false);
    expect(radial.revealed).toMatch(/Radial\s+eq/);
    expect(radial.revealed).not.toContain('Radialeq');
    expect(axis.math).toBe(false);
    expect(axis.revealed).toBe('z-axis');
    expect(axis.revealed).not.toBe('z-axit');
  });

  it('pins a captured matplotlib PNG onto the live page', async () => {
    vi.useFakeTimers();
    const board = new BoardService();
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==';
    board.pinFigure(png);
    await vi.advanceTimersByTimeAsync(280);
    expect(board.marks()[0].mode).toBe('image');
    expect(board.marks()[0].content).toBe(png);
  });
});
