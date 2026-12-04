import JSZip from 'jszip';
import { buildLessonZip, lessonFileName, lessonOutline } from './lesson-export';

describe('lesson export', () => {
  it('builds a zip with a unicode PDF and code at relative paths', async () => {
    const blob = await buildLessonZip({
      title: 'درخت جستجوی دودویی',
      spoken: ['A BST keeps left < node < right.', 'جستجو با مقایسه کلید است → O(log n).'],
      board: [
        {
          mode: 'text',
          content: 'Lesson Outline 1. Architecture & Request Flow 2. Spring Boot Project Setup',
        },
        { mode: 'arrow', content: 'Spring Boot (port 8080) <---> Angular (port 4200)' },
      ],
      files: [
        {
          path: 'backend/src/main/java/com/example/demo/GreetingController.java',
          language: 'java',
          content: 'class GreetingController {}',
        },
        {
          path: 'frontend/src/app/greeting.service.ts',
          language: 'typescript',
          content: 'export class GreetingService {}',
        },
      ],
    });

    const zip = await JSZip.loadAsync(blob);
    expect(Object.keys(zip.files)).toEqual(
      expect.arrayContaining([
        'lesson.pdf',
        'backend/src/main/java/com/example/demo/GreetingController.java',
        'frontend/src/app/greeting.service.ts',
      ]),
    );
    expect(await zip.file('frontend/src/app/greeting.service.ts')?.async('string')).toContain(
      'GreetingService',
    );
    const pdf = await zip.file('lesson.pdf')?.async('uint8array');
    expect(pdf?.[0]).toBe(0x25);
    expect(String.fromCharCode(pdf![1], pdf![2], pdf![3])).toBe('PDF');
  });

  it('still zips a single-file lesson', async () => {
    const blob = await buildLessonZip({
      title: 'Two Sum',
      spoken: ['Use a hash map.'],
      board: [{ mode: 'text', content: 'One pass with a hash map' }],
      files: [{ path: 'main.py', language: 'python', content: 'def two_sum():\n    return []\n' }],
    });
    const zip = await JSZip.loadAsync(blob);
    expect(await zip.file('main.py')?.async('string')).toContain('two_sum');
    expect(zip.file('lesson.pdf')).toBeTruthy();
  });

  it('includes run output in the zip', async () => {
    const blob = await buildLessonZip({
      title: 'Two Sum',
      spoken: ['The run printed [0, 1].'],
      board: [],
      files: [{ path: 'examples/two_sum.py', language: 'python', content: 'print([0, 1])' }],
      runs: [
        {
          path: 'examples/two_sum.py',
          language: 'python',
          stdout: '[0, 1]',
          stderr: '',
          status: 'ok',
          figureCount: 0,
        },
      ],
    });
    const zip = await JSZip.loadAsync(blob);
    const log = await zip.file('output/run-1-two_sum.py.txt')?.async('string');
    expect(log).toContain('[0, 1]');
    expect(log).toContain('$ run examples/two_sum.py');
  });

  it('derives an outline and a safe download name', () => {
    expect(
      lessonOutline({
        title: 'X',
        spoken: [],
        board: [{ mode: 'text', content: 'Lesson Outline 1. Insert 2. Search' }],
        files: [],
      }),
    ).toEqual(expect.arrayContaining(['1. Insert', '2. Search']));
    expect(lessonFileName('Binary search tree in python')).toBe('binary-search-tree-in-python-lesson.zip');
  });
});
