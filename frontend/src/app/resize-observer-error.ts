const LOOP = /ResizeObserver loop (limit exceeded|completed with undelivered notifications)/i;

export function isResizeObserverLoopError(error: unknown): boolean {
  const seen = new Set<unknown>();
  const walk = (value: unknown): boolean => {
    if (value == null || seen.has(value)) {
      return false;
    }
    if (typeof value === 'string') {
      return LOOP.test(value);
    }
    if (typeof value !== 'object') {
      return false;
    }
    seen.add(value);
    const record = value as { message?: unknown; error?: unknown; ngOriginalError?: unknown; rejection?: unknown };
    if (typeof record.message === 'string' && LOOP.test(record.message)) {
      return true;
    }
    return walk(record.error) || walk(record.ngOriginalError) || walk(record.rejection);
  };
  return walk(error);
}
