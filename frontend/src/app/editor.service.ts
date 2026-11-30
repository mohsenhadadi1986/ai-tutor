import { Injectable, signal } from '@angular/core';
import type * as Monaco from 'monaco-editor';

@Injectable({ providedIn: 'root' })
export class EditorService {
  readonly text = signal('');
  readonly highlightedLines = signal<number[]>([]);
  readonly file = signal('');

  private monaco: typeof Monaco | null = null;
  private editor: Monaco.editor.IStandaloneCodeEditor | null = null;
  private decorations: Monaco.editor.IEditorDecorationsCollection | null = null;
  private language = 'plaintext';
  private typingToken = 0;

  async attach(element: HTMLElement): Promise<void> {
    if (this.editor) {
      return;
    }
    const { loadMonaco } = await import('./monaco-loader');
    const monaco = await loadMonaco();
    this.monaco = monaco;
    this.editor = monaco.editor.create(element, {
      value: this.text(),
      language: this.language,
      theme: 'vs-dark',
      readOnly: true,
      domReadOnly: true,
      minimap: { enabled: false },
      fontSize: 15,
      scrollBeyondLastLine: false,
      automaticLayout: true,
      padding: { top: 12 },
    });
    this.highlight(this.highlightedLines());
  }

  setFile(file?: string): void {
    this.file.set(file?.trim() ?? '');
  }

  setLanguage(language: string): void {
    this.language = language || 'plaintext';
    const model = this.editor?.getModel();
    if (model && this.monaco) {
      this.monaco.editor.setModelLanguage(model, this.language);
    }
  }

  async type(code: string, durationMs: number): Promise<void> {
    const token = ++this.typingToken;
    this.highlight([]);
    if (code.length === 0) {
      this.apply('');
      return;
    }
    const perChar = Math.max(16, durationMs / code.length);
    for (let i = 1; i <= code.length; i++) {
      if (token !== this.typingToken) {
        return;
      }
      this.apply(code.slice(0, i));
      if (i < code.length) {
        await wait(perChar);
      }
    }
  }

  stop(): void {
    this.typingToken++;
  }

  highlight(lines: number[]): void {
    this.highlightedLines.set(lines);
    const editor = this.editor;
    const monaco = this.monaco;
    if (!editor || !monaco) {
      return;
    }
    this.decorations?.clear();
    this.decorations = editor.createDecorationsCollection(
      lines.map((line) => ({
        range: new monaco.Range(line, 1, line, 1),
        options: { isWholeLine: true, className: 'tutor-line-highlight' },
      })),
    );
  }

  private apply(value: string): void {
    this.text.set(value);
    const model = this.editor?.getModel();
    if (!model || model.getValue() === value) {
      return;
    }
    model.setValue(value);
    const end = model.getFullModelRange().getEndPosition();
    this.editor?.setPosition(end);
    this.editor?.revealPosition(end);
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
