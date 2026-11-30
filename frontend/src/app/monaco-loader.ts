import type * as Monaco from 'monaco-editor';

interface MonacoRequire {
  config(options: { paths: { vs: string } }): void;
  (modules: string[], onReady: () => void): void;
}

interface MonacoWindow extends Window {
  monaco?: typeof Monaco;
  require?: MonacoRequire;
}

let loading: Promise<typeof Monaco> | null = null;

/** Loads the packaged Monaco build from /vs so fonts and workers stay static files. */
export function loadMonaco(): Promise<typeof Monaco> {
  loading ??= new Promise((resolve, reject) => {
    const win = window as MonacoWindow;
    const boot = () => {
      const req = win.require;
      if (!req) {
        reject(new Error('Monaco loader did not start'));
        return;
      }
      req.config({ paths: { vs: 'vs' } });
      req(['vs/editor/editor.main'], () => {
        if (!win.monaco) {
          reject(new Error('Monaco did not register'));
          return;
        }
        resolve(win.monaco);
      });
    };
    if (win.require) {
      boot();
      return;
    }
    const script = document.createElement('script');
    script.src = 'vs/loader.js';
    script.async = true;
    script.onload = () => boot();
    script.onerror = () => reject(new Error('Failed to load Monaco'));
    document.head.appendChild(script);
  });
  return loading;
}
