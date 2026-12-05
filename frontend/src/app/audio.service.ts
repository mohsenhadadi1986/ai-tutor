import { Injectable, signal } from '@angular/core';
import {
  estimateWordTimings,
  SpokenWord,
  wordIndexAtChar,
  wordIndexAtTime,
} from './word-sync';

export interface SpeechHandle {
  estimatedDurationMs: number;
  /** Best-known duration; updated when server audio metadata arrives. */
  durationMs: number;
  started: Promise<void>;
  finished: Promise<void>;
}

export type TtsProviderKind = 'browser' | 'server';

/** About 14 characters per second, with a short floor so a brief line still has time. */
export function estimateSpeechDurationMs(text: string): number {
  const characters = text.trim().length;
  return Math.max(800, Math.round((characters / 14) * 1000));
}

@Injectable({ providedIn: 'root' })
export class AudioService {
  readonly speaking = signal(false);
  readonly muted = signal(false);
  readonly rate = signal(1);
  readonly words = signal<SpokenWord[]>([]);
  readonly currentWord = signal(-1);
  readonly provider = signal<TtsProviderKind>('browser');
  readonly ready: Promise<void>;

  private serverAvailable = false;
  private abort: AbortController | null = null;
  private player: HTMLAudioElement | null = null;
  private objectUrl = '';
  private release: (() => void) | null = null;
  private tick = 0;
  private utterance: SpeechSynthesisUtterance | null = null;
  private lineDeadline = 0;
  private finishTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.ready = this.refreshProvider();
  }

  setMuted(value: boolean): void {
    this.muted.set(value);
    if (value) {
      if (this.player) {
        this.player.muted = true;
      }
      this.hushBrowserSpeech();
      return;
    }
    // Unmute applies from the next speak(); keep the current server line silent.
  }

  setRate(value: number): void {
    const rate = clampRate(value);
    this.rate.set(rate);
    if (this.player) {
      this.player.playbackRate = rate;
    }
  }

  speak(text: string): SpeechHandle {
    this.stop();
    const estimatedDurationMs = Math.max(400, estimateSpeechDurationMs(text) / this.rate());
    const words = estimateWordTimings(text, estimatedDurationMs);
    this.words.set(words);
    this.currentWord.set(words.length ? 0 : -1);
    this.speaking.set(true);
    this.lineDeadline = performance.now() + estimatedDurationMs;

    let markStarted!: () => void;
    let markFinished!: () => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const finished = new Promise<void>((resolve) => {
      markFinished = resolve;
    });
    const handle: SpeechHandle = {
      estimatedDurationMs,
      durationMs: estimatedDurationMs,
      started,
      finished,
    };
    let settled = false;
    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      this.clearFinishTimer();
      this.clearTick();
      this.speaking.set(false);
      this.currentWord.set(-1);
      this.utterance = null;
      markStarted();
      markFinished();
      if (this.release === finish) {
        this.release = null;
      }
    };
    this.release = finish;

    if (this.muted()) {
      this.speaking.set(false);
      this.currentWord.set(-1);
      markStarted();
      this.armFinishTimer(estimatedDurationMs, finish);
      return handle;
    }

    if (this.serverAvailable) {
      this.armFinishTimer(estimatedDurationMs + 2500, finish);
      void this.playServer(text, words, markStarted, finish, handle);
    } else {
      this.playBrowser(text, words, markStarted, finish, estimatedDurationMs);
    }
    return handle;
  }

  stop(): void {
    this.abort?.abort();
    this.abort = null;
    this.detachUtterance();
    this.tearDownPlayer();
    globalThis.speechSynthesis?.cancel();
    this.clearFinishTimer();
    this.clearTick();
    this.speaking.set(false);
    this.currentWord.set(-1);
    this.release?.();
  }

  private async refreshProvider(): Promise<void> {
    try {
      const response = await fetch('/api/tts');
      if (!response.ok) {
        return;
      }
      const status = (await response.json()) as { available?: boolean; provider?: string };
      this.serverAvailable = !!status.available;
      this.provider.set(this.serverAvailable ? 'server' : 'browser');
    } catch {
      this.serverAvailable = false;
      this.provider.set('browser');
    }
  }

  private hushBrowserSpeech(): void {
    if (this.player) {
      return;
    }
    if (!this.release) {
      return;
    }
    this.detachUtterance();
    globalThis.speechSynthesis?.cancel();
    this.speaking.set(false);
    this.clearTick();
    const remaining = Math.max(0, this.lineDeadline - performance.now());
    this.armFinishTimer(remaining, this.release);
  }

  private playBrowser(
    text: string,
    words: SpokenWord[],
    markStarted: () => void,
    finish: () => void,
    estimatedDurationMs: number,
  ): void {
    const Utterance = globalThis.SpeechSynthesisUtterance;
    const synth = globalThis.speechSynthesis;
    if (!Utterance || !synth) {
      this.trackEstimate(words, this.rate());
      markStarted();
      this.armFinishTimer(estimatedDurationMs, finish);
      return;
    }
    this.armFinishTimer(estimatedDurationMs + 2500, finish);
    const utterance = new Utterance(text);
    this.utterance = utterance;
    utterance.rate = this.rate();
    utterance.volume = this.muted() ? 0 : 1;
    utterance.onstart = () => {
      markStarted();
      this.trackEstimate(words, this.rate());
    };
    utterance.onboundary = (event: SpeechSynthesisEvent) => {
      if (event.name && event.name !== 'word') {
        return;
      }
      this.currentWord.set(wordIndexAtChar(words, event.charIndex));
    };
    utterance.onend = () => finish();
    utterance.onerror = () => finish();
    synth.speak(utterance);
  }

  private async playServer(
    text: string,
    words: SpokenWord[],
    markStarted: () => void,
    finish: () => void,
    handle: SpeechHandle,
  ): Promise<void> {
    const abort = new AbortController();
    this.abort = abort;
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: abort.signal,
      });
      if (abort.signal.aborted) {
        return;
      }
      if (!response.ok) {
        this.playBrowser(text, words, markStarted, finish, handle.estimatedDurationMs);
        return;
      }
      const buffer = await response.arrayBuffer();
      if (abort.signal.aborted) {
        return;
      }
      const type = response.headers.get('Content-Type') || 'audio/mpeg';
      const blob = new Blob([buffer], { type });
      const url = URL.createObjectURL(blob);
      this.objectUrl = url;
      const player = new Audio(url);
      this.player = player;
      player.playbackRate = this.rate();
      player.muted = this.muted();
      player.onloadedmetadata = () => {
        const durationMs = Number.isFinite(player.duration) ? player.duration * 1000 : 0;
        const wallMs = durationMs > 0 ? durationMs / Math.max(0.75, player.playbackRate || 1) : 0;
        if (wallMs > 0) {
          handle.durationMs = wallMs;
          this.lineDeadline = performance.now() + wallMs;
          const timed = estimateWordTimings(text, wallMs);
          this.words.set(timed);
          this.followPlayer(player, timed);
        } else {
          this.followPlayer(player, words);
        }
        markStarted();
      };
      player.ontimeupdate = () => {
        const timed = this.words();
        this.currentWord.set(wordIndexAtTime(timed, player.currentTime * 1000));
      };
      player.onended = () => finish();
      player.onerror = () => finish();
      await player.play();
    } catch {
      if (abort.signal.aborted) {
        return;
      }
      this.playBrowser(text, words, markStarted, finish, handle.estimatedDurationMs);
    }
  }

  private followPlayer(player: HTMLAudioElement, words: SpokenWord[]): void {
    this.clearTick();
    const step = () => {
      if (this.player !== player) {
        return;
      }
      this.currentWord.set(wordIndexAtTime(words, player.currentTime * 1000));
      this.tick = globalThis.requestAnimationFrame(step);
    };
    this.tick = globalThis.requestAnimationFrame(step);
  }

  private trackEstimate(words: SpokenWord[], rate: number): void {
    this.clearTick();
    const startedAt = performance.now();
    const step = () => {
      const elapsed = (performance.now() - startedAt) * rate;
      this.currentWord.set(wordIndexAtTime(words, elapsed));
      this.tick = globalThis.requestAnimationFrame(step);
    };
    this.tick = globalThis.requestAnimationFrame(step);
  }

  private detachUtterance(): void {
    if (!this.utterance) {
      return;
    }
    this.utterance.onend = null;
    this.utterance.onerror = null;
    this.utterance.onboundary = null;
    this.utterance.onstart = null;
    this.utterance = null;
  }

  private armFinishTimer(ms: number, finish: () => void): void {
    this.clearFinishTimer();
    this.finishTimer = globalThis.setTimeout(finish, Math.max(0, ms));
    const previous = this.release;
    this.release = () => {
      this.clearFinishTimer();
      previous?.();
    };
  }

  private clearFinishTimer(): void {
    if (this.finishTimer != null) {
      globalThis.clearTimeout(this.finishTimer);
      this.finishTimer = null;
    }
  }

  private tearDownPlayer(): void {
    if (this.player) {
      this.player.onended = null;
      this.player.onerror = null;
      this.player.ontimeupdate = null;
      this.player.onloadedmetadata = null;
      this.player.pause();
      this.player.src = '';
      this.player = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = '';
    }
  }

  private clearTick(): void {
    if (this.tick) {
      globalThis.cancelAnimationFrame(this.tick);
      this.tick = 0;
    }
  }
}

function clampRate(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.min(1.5, Math.max(0.75, value));
}
