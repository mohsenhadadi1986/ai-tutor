import { Injectable, NgZone, Optional, signal } from '@angular/core';
import type * as Monaco from 'monaco-editor';
import {
  LessonFile,
  hasUserEdits,
  isUserFile,
  languageFromPath,
  lessonFilePath,
  originOf,
  uniqueLessonPath,
  upsertFile,
} from './lesson-files';

@Injectable({ providedIn: 'root' })
export class EditorService {
  readonly text = signal('');
  readonly highlightedLines = signal<number[]>([]);
  readonly file = signal('');
  readonly files = signal<LessonFile[]>([]);
  readonly activePath = signal('');
  readonly editable = signal(false);
  readonly typing = signal(false);

  private monaco: typeof Monaco | null = null;
  private editor: Monaco.editor.IStandaloneCodeEditor | null = null;
  private decorations: Monaco.editor.IEditorDecorationsCollection | null = null;
  private models = new Map<string, Monaco.editor.ITextModel>();
  private language = 'plaintext';
  private typingToken = 0;
  private typingPath = '';
  private applying = false;
  private userEditHandler: (() => void) | null = null;
  private persistHandler: (() => void) | null = null;
  private host: HTMLElement | null = null;
  private observer: ResizeObserver | null = null;
  private layoutFrame: number | null = null;
  private lastWidth = 0;
  private lastHeight = 0;

  constructor(@Optional() private readonly zone: NgZone | null = null) {}

  async attach(element: HTMLElement): Promise<void> {
    if (this.editor) {
      this.host = element;
      this.observeHost(element);
      this.layout();
      return;
    }
    const { loadMonaco } = await import('./monaco-loader');
    const monaco = await loadMonaco();
    this.monaco = monaco;
    this.host = element;
    this.editor = monaco.editor.create(element, {
      value: this.text(),
      language: this.language,
      theme: document.documentElement.getAttribute('data-theme') === 'light' ? 'vs' : 'vs-dark',
      readOnly: !this.editable(),
      domReadOnly: !this.editable(),
      minimap: { enabled: false },
      fontSize: 15,
      scrollBeyondLastLine: false,
      automaticLayout: false,
      padding: { top: 12 },
    });
    this.editor.onDidChangeModelContent(() => this.captureUserEdit());
    const applyTheme = () => {
      const light = document.documentElement.getAttribute('data-theme') === 'light';
      monaco.editor.setTheme(light ? 'vs' : 'vs-dark');
    };
    applyTheme();
    window.addEventListener('ai-tutor-theme', applyTheme);
    this.observeHost(element);
    this.layout();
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

  createFile(rawName: string): LessonFile | null {
    const wanted = lessonFilePath(rawName);
    if (!wanted) {
      return null;
    }
    const path = uniqueLessonPath(this.files(), wanted);
    const language = languageFromPath(path);
    const file: LessonFile = { path, language, content: '', tutorContent: '', origin: 'user' };
    this.files.update((files) => upsertFile(files, file));
    this.setEditable(true);
    this.select(path);
    this.persistHandler?.();
    return file;
  }

  renameFile(path: string, rawName: string): LessonFile | null {
    const current = this.files().find((item) => item.path === path);
    if (!current || !isUserFile(current)) {
      return null;
    }
    const nextPath = uniqueLessonPath(
      this.files().filter((item) => item.path !== path),
      lessonFilePath(rawName, current.language),
      current.language,
    );
    if (!nextPath || nextPath === path) {
      return current;
    }
    const language = languageFromPath(nextPath);
    const renamed: LessonFile = { ...current, path: nextPath, language };
    this.files.update((files) => files.map((item) => (item.path === path ? renamed : item)));
    const model = this.models.get(path);
    if (model) {
      this.models.delete(path);
      this.models.set(nextPath, model);
      if (this.monaco) {
        this.monaco.editor.setModelLanguage(model, language);
      }
    }
    if (this.activePath() === path) {
      this.select(nextPath);
    }
    this.persistHandler?.();
    return renamed;
  }

  removeFile(path: string): boolean {
    const current = this.files().find((item) => item.path === path);
    if (!current || !isUserFile(current)) {
      return false;
    }
    this.files.update((files) => files.filter((item) => item.path !== path));
    const model = this.models.get(path);
    model?.dispose();
    this.models.delete(path);
    if (this.activePath() === path) {
      const next = this.files()[0];
      if (next) {
        this.select(next.path);
      } else {
        this.activePath.set('');
        this.file.set('');
        this.text.set('');
        this.applying = true;
        this.editor?.setValue('');
        this.applying = false;
      }
    }
    this.persistHandler?.();
    return true;
  }

  async type(code: string, durationMs: number): Promise<void> {
    const path = lessonFilePath(this.file() || undefined, this.language);
    const language = this.language;
    this.ensureFile(path, language);
    this.activePath.set(path);
    this.file.set(path);
    this.typingPath = path;
    const token = ++this.typingToken;
    this.typing.set(true);
    this.setEditable(false);
    this.highlight([]);
    if (code.length === 0) {
      this.writeFile(path, language, '', true);
      if (token === this.typingToken) {
        this.typing.set(false);
      }
      return;
    }
    const perChar = Math.max(16, durationMs / code.length);
    for (let i = 1; i <= code.length; i++) {
      if (token !== this.typingToken) {
        return;
      }
      this.writeFile(path, language, code.slice(0, i), true);
      if (i < code.length) {
        await wait(perChar);
      }
    }
    if (token === this.typingToken) {
      this.typing.set(false);
    }
  }

  stop(): void {
    this.typingToken++;
    this.typing.set(false);
  }

  reset(): void {
    this.typingToken++;
    this.typingPath = '';
    this.typing.set(false);
    this.files.set([]);
    this.activePath.set('');
    this.file.set('');
    this.text.set('');
    this.highlightedLines.set([]);
    this.language = 'plaintext';
    this.setEditable(false);
    this.decorations?.clear();
    this.decorations = null;
    for (const model of this.models.values()) {
      model.dispose();
    }
    this.models.clear();
    this.applying = true;
    this.editor?.setValue('');
    this.applying = false;
  }

  setEditable(on: boolean): void {
    this.editable.set(on);
    this.editor?.updateOptions({ readOnly: !on, domReadOnly: !on });
  }

  onUserEdit(handler: (() => void) | null): void {
    this.userEditHandler = handler;
  }

  onPersistFiles(handler: (() => void) | null): void {
    this.persistHandler = handler;
  }

  applyUserEdit(path: string, content: string): void {
    const file = this.files().find((item) => item.path === path);
    if (!file) {
      return;
    }
    this.writeFile(path, file.language, content, false);
  }

  editedFiles(): LessonFile[] {
    return this.files().filter(hasUserEdits);
  }

  restore(files: readonly LessonFile[]): void {
    this.reset();
    const copy = files.map((file) => ({
      path: file.path,
      language: file.language || 'plaintext',
      content: file.content ?? '',
      tutorContent: file.tutorContent ?? file.content ?? '',
      origin: originOf(file.origin),
    }));
    this.files.set(copy);
    const first = copy[0];
    if (first) {
      this.language = first.language;
      this.select(first.path);
    }
    this.setEditable(copy.length > 0);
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

  layout(): void {
    const editor = this.editor;
    const host = this.host;
    if (!editor || !host) {
      return;
    }
    const width = Math.floor(host.clientWidth);
    const height = Math.floor(host.clientHeight);
    if (width <= 0 || height <= 0) {
      return;
    }
    if (width === this.lastWidth && height === this.lastHeight) {
      return;
    }
    this.lastWidth = width;
    this.lastHeight = height;
    editor.layout({ width, height });
  }

  private observeHost(element: HTMLElement): void {
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const start = () => {
      this.observer?.disconnect();
      this.observer = new ResizeObserver(() => this.scheduleLayout());
      this.observer.observe(element);
    };
    if (this.zone) {
      this.zone.runOutsideAngular(start);
    } else {
      start();
    }
  }

  private scheduleLayout(): void {
    if (this.layoutFrame != null) {
      return;
    }
    const frame = () => {
      this.layoutFrame = null;
      this.layout();
    };
    if (typeof requestAnimationFrame === 'function') {
      this.layoutFrame = requestAnimationFrame(frame);
      return;
    }
    frame();
  }

  private captureUserEdit(): void {
    if (this.applying || !this.editable()) {
      return;
    }
    const model = this.editor?.getModel();
    const path = this.activePath();
    if (!model || !path) {
      return;
    }
    this.applyUserEdit(path, model.getValue());
    this.userEditHandler?.();
    this.persistHandler?.();
  }

  private ensureFile(path: string, language: string): void {
    if (this.files().some((file) => file.path === path)) {
      return;
    }
    this.files.update((files) =>
      upsertFile(files, { path, language, content: '', tutorContent: '', origin: 'tutor' }),
    );
  }

  private writeFile(path: string, language: string, content: string, asTutor: boolean): void {
    this.files.update((files) =>
      upsertFile(files, {
        path,
        language,
        content,
        ...(asTutor ? { tutorContent: content } : {}),
      }),
    );
    if (this.activePath() === path) {
      this.text.set(content);
      if (asTutor) {
        this.applyVisible(path, language, content);
      }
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
        this.applying = true;
        model.setValue(content);
        this.applying = false;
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
