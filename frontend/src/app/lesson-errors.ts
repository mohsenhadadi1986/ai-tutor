const MESSAGES: Record<string, string> = {
  invalid_key: 'Invalid API key',
  insufficient_credit: 'Insufficient API credit',
  model_unavailable: 'Model unavailable / not found',
  rate_limit: 'Rate limit or daily free quota reached, try later',
  invalid_format: 'Model returned invalid lesson format',
  timeout: 'Timeout',
  moderation: "This topic was blocked by the model's safety filter.",
  provider_error: 'The model provider had an error. Try again.',
};

export function lessonErrorMessage(code?: string | null, message?: string | null): string {
  const text = message?.trim() ?? '';
  if (text && !isGenericLessonFailure(text)) {
    return text;
  }
  const mapped = code ? MESSAGES[code] : undefined;
  if (mapped) {
    return mapped;
  }
  return text || 'The tutor could not finish this lesson. Try again.';
}

export function isGenericLessonFailure(message: string): boolean {
  return /could not finish this lesson/i.test(message);
}
