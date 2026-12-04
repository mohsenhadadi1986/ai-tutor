import { elapsedLabel, progressFromServer, progressLabel, progressPercent } from './lesson-progress';

describe('lesson progress', () => {
  it('maps backend stages to labels and percents', () => {
    expect(progressLabel('planning')).toBe('Planning...');
    expect(progressLabel('writing_board')).toBe('Writing board...');
    expect(progressLabel('writing_code')).toBe('Writing code...');
    expect(progressLabel('checking')).toBe('Checking...');
    expect(progressPercent('writing_board')).toBe(40);
    expect(progressFromServer({ stage: 'writing_code' })).toEqual({
      stage: 'writing_code',
      message: 'Writing code...',
      percent: 70,
    });
  });

  it('shows elapsed seconds', () => {
    expect(elapsedLabel(1_000, 4_200)).toBe('3s');
  });
});
