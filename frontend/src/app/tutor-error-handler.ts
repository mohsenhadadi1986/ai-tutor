import { ErrorHandler, Injectable } from '@angular/core';
import { isResizeObserverLoopError } from './resize-observer-error';

@Injectable()
export class TutorErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    if (isResizeObserverLoopError(error)) {
      return;
    }
    console.error(error);
  }
}
