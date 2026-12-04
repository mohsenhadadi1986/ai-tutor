/** Scientific packages the in-browser Pyodide runtime can load. */
export const BROWSER_PYTHON_PACKAGES = [
  'numpy',
  'matplotlib',
  'scipy',
  'sympy',
  'pandas',
  'micropip',
  'pillow',
  'networkx',
  'scikit-learn',
  'pyyaml',
  'regex',
  'beautifulsoup4',
] as const;

const IMPORT_TO_PACKAGE: Record<string, string> = {
  numpy: 'numpy',
  matplotlib: 'matplotlib',
  mpl_toolkits: 'matplotlib',
  scipy: 'scipy',
  sympy: 'sympy',
  pandas: 'pandas',
  micropip: 'micropip',
  PIL: 'pillow',
  pillow: 'pillow',
  networkx: 'networkx',
  sklearn: 'scikit-learn',
  yaml: 'pyyaml',
  regex: 'regex',
  bs4: 'beautifulsoup4',
};

const IMPORT_LINE = /^[ \t]*(?:from|import)\s+([A-Za-z_][\w.]*)/gm;

/** Map import lines to Pyodide package names (numpy, matplotlib, …). */
export function packagesFromImports(code: string): string[] {
  const found = new Set<string>();
  const source = code ?? '';
  IMPORT_LINE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = IMPORT_LINE.exec(source))) {
    const root = match[1].split('.', 1)[0];
    const pkg = IMPORT_TO_PACKAGE[root];
    if (pkg) {
      found.add(pkg);
    }
  }
  if (/\bmicropip\s*\.\s*install\b/.test(source)) {
    found.add('micropip');
  }
  return BROWSER_PYTHON_PACKAGES.filter((name) => found.has(name));
}

export function packageLoadMessage(packages: readonly string[]): string {
  const names = packages.filter((name) => name !== 'micropip');
  if (names.length === 0) {
    return packages.includes('micropip') ? 'Loading micropip…' : '';
  }
  return `Loading ${names.join(', ')}…`;
}

export function figureSrc(png: string): string {
  const value = (png ?? '').replace(/\s+/g, '');
  if (!value) {
    return '';
  }
  if (value.startsWith('data:image/png;base64,')) {
    return value;
  }
  return `data:image/png;base64,${value}`;
}

/** Keep only PNG payloads we can actually render. */
export function normalizeFigures(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') {
      continue;
    }
    const src = figureSrc(item);
    const b64 = src.slice('data:image/png;base64,'.length);
    if (b64.length >= 24 && /^[A-Za-z0-9+/]+=*$/.test(b64)) {
      out.push(src);
    }
  }
  return out;
}

export function pythonTraceback(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : String(err);
  return raw.replace(/^PythonError:\s*/, '').trim();
}

/**
 * Injected before user code. Forces Agg, captures every open figure on plt.show()
 * and at the end of the run, then closes figures.
 */
export const MATPLOTLIB_CAPTURE_PY = `
import os
os.environ["MPLBACKEND"] = "Agg"
__tutor_figures = []
try:
    import matplotlib
    matplotlib.use("Agg", force=True)
    import io, base64
    import matplotlib.pyplot as plt
    from matplotlib._pylab_helpers import Gcf

    def __tutor_dump_fig(fig):
        buf = io.BytesIO()
        fig.savefig(buf, format="png", bbox_inches="tight", dpi=120)
        return base64.b64encode(buf.getvalue()).decode("ascii")

    def __tutor_capture_open():
        pngs = []
        for mgr in list(Gcf.get_all_fig_managers()):
            pngs.append(__tutor_dump_fig(mgr.canvas.figure))
        plt.close("all")
        __tutor_figures.extend(pngs)

    def __tutor_show(*args, **kwargs):
        __tutor_capture_open()

    def __tutor_taken_figures():
        pngs = list(__tutor_figures)
        __tutor_figures.clear()
        return pngs

    plt.show = __tutor_show
except Exception:
    def __tutor_capture_open():
        return None
    def __tutor_taken_figures():
        return []
`.trim();
