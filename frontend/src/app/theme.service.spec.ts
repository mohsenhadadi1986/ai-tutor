import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { THEME_STORAGE_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  let stored: Record<string, string>;
  let prefersDark: boolean;
  let listeners: Array<() => void>;

  beforeEach(() => {
    stored = {};
    prefersDark = true;
    listeners = [];
    const storage = {
      getItem: (key: string) => stored[key] ?? null,
      setItem: (key: string, value: string) => {
        stored[key] = value;
      },
      removeItem: (key: string) => {
        delete stored[key];
      },
    };
    const media = {
      get matches() {
        return prefersDark;
      },
      addEventListener: (_name: string, fn: () => void) => listeners.push(fn),
      removeEventListener: () => undefined,
    };
    TestBed.configureTestingModule({
      providers: [
        ThemeService,
        {
          provide: DOCUMENT,
          useValue: {
            documentElement: document.documentElement,
            defaultView: {
              localStorage: storage,
              matchMedia: () => media,
            },
          },
        },
      ],
    });
  });

  it('defaults to system and follows prefers-color-scheme', () => {
    const theme = TestBed.inject(ThemeService);
    expect(theme.preference()).toBe('system');
    expect(theme.resolved()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    prefersDark = false;
    listeners.forEach((fn) => fn());
    expect(theme.resolved()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('persists an explicit light or dark choice in localStorage', () => {
    const theme = TestBed.inject(ThemeService);
    theme.setPreference('light');
    expect(stored[THEME_STORAGE_KEY]).toBe('light');
    expect(theme.resolved()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    theme.setPreference('dark');
    expect(stored[THEME_STORAGE_KEY]).toBe('dark');
    expect(theme.resolved()).toBe('dark');
  });

  it('restores a stored preference on construct', () => {
    stored[THEME_STORAGE_KEY] = 'light';
    prefersDark = true;
    const theme = TestBed.inject(ThemeService);
    expect(theme.preference()).toBe('light');
    expect(theme.resolved()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});
