import { Injectable, signal } from '@angular/core';
import type * as Monaco from 'monaco-editor';
import { LessonFile, lessonFilePath, upsertFile } from './lesson-files';

@Injectable({ providedIn: 'root' })
export class EditorService {
  readonly text = signal('');
  readonly highlightedLines = signal<number[]>([]);
  readonly file = signal('');
  readonly files = signal<LessonFile[]>([]);
  readonly activePath = signal('');

  private monaco: typeof Monaco | null = null;
  private editor: Monaco.editor.IStandaloneCodeEditor | null = null;
  private decorations: Monaco.editor.IEditorDecorationsCollection | null = null;
  private models = new Map<string, Monaco.editor.ITextModel>();
  private language = 'plaintext';
  private typingToken = 0;
  private typingPath = '';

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
    const active = this.activePath();
    if (active) {
      this.showPath(active);
    } else {
      this.highlight(this.highlightedLines());
    }
  }

  setFile(file?: string): void {
    const path = lessonFilePath(file, this.language);
    this.file.set(path);
  }

  setLanguage(language: string): void {
    this.language = language || 'plaintext';
    const model = this.editor?.getModel();
    if (model && this.monaco) {
      this.monaco.editor.setModelLanguage(model, this.language);
    }
  }

  select(path: string): void {
    const file = this.files().find((item) => item.path === path);
    if (!file) {
      return;
    }
    this.activePath.set(path);
    this.file.set(path);
    this.language = file.language;
    this.text.set(file.content);
    this.showPath(path);
  }

  async type(code: string, durationMs: number): Promise<void> {
    const path = lessonFilePath(this.file() || undefined, this.language);
    const language = this.language;
    this.ensureFile(path, language);
    this.activePath.set(path);
    this.file.set(path);
    this.typingPath = path;
    const token = ++this.typingToken;
    this.highlight([]);
    if (code.length === 0) {
      this.writeFile(path, language, '');
      return;
    }
    const perChar = Math.max(16, durationMs / code.length);
    for (let i = 1; i <= code.length; i++) {
      if (token !== this.typingToken) {
        return;
      }
      this.writeFile(path, language, code.slice(0, i));
      if (i < code.length) {
        await wait(perChar);
      }
    }
  }

  stop(): void {
    this.typingToken++;
  }

  reset(): void {
    this.typingToken++;
    this.typingPath = '';
    this.files.set([]);
    this.activePath.set('');
    this.file.set('');
    this.text.set('');
    this.highlightedLines.set([]);
    this.language = 'plaintext';
    this.decorations?.clear();
    this.decorations = null;
    for (const model of this.models.values()) {
      model.dispose();
    }
    this.models.clear();
    this.editor?.setValue('');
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

  private ensureFile(path: string, language: string): void {
    if (this.files().some((file) => file.path === path)) {
      return;
    }
    this.files.update((files) => upsertFile(files, { path, language, content: '' }));
  }

  private writeFile(path: string, language: string, content: string): void {
    this.files.update((files) => upsertFile(files, { path, language, content }));
    if (this.activePath() === path) {
      this.text.set(content);
      this.applyVisible(path, language, content);
    }
  }

  private showPath(path: string): void {
    const file = this.files().find((item) => item.path === path);
    if (!file) {
      return;
    }
    this.applyVisible(file.path, file.language, file.content);
    this.highlight(this.highlightedLines());
  }

  private applyVisible(path: string, language: string, content: string): void {
    const monaco = this.monaco;
    const editor = this.editor;
    if (!monaco || !editor) {
      return;
    }
    let model = this.models.get(path);
    if (!model) {
      model = monaco.editor.createModel(content, language, monaco.Uri.parse(`inmemory://lesson/${path}`));
      this.models.set(path, model);
    } else {
      monaco.editor.setModelLanguage(model, language);
      if (model.getValue() !== content) {
        model.setValue(content);
      }
    }
    if (editor.getModel() !== model) {
      editor.setModel(model);
    }
    const end = model.getFullModelRange().getEndPosition();
    editor.setPosition(end);
    editor.revealPosition(end);
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
