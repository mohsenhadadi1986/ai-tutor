import {
  defaultFileName,
  fileDiff,
  hasUserEdits,
  languageFromPath,
  lessonFilePath,
  originOf,
  reviewFiles,
  uniqueLessonPath,
  upsertFile,
} from './lesson-files';

describe('lesson file paths', () => {
  it('keeps a relative Java path and strips parent traversal', () => {
    expect(lessonFilePath('backend/src/main/java/GreetingController.java')).toBe(
      'backend/src/main/java/GreetingController.java',
    );
    expect(lessonFilePath('../secret/../../etc/passwd')).toBe('secret/etc/passwd');
  });

  it('names an untitled file from the language', () => {
    expect(lessonFilePath(undefined, 'python')).toBe('main.py');
    expect(defaultFileName('java')).toBe('Main.java');
  });

  it('updates an existing path instead of duplicating it', () => {
    const once = upsertFile([], { path: 'a.ts', language: 'typescript', content: 'a' });
    const twice = upsertFile(once, { path: 'a.ts', language: 'typescript', content: 'ab' });
    expect(twice).toEqual([{ path: 'a.ts', language: 'typescript', content: 'ab' }]);
  });

  it('keeps tutorContent when a user edit only sends content', () => {
    const tutor = upsertFile([], { path: 'a.py', language: 'python', content: 'print(1)', tutorContent: 'print(1)' });
    const edited = upsertFile(tutor, { path: 'a.py', language: 'python', content: 'print(2)' });
    expect(edited[0].tutorContent).toBe('print(1)');
    expect(hasUserEdits(edited[0])).toBe(true);
  });

  it('builds a line diff and a review snapshot', () => {
    expect(fileDiff('a\nb', 'a\nc')).toBe('-b\n+c');
    expect(fileDiff('same', 'same')).toBe('');
    const snaps = reviewFiles([
      { path: 'a.py', language: 'python', content: 'print(2)', tutorContent: 'print(1)' },
    ]);
    expect(snaps[0].diff).toBe('-print(1)\n+print(2)');
    expect(snaps[0].tutorContent).toBe('print(1)');
    expect(snaps[0].origin).toBe('tutor');
    expect(originOf('project')).toBe('project');
    expect(originOf('user')).toBe('user');
    expect(reviewFiles([{ path: 'A.java', language: 'java', content: 'class A {}', origin: 'project' }])[0].origin).toBe(
      'project',
    );
  });

  it('infers language and unique names from a path', () => {
    expect(languageFromPath('src/App.ts')).toBe('typescript');
    expect(languageFromPath('notes.py')).toBe('python');
    const first = uniqueLessonPath([], 'notes.py');
    const second = uniqueLessonPath([{ path: 'notes.py', language: 'python', content: '' }], 'notes.py');
    expect(first).toBe('notes.py');
    expect(second).toBe('notes-2.py');
  });
});
