import { isResizeObserverLoopError } from './resize-observer-error';
import { TutorErrorHandler } from './tutor-error-handler';

describe('ResizeObserver loop errors', () => {
  it('recognizes the Chrome and Firefox messages', () => {
    expect(isResizeObserverLoopError(new Error('ResizeObserver loop completed with undelivered notifications'))).toBe(
      true,
    );
    expect(isResizeObserverLoopError({ message: 'ResizeObserver loop limit exceeded' })).toBe(true);
    expect(isResizeObserverLoopError({ ngOriginalError: { message: 'ResizeObserver loop completed with undelivered notifications' } })).toBe(
      true,
    );
    expect(isResizeObserverLoopError(new Error('something else'))).toBe(false);
  });

  it('does not log the benign loop error', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const handler = new TutorErrorHandler();
    handler.handleError(new Error('ResizeObserver loop completed with undelivered notifications'));
    expect(error).not.toHaveBeenCalled();
    handler.handleError(new Error('boom'));
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
