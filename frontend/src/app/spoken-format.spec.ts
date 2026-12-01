import { lessonTimeline, parseSpoken } from './spoken-format';

describe('parseSpoken', () => {
  it('keeps plain speech as a single text part', () => {
    expect(parseSpoken('Hello there')).toEqual([{ kind: 'text', text: 'Hello there' }]);
  });

  it('splits inline code from surrounding words', () => {
    expect(parseSpoken('Use `two_sum` here')).toEqual([
      { kind: 'text', text: 'Use ' },
      { kind: 'code', text: 'two_sum' },
      { kind: 'text', text: ' here' },
    ]);
  });

  it('extracts fenced code blocks', () => {
    const parts = parseSpoken('Look:\n```python\nprint(1)\n```\nDone');
    expect(parts).toEqual([
      { kind: 'text', text: 'Look:\n' },
      { kind: 'block', text: 'print(1)' },
      { kind: 'text', text: '\nDone' },
    ]);
  });
});

describe('lessonTimeline', () => {
  it('summarizes say, board, code, and questions', () => {
    expect(
      lessonTimeline([
        { type: 'say', text: 'Hello' },
        { type: 'board_write', content: 'two pointers' },
        { type: 'editor_type', file: 'main.py' },
        { type: 'ask_user', text: 'What is the invariant?' },
        { type: 'highlight', text: 'skip' },
      ]),
    ).toEqual(['Hello', 'Board: two pointers', 'Code: main.py', 'Question: What is the invariant?']);
  });
});
