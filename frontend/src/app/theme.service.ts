import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'ai-tutor.theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  readonly preference = signal<ThemePreference>('system');
  private readonly systemDark = signal(false);
  readonly resolved = computed<ResolvedTheme>(() => {
    const preference = this.preference();
    if (preference === 'light' || preference === 'dark') {
      return preference;
    }
    return this.systemDark() ? 'dark' : 'light';
  });

  constructor() {
    this.systemDark.set(this.media()?.matches ?? false);
    this.preference.set(readStored(this.storage()));
    this.apply();
    this.media()?.addEventListener('change', () => {
      this.systemDark.set(this.media()?.matches ?? false);
      if (this.preference() === 'system') {
        this.apply();
      }
    });
  }

  setPreference(value: ThemePreference): void {
    this.preference.set(value);
    this.storage()?.setItem(THEME_STORAGE_KEY, value);
    this.apply();
  }

  apply(): void {
    this.doc.documentElement.setAttribute('data-theme', this.resolved());
    this.doc.defaultView?.dispatchEvent?.(new Event('ai-tutor-theme'));
  }

  private media(): MediaQueryList | null {
    return this.doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
  }

  private storage(): Storage | null {
    try {
      return this.doc.defaultView?.localStorage ?? null;
    } catch {
      return null;
    }
  }
}

function readStored(storage: Storage | null): ThemePreference {
  const value = storage?.getItem(THEME_STORAGE_KEY);
  if (value === 'light' || value === 'dark' || value === 'system') {
    return value;
  }
  return 'system';
}
