import { lessonErrorMessage } from './lesson-errors';

describe('lesson errors', () => {
  it('prefers the typed backend message', () => {
    expect(lessonErrorMessage('insufficient_credit', 'Insufficient API credit')).toBe(
      'Insufficient API credit',
    );
    expect(lessonErrorMessage('invalid_key', '')).toBe('Invalid API key');
    expect(lessonErrorMessage('model_unavailable', null)).toBe('Model unavailable / not found');
    expect(lessonErrorMessage('rate_limit', undefined)).toBe(
      'Rate limit or daily free quota reached, try later',
    );
    expect(lessonErrorMessage('invalid_format', '')).toBe('Model returned invalid lesson format');
    expect(lessonErrorMessage('timeout', '')).toBe('Timeout');
  });

  it('replaces the generic lesson failure when a code is present', () => {
    expect(lessonErrorMessage('timeout', 'The tutor could not finish this lesson. Try again.')).toBe(
      'Timeout',
    );
  });
});
