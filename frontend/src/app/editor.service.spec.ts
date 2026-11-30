import { EditorService } from './editor.service';

describe('EditorService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('types each character across the given duration', async () => {
    vi.useFakeTimers();
    const editor = new EditorService();
    const pending = editor.type('abc', 300);

    expect(editor.text()).toBe('a');
    await vi.advanceTimersByTimeAsync(100);
    expect(editor.text()).toBe('ab');
    await vi.advanceTimersByTimeAsync(100);
    expect(editor.text()).toBe('abc');
    await pending;
  });

  it('stop leaves the partial text and ignores the rest of the animation', async () => {
    vi.useFakeTimers();
    const editor = new EditorService();
    const pending = editor.type('abcd', 400);
    expect(editor.text()).toBe('a');
    editor.stop();
    await vi.advanceTimersByTimeAsync(400);
    await pending;
    expect(editor.text()).toBe('a');
  });

  it('records highlighted lines before the editor is attached', () => {
    const editor = new EditorService();
    editor.highlight([2, 6]);
    expect(editor.highlightedLines()).toEqual([2, 6]);
  });

  it('tracks the current file path for multi-file lessons', () => {
    const editor = new EditorService();
    editor.setFile('GreetingController.java');
    expect(editor.file()).toBe('GreetingController.java');
  });
});
