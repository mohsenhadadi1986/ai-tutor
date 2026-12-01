import { MAX_PROJECT_FILES, readBrowserFiles, shouldIgnoreProjectPath, toEditorFiles } from './project-import';

describe('project import helpers', () => {
  it('ignores build folders, git, and binaries', () => {
    expect(shouldIgnoreProjectPath('node_modules/leftpad/index.js')).toBe(true);
    expect(shouldIgnoreProjectPath('backend/target/classes/A.class')).toBe(true);
    expect(shouldIgnoreProjectPath('frontend/dist/main.js')).toBe(true);
    expect(shouldIgnoreProjectPath('.git/config')).toBe(true);
    expect(shouldIgnoreProjectPath('logo.png')).toBe(true);
    expect(shouldIgnoreProjectPath('.env')).toBe(true);
    expect(shouldIgnoreProjectPath('src/Hello.java')).toBe(false);
    expect(shouldIgnoreProjectPath('pom.xml')).toBe(false);
  });

  it('reads a folder and skips ignored files', async () => {
    const files = [
      fileOf('demo/src/Hello.java', 'class Hello {}', 'demo/src/Hello.java'),
      fileOf('demo/node_modules/x.js', 'ignored', 'demo/node_modules/x.js'),
      fileOf('demo/pom.xml', '<project/>', 'demo/pom.xml'),
    ];
    const read = await readBrowserFiles(files);
    expect(read.label).toBe('demo');
    expect(read.files.map((item) => item.path)).toEqual(['demo/src/Hello.java', 'demo/pom.xml']);
    expect(read.skipped).toBe(1);
  });

  it('caps the number of files', async () => {
    const files = Array.from({ length: MAX_PROJECT_FILES + 3 }, (_, i) =>
      fileOf(`src/F${i}.java`, `class F${i} {}`, `src/F${i}.java`),
    );
    const read = await readBrowserFiles(files);
    expect(read.files).toHaveLength(MAX_PROJECT_FILES);
    expect(read.skipped).toBe(3);
  });

  it('maps imported files into editor files as project origin', () => {
    const files = toEditorFiles({
      id: 'p1',
      source: 'zip',
      label: 'demo',
      index: { tree: ['src/Hello.java'], languages: ['java'], keyFiles: [], fileCount: 1, skipped: 0 },
      files: [{ path: 'src/Hello.java', language: 'java', content: 'class Hello {}' }],
    });
    expect(files[0]).toMatchObject({ path: 'src/Hello.java', origin: 'project', tutorContent: 'class Hello {}' });
  });
});

function fileOf(name: string, content: string, relative: string): File {
  const file = new File([content], name.split('/').pop() || name, { type: 'text/plain' });
  Object.defineProperty(file, 'webkitRelativePath', { value: relative });
  return file;
}
