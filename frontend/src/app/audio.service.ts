import { Injectable, signal } from '@angular/core';

export interface SpeechHandle {
  estimatedDurationMs: number;
  started: Promise<void>;
  finished: Promise<void>;
}

/** About 14 characters per second, with a short floor so a brief line still has time. */
export function estimateSpeechDurationMs(text: string): number {
  const characters = text.trim().length;
  return Math.max(800, Math.round((characters / 14) * 1000));
}

@Injectable({ providedIn: 'root' })
export class AudioService {
  readonly speaking = signal(false);
  private release: (() => void) | null = null;

  speak(text: string): SpeechHandle {
    this.stop();
    this.speaking.set(true);
    const estimatedDurationMs = estimateSpeechDurationMs(text);
    const Utterance = globalThis.SpeechSynthesisUtterance;
    const synth = globalThis.speechSynthesis;
    if (!Utterance || !synth) {
      return {
        estimatedDurationMs,
        started: Promise.resolve(),
        finished: Promise.resolve(),
      };
    }

    let markStarted!: () => void;
    let markFinished!: () => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const finished = new Promise<void>((resolve) => {
      markFinished = resolve;
    });
    let settled = false;
    let watchdog = 0;
    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      globalThis.clearTimeout(watchdog);
      this.speaking.set(false);
      markStarted();
      markFinished();
      if (this.release === finish) {
        this.release = null;
      }
    };
    this.release = finish;
    watchdog = globalThis.setTimeout(finish, estimatedDurationMs + 1500);

    const utterance = new Utterance(text);
    utterance.onstart = () => markStarted();
    utterance.onend = () => finish();
    utterance.onerror = () => finish();
    synth.speak(utterance);
    return { estimatedDurationMs, started, finished };
  }

  stop(): void {
    globalThis.speechSynthesis?.cancel();
    this.speaking.set(false);
    this.release?.();
  }
}
