import { Injectable, signal } from '@angular/core';
import type { Terminal } from '@xterm/xterm';
import type { FitAddon } from '@xterm/addon-fit';

@Injectable({ providedIn: 'root' })
export class TerminalService {
  readonly text = signal('');
  readonly attached = signal(false);

  private term: Terminal | null = null;
  private fit: FitAddon | null = null;
  private resize: (() => void) | null = null;

  async attach(host: HTMLElement): Promise<void> {
    if (this.term) {
      return;
    }
    try {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
      ]);
      const term = new Terminal({
        convertEol: true,
        disableStdin: true,
        cursorBlink: false,
        fontSize: 13,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        theme: {
          background: '#121821',
          foreground: '#d7e0ea',
          cursor: '#121821',
          black: '#121821',
          red: '#f0b4b4',
          green: '#b7e0c2',
          yellow: '#f5c16c',
          blue: '#9ec3f0',
          magenta: '#d2b4f0',
          cyan: '#9fd8e8',
        },
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(host);
      fit.fit();
      const current = this.text();
      if (current) {
        term.write(current.replace(/\n/g, '\r\n'));
      }
      const onResize = () => fit.fit();
      window.addEventListener('resize', onResize);
      this.resize = () => {
        window.removeEventListener('resize', onResize);
      };
      this.term = term;
      this.fit = fit;
      this.attached.set(true);
    } catch {
      this.attached.set(false);
    }
  }

  write(chunk: string): void {
    if (!chunk) {
      return;
    }
    this.text.update((text) => text + chunk);
    this.term?.write(chunk.replace(/\n/g, '\r\n'));
  }

  writeln(line = ''): void {
    this.write(line + '\n');
  }

  writeStderr(chunk: string): void {
    if (!chunk) {
      return;
    }
    this.write('\x1b[31m' + chunk + '\x1b[0m');
  }

  clear(): void {
    this.text.set('');
    this.term?.clear();
    this.fit?.fit();
  }
}
