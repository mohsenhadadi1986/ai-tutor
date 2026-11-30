import { defaultFileName, lessonFilePath, upsertFile } from './lesson-files';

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
});
