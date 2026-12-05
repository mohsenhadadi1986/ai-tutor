import {
  classifyRun,
  executeJavaScript,
  formatRunLog,
  formatRunResult,
  looksLikeAngularProject,
  PYTHON_HEAVY_RUN_TIMEOUT_MS,
  PYTHON_RUN_TIMEOUT_MS,
  pythonRunTimeoutMs,
  unsupportedMessage,
} from './code-run';

describe('code-run', () => {
  it('uses a longer python timeout for first-plot packages', () => {
    expect(pythonRunTimeoutMs([], 'print(1)')).toBe(PYTHON_RUN_TIMEOUT_MS);
    expect(pythonRunTimeoutMs(['matplotlib'], 'import matplotlib.pyplot as plt')).toBe(
      PYTHON_HEAVY_RUN_TIMEOUT_MS,
    );
  });

  it('classifies python, javascript, and typescript snippets', () => {
    expect(classifyRun('python', 'main.py', 'print(1)')).toBe('python');
    expect(classifyRun('javascript', 'main.js', 'console.log(1)')).toBe('javascript');
    expect(classifyRun('typescript', 'sum.ts', 'const n: number = 1; console.log(n);')).toBe(
      'typescript',
    );
  });

  it('treats java, spring, and angular as unsupported', () => {
    expect(classifyRun('java', 'Main.java', 'class Main {}')).toBe('unsupported');
    expect(
      unsupportedMessage(
        'java',
        'GreetingController.java',
        'import org.springframework.web.bind.annotation.RestController;',
      ),
    ).toBe('Spring Boot is not runnable in the browser yet.');
    expect(
      looksLikeAngularProject(
        'frontend/src/app/greeting.service.ts',
        "import { Injectable } from '@angular/core';",
      ),
    ).toBe(true);
    expect(
      classifyRun(
        'typescript',
        'frontend/src/app/greeting.service.ts',
        "import { Injectable } from '@angular/core';",
      ),
    ).toBe('unsupported');
    expect(
      unsupportedMessage(
        'typescript',
        'frontend/src/app/greeting.service.ts',
        "import { Injectable } from '@angular/core';",
      ),
    ).toBe('Angular projects are not runnable in the browser yet.');
    expect(unsupportedMessage('java', 'Main.java', 'class Main {}')).toBe(
      'Java is not runnable in the browser yet.',
    );
  });

  it('captures console output, stdin, and args for javascript', () => {
    const result = executeJavaScript(
      'console.log(stdin.trim() + ":" + args.join(",")); console.log(2 + 2);',
      { stdin: 'hi\n', args: ['a', 'b'] },
    );
    expect(result.status).toBe('ok');
    expect(result.stdout).toBe('hi:a,b\n4');
  });

  it('returns stderr when javascript throws', () => {
    const result = executeJavaScript('throw new Error("boom");');
    expect(result.status).toBe('error');
    expect(result.stderr).toContain('boom');
  });

  it('formats a run log for the zip', () => {
    expect(
      formatRunLog({
        path: 'examples/two_sum.py',
        language: 'python',
        stdout: '[0, 1]\n',
        stderr: '',
        status: 'ok',
        figureCount: 0,
      }),
    ).toContain('[0, 1]');
    expect(
      formatRunResult({
        path: 'spectrum_plot.py',
        status: 'ok',
        stdout: '',
        stderr: '',
        figureCount: 2,
      }),
    ).toBe('status=ok file=spectrum_plot.py figures=2');
  });
});
