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

  it('keeps each named file and shows it again after a switch', async () => {
    vi.useFakeTimers();
    const editor = new EditorService();
    editor.setLanguage('java');
    editor.setFile('backend/src/Main.java');
    const first = editor.type('class A {}', 200);
    await vi.advanceTimersByTimeAsync(400);
    await first;
    editor.setLanguage('typescript');
    editor.setFile('frontend/src/app/a.ts');
    const second = editor.type('export const a = 1;', 200);
    await vi.advanceTimersByTimeAsync(400);
    await second;
    expect(editor.files().map((file) => file.path)).toEqual([
      'backend/src/Main.java',
      'frontend/src/app/a.ts',
    ]);
    expect(editor.files()[0].content).toBe('class A {}');
    editor.select('backend/src/Main.java');
    expect(editor.text()).toBe('class A {}');
    expect(editor.activePath()).toBe('backend/src/Main.java');
  });

  it('stores an untitled single file under a language default', async () => {
    vi.useFakeTimers();
    const editor = new EditorService();
    editor.setLanguage('python');
    const pending = editor.type('def two_sum():\n    return []', 200);
    await vi.advanceTimersByTimeAsync(800);
    await pending;
    expect(editor.files()[0]?.path).toBe('main.py');
    expect(editor.files()[0]?.content).toContain('two_sum');
  });

  it('does not treat in-progress tutor typing as a student edit', async () => {
    vi.useFakeTimers();
    const editor = new EditorService();
    editor.setLanguage('python');
    const pending = editor.type('print(1)', 160);
    expect(editor.files()[0].content).toBe('p');
    expect(editor.files()[0].tutorContent).toBe('p');
    expect(editor.editedFiles()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(400);
    await pending;
  });

  it('keeps a tutor baseline when the student edits', async () => {
    vi.useFakeTimers();
    const editor = new EditorService();
    editor.setLanguage('python');
    const pending = editor.type('print(1)', 160);
    await vi.advanceTimersByTimeAsync(400);
    await pending;
    expect(editor.files()[0].tutorContent).toBe('print(1)');
    editor.applyUserEdit('main.py', 'print(2)');
    expect(editor.text()).toBe('print(2)');
    expect(editor.files()[0].content).toBe('print(2)');
    expect(editor.files()[0].tutorContent).toBe('print(1)');
    expect(editor.editedFiles()).toHaveLength(1);
  });

  it('restores saved files including the tutor baseline', () => {
    const editor = new EditorService();
    editor.restore([
      { path: 'main.py', language: 'python', content: 'print(2)', tutorContent: 'print(1)' },
    ]);
    expect(editor.files()).toEqual([
      {
        path: 'main.py',
        language: 'python',
        content: 'print(2)',
        tutorContent: 'print(1)',
        origin: 'tutor',
      },
    ]);
    expect(editor.activePath()).toBe('main.py');
    expect(editor.text()).toBe('print(2)');
    expect(editor.editable()).toBe(true);
  });

  it('restores imported project files as read-only origin project', () => {
    const editor = new EditorService();
    editor.restore([
      { path: 'src/Hello.java', language: 'java', content: 'class Hello {}', origin: 'project' },
    ]);
    expect(editor.files()[0].origin).toBe('project');
    expect(editor.removeFile('src/Hello.java')).toBe(false);
  });

  it('creates, renames, and deletes user files only', () => {
    const editor = new EditorService();
    const persist = vi.fn();
    editor.onPersistFiles(persist);
    editor.restore([{ path: 'main.py', language: 'python', content: 'print(1)', origin: 'tutor' }]);
    expect(editor.removeFile('main.py')).toBe(false);

    const created = editor.createFile('notes.py');
    expect(created).toEqual({
      path: 'notes.py',
      language: 'python',
      content: '',
      tutorContent: '',
      origin: 'user',
    });
    expect(editor.activePath()).toBe('notes.py');
    expect(editor.createFile('notes.py')?.path).toBe('notes-2.py');
    expect(persist).toHaveBeenCalledTimes(2);

    editor.renameFile('notes.py', 'memo.py');
    expect(editor.files().map((file) => file.path)).toContain('memo.py');
    expect(editor.files().find((file) => file.path === 'memo.py')?.origin).toBe('user');
    expect(editor.removeFile('memo.py')).toBe(true);
    expect(editor.files().some((file) => file.path === 'memo.py')).toBe(false);
    expect(persist).toHaveBeenCalledTimes(4);
  });
});

