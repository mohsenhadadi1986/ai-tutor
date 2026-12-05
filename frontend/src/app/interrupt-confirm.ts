/** Ask/Check/Your turn stop the current tutor turn. Confirm when a lesson is playing. */
export function confirmInterruptLesson(
  playing: boolean,
  waitingForUser: boolean,
  action: string,
): boolean {
  if (!playing || waitingForUser) {
    return true;
  }
  const confirmFn = globalThis.confirm;
  if (typeof confirmFn !== 'function') {
    return true;
  }
  return confirmFn(`${action} stops the tutor's current explanation. Continue?`);
}

export function interruptHint(action: string): string {
  return `${action} (interrupts the tutor)`;
}
