import {
  MATPLOTLIB_CAPTURE_PY,
  figureSrc,
  normalizeFigures,
  packageLoadMessage,
  packagesFromImports,
  pythonTraceback,
} from './python-packages';
import { formatRunResult } from './code-run';

describe('python packages and figures', () => {
  it('detects numpy and matplotlib imports including plt.show sky-blue style', () => {
    const code = `
import numpy as np
import matplotlib.pyplot as plt

wavelength = np.linspace(400, 700, 50)
plt.plot(wavelength, 1 / wavelength ** 4)
plt.show()
`;
    expect(packagesFromImports(code)).toEqual(['numpy', 'matplotlib']);
  });

  it('maps common scientific aliases and micropip.install', () => {
    expect(packagesFromImports('from pandas import DataFrame')).toEqual(['pandas']);
    expect(packagesFromImports('import scipy.stats\nimport sympy')).toEqual(['scipy', 'sympy']);
    expect(packagesFromImports('import sklearn.linear_model')).toEqual(['scikit-learn']);
    expect(packagesFromImports('await micropip.install("pure-wheel")')).toEqual(['micropip']);
    expect(packagesFromImports('import json, sys\nprint(1)')).toEqual([]);
  });

  it('builds a loading status without listing micropip unless it is the only package', () => {
    expect(packageLoadMessage(['numpy', 'matplotlib', 'micropip'])).toBe('Loading numpy, matplotlib…');
    expect(packageLoadMessage(['micropip'])).toBe('Loading micropip…');
    expect(packageLoadMessage([])).toBe('');
  });

  it('captures only valid PNG payloads and builds data URLs', () => {
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==';
    expect(normalizeFigures([png, 'not-b64', 3, '', png.slice(0, 8)])).toEqual([figureSrc(png)]);
    expect(normalizeFigures({ png })).toEqual([]);
    expect(figureSrc(png).startsWith('data:image/png;base64,')).toBe(true);
  });

  it('installs Agg, savefig, plt.show, and close in the capture hook', () => {
    const hook = MATPLOTLIB_CAPTURE_PY;
    expect(hook).toContain('MPLBACKEND');
    expect(hook).toContain('Agg');
    expect(hook).toContain('savefig');
    expect(hook).toContain('plt.show');
    expect(hook).toContain('plt.close');
    expect(hook).toContain('__tutor_taken_figures');
  });

  it('formats a run-result message with status, truncated IO, and figure count', () => {
    expect(
      formatRunResult({
        path: 'spectrum_plot.py',
        status: 'ok',
        stdout: '',
        stderr: '',
        figureCount: 1,
      }),
    ).toBe('status=ok file=spectrum_plot.py figures=1');
    expect(
      formatRunResult({
        path: 'spectrum_plot.py',
        status: 'error',
        stdout: '',
        stderr: "ModuleNotFoundError: No module named 'matplotlib'",
        figureCount: 0,
      }),
    ).toContain('status=error');
    expect(
      formatRunResult({
        path: 'spectrum_plot.py',
        status: 'error',
        stdout: '',
        stderr: "ModuleNotFoundError: No module named 'matplotlib'",
        figureCount: 0,
      }),
    ).toContain('figures=0');
    expect(
      formatRunResult({
        path: 'a.py',
        status: 'ok',
        stdout: 'x'.repeat(5000),
        stderr: '',
        figureCount: 0,
      }),
    ).toContain('…(truncated)');
  });

  it('strips the Pyodide PythonError prefix from a traceback', () => {
    expect(pythonTraceback(new Error("PythonError: Traceback (most recent call last):\nModuleNotFoundError: No module named 'matplotlib'"))).toContain(
      'ModuleNotFoundError',
    );
    expect(pythonTraceback("PythonError: boom")).toBe('boom');
  });
});
