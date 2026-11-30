export interface LessonSocket {
  send(data: string): void;
  close(): void;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent<string>) => void) | null;
  onerror: ((event: Event) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
}

export function lessonSocketUrl(): string {
  const protocol = globalThis.location?.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = globalThis.location?.host ?? 'localhost:4200';
  return `${protocol}//${host}/ws/lesson`;
}

export function openLessonSocket(url: string = lessonSocketUrl()): LessonSocket {
  return new WebSocket(url);
}
