import { TestBed } from '@angular/core/testing';
import { CODE_SANDBOX, CodeRunnerService } from './code-runner.service';
import { SandboxResult } from './code-sandbox';
import { EditorService } from './editor.service';
import { LessonSessionService } from './lesson-session.service';
import { TerminalService } from './terminal.service';

describe('CodeRunnerService', () => {
  let sandbox: { execute: ReturnType<typeof vi.fn>; cancel: ReturnType<typeof vi.fn> };
  let editor: EditorService;
  let terminal: TerminalService;
  let session: LessonSessionService;
  let runner: CodeRunnerService;

  beforeEach(async () => {
    sandbox = {
      execute: vi.fn(
        async (): Promise<SandboxResult> => ({ stdout: '[0, 1]', stderr: '', status: 'ok', figures: [] }),
      ),
      cancel: vi.fn(),
    };
    await TestBed.configureTestingModule({
      providers: [
        CodeRunnerService,
        EditorService,
        TerminalService,
        LessonSessionService,
        { provide: CODE_SANDBOX, useValue: sandbox },
      ],
    }).compileComponents();
    editor = TestBed.inject(EditorService);
    terminal = TestBed.inject(TerminalService);
    session = TestBed.inject(LessonSessionService);
    runner = TestBed.inject(CodeRunnerService);
  });

  it('runs the current python file through the sandbox and records output', async () => {
    editor.setLanguage('python');
    await editor.type('print(1)\n', 0);
    const result = await runner.run();
    expect(sandbox.execute).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'python', code: 'print(1)\n', packages: [] }),
    );
    expect(result.status).toBe('ok');
    expect(result.stdout).toBe('[0, 1]');
    expect(terminal.text()).toContain('$ run main.py');
    expect(terminal.text()).toContain('[0, 1]');
    expect(session.runs()[0]?.stdout).toBe('[0, 1]');
  });

  it('prints a clear message for java and does not call the sandbox', async () => {
    editor.setLanguage('java');
    editor.setFile('Main.java');
    await editor.type('class Main {}', 0);
    const result = await runner.run();
    expect(sandbox.execute).not.toHaveBeenCalled();
    expect(result.status).toBe('unsupported');
    expect(result.stderr).toBe('Java is not runnable in the browser yet.');
    expect(terminal.text()).toContain('Java is not runnable in the browser yet.');
  });

  it('runs a named file and passes stdin and args', async () => {
    editor.setLanguage('javascript');
    editor.setFile('a.js');
    await editor.type('console.log(1)', 0);
    editor.setLanguage('javascript');
    editor.setFile('b.js');
    await editor.type('console.log(2)', 0);
    await runner.run({ file: 'a.js', stdin: 'in', args: ['x'] });
    expect(sandbox.execute).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'javascript', code: 'console.log(1)', stdin: 'in', args: ['x'] }),
    );
  });

  it('cancel drops an in-flight run', async () => {
    let release!: (value: SandboxResult) => void;
    sandbox.execute.mockImplementation(
      () =>
        new Promise<SandboxResult>((resolve) => {
          release = resolve;
        }),
    );
    editor.setLanguage('python');
    await editor.type('print(1)', 0);
    const pending = runner.run();
    expect(runner.running()).toBe(true);
    runner.cancel();
    release({ stdout: 'late', stderr: '', status: 'ok', figures: [] });
    const result = await pending;
    expect(result.status).toBe('cancelled');
    expect(runner.running()).toBe(false);
    expect(sandbox.cancel).toHaveBeenCalled();
  });

  it('asks the sandbox to load matplotlib and records captured figures', async () => {
    sandbox.execute.mockResolvedValue({
      stdout: '',
      stderr: '',
      status: 'ok',
      figures: ['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGMAAQAABQABDQottA=='],
    });
    editor.setLanguage('python');
    editor.setFile('spectrum_plot.py');
    await editor.type('import numpy as np\nimport matplotlib.pyplot as plt\nplt.show()\n', 0);
    const result = await runner.run();
    expect(sandbox.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'python',
        packages: ['numpy', 'matplotlib'],
        timeoutMs: 45_000,
      }),
    );
    expect(result.figureCount).toBe(1);
    expect(result.status).toBe('ok');
    expect(terminal.figures()).toHaveLength(1);
    expect(terminal.text()).toContain('1 figure captured');
  });
});
