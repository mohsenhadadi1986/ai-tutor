import { Inject, Injectable, InjectionToken, Optional, signal } from '@angular/core';

export interface SpeechRecognizer {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onspeechstart: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

export interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

export type SpeechRecognizerFactory = () => SpeechRecognizer | null;

export const SPEECH_RECOGNIZER = new InjectionToken<SpeechRecognizerFactory>('SPEECH_RECOGNIZER', {
  providedIn: 'root',
  factory: () => createBrowserSpeechRecognizer,
});

export function createBrowserSpeechRecognizer(): SpeechRecognizer | null {
  const w = globalThis as unknown as {
    SpeechRecognition?: new () => SpeechRecognizer;
    webkitSpeechRecognition?: new () => SpeechRecognizer;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class SpeechService {
  readonly supported: boolean;
  readonly listening = signal(false);
  readonly transcript = signal('');

  private readonly factory: SpeechRecognizerFactory;
  private rec: SpeechRecognizer | null = null;
  private pending: {
    resolve: (text: string) => void;
    reject: (error: Error) => void;
    onSpeechStart?: () => void;
  } | null = null;

  constructor(@Optional() @Inject(SPEECH_RECOGNIZER) factory?: SpeechRecognizerFactory) {
    this.factory = factory ?? createBrowserSpeechRecognizer;
    this.supported = this.factory() !== null;
  }

  listen(onSpeechStart?: () => void): Promise<string> {
    this.abort();
    const rec = this.factory();
    if (!rec) {
      return Promise.reject(new Error('Speech recognition is not available.'));
    }
    rec.lang = 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    this.rec = rec;
    this.transcript.set('');
    this.listening.set(true);
    return new Promise<string>((resolve, reject) => {
      this.pending = { resolve, reject, onSpeechStart };
      rec.onspeechstart = () => this.pending?.onSpeechStart?.();
      rec.onresult = (event) => this.handleResult(event);
      rec.onerror = (event) => {
        if (event.error === 'aborted' || event.error === 'no-speech') {
          this.fail(new Error(event.error));
          return;
        }
        this.fail(new Error(event.error || 'speech-error'));
      };
      rec.onend = () => {
        if (this.pending) {
          this.fail(new Error('no-speech'));
        }
      };
      try {
        rec.start();
      } catch (error) {
        this.fail(error instanceof Error ? error : new Error('speech-start'));
      }
    });
  }

  stop(): void {
    const text = this.transcript().trim();
    if (text) {
      this.succeed(text);
      return;
    }
    this.abort();
  }

  abort(): void {
    const rec = this.rec;
    this.fail(new Error('aborted'));
    try {
      rec?.abort();
    } catch {
      // already stopped
    }
    this.rec = null;
  }

  private handleResult(event: SpeechResultEvent): void {
    let finalText = '';
    let interim = '';
    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i];
      const piece = result[0]?.transcript ?? '';
      if (result.isFinal) {
        finalText += piece;
      } else {
        interim += piece;
      }
    }
    const text = (finalText || interim).trim();
    this.transcript.set(text);
    if (finalText.trim()) {
      this.succeed(finalText.trim());
    }
  }

  private succeed(text: string): void {
    const pending = this.pending;
    this.pending = null;
    this.listening.set(false);
    try {
      this.rec?.stop();
    } catch {
      // ignore
    }
    this.rec = null;
    pending?.resolve(text);
  }

  private fail(error: Error): void {
    const pending = this.pending;
    this.pending = null;
    this.listening.set(false);
    this.rec = null;
    pending?.reject(error);
  }
}
