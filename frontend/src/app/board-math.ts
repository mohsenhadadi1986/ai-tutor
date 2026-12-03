export type BoardEmphasis = 'normal' | 'formula' | 'definition' | 'result' | 'warning';

const EMPHASIS: BoardEmphasis[] = ['normal', 'formula', 'definition', 'result', 'warning'];

const MATH_TOKEN =
  /(?:\\[a-z]+|\$|\^[A-Za-z0-9{]|[A-Za-z]_[nijkxyz0-9]|ℏ|ħ|π|ψ|σ|∑|∫|√|\b(?:hbar|psi|pi|omega|sigma|hamiltonian|commutator|eigen(?:value)?)\b)/i;

export function normalizeEmphasis(value?: string | null): BoardEmphasis {
  const raw = (value ?? 'normal').trim().toLowerCase();
  return EMPHASIS.includes(raw as BoardEmphasis) ? (raw as BoardEmphasis) : 'normal';
}

export function looksLikeMath(text: string): boolean {
  if (!text) {
    return false;
  }
  return MATH_TOKEN.test(text) || text.includes('\\(') || text.includes('\\[');
}

export function isBoardMath(content: string, emphasis?: string | null): boolean {
  return normalizeEmphasis(emphasis) === 'formula' || looksLikeMath(content);
}

export function toDisplayLatex(content: string): string {
  let text = (content ?? '').trim();
  if ((text.startsWith('$$') && text.endsWith('$$')) || (text.startsWith('$') && text.endsWith('$'))) {
    text = text.replace(/^\$+/, '').replace(/\$+$/, '');
  } else if (text.startsWith('\\(') && text.endsWith('\\)')) {
    text = text.slice(2, -2);
  } else if (text.startsWith('\\[') && text.endsWith('\\]')) {
    text = text.slice(2, -2);
  }
  return text
    .replace(/\bhbar\b/g, '\\hbar')
    .replace(/\bpi\b/g, '\\pi')
    .replace(/\bpsi\b/g, '\\psi')
    .replace(/\bsigma\b/g, '\\sigma')
    .replace(/\bomega\b/g, '\\omega')
    .trim();
}

export function fallbackMathHtml(content: string): string {
  return escapeHtml(toDisplayLatex(content));
}

export async function renderBoardMath(content: string): Promise<string> {
  const latex = toDisplayLatex(content);
  const katex = await loadKatex();
  if (!katex) {
    return fallbackMathHtml(content);
  }
  try {
    return katex.renderToString(latex, {
      throwOnError: false,
      displayMode: true,
      output: 'html',
      strict: 'ignore',
    });
  } catch {
    return fallbackMathHtml(content);
  }
}

interface KatexModule {
  renderToString: (
    tex: string,
    options: { throwOnError: boolean; displayMode: boolean; output: string; strict: string },
  ) => string;
  default?: KatexModule;
}

let loading: Promise<KatexModule | null> | null = null;

function loadKatex(): Promise<KatexModule | null> {
  loading ??= import('katex')
    .then((mod) => {
      ensureKatexCss();
      return (mod as KatexModule).default ?? (mod as KatexModule);
    })
    .catch(() => null);
  return loading;
}

function ensureKatexCss(): void {
  if (typeof document === 'undefined' || document.getElementById('katex-css')) {
    return;
  }
  const link = document.createElement('link');
  link.id = 'katex-css';
  link.rel = 'stylesheet';
  link.href = '/vendor/katex/katex.min.css';
  document.head.appendChild(link);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
