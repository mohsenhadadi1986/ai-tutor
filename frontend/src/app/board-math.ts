export type BoardEmphasis = 'normal' | 'formula' | 'definition' | 'result' | 'warning';

const EMPHASIS: BoardEmphasis[] = ['normal', 'formula', 'definition', 'result', 'warning'];

const MATH_TOKEN =
  /(?:\\[a-z]+|\$|\^[A-Za-z0-9{]|[A-Za-z]_[nijkxyz0-9]|ℏ|ħ|π|ψ|σ|∑|∫|√|\b(?:hbar|psi|pi|omega|sigma|hamiltonian|commutator|eigen(?:value)?)\b)/i;

export function normalizeEmphasis(value?: string | null): BoardEmphasis {
  const raw = (value ?? 'normal').trim().toLowerCase();
  return EMPHASIS.includes(raw as BoardEmphasis) ? (raw as BoardEmphasis) : 'normal';
}

/**
 * Unwrap `$...$` / `\(...\)` then decide. English labels such as
 * "Energy scale", "Radial eq", and "z-axis" are prose: KaTeX math mode
 * drops spaces ("Energyscale") and can turn "axis" into "axit".
 */
export function unwrapMathDelimiters(text: string): string {
  let value = (text ?? '').trim();
  if (
    (value.startsWith('$$') && value.endsWith('$$')) ||
    (value.startsWith('$') && value.endsWith('$') && value.length >= 2)
  ) {
    value = value.replace(/^\$+/, '').replace(/\$+$/, '');
  } else if (value.startsWith('\\(') && value.endsWith('\\)')) {
    value = value.slice(2, -2);
  } else if (value.startsWith('\\[') && value.endsWith('\\]')) {
    value = value.slice(2, -2);
  }
  return value.trim();
}

const PROSE_LABEL = /^[A-Za-z][A-Za-z0-9]*(?:[ \-][A-Za-z][A-Za-z0-9]*)*$/;

export function isProseLabel(text: string): boolean {
  const inner = unwrapMathDelimiters(text);
  return inner.length > 0 && PROSE_LABEL.test(inner);
}

export function looksLikeMath(text: string): boolean {
  if (!text || looksLikeQuery(text) || isProseLabel(text)) {
    return false;
  }
  const inner = unwrapMathDelimiters(text);
  return MATH_TOKEN.test(inner) || inner.includes('\\(') || inner.includes('\\[');
}

/** Query strings and URL params must stay handwriting, never KaTeX. */
export function looksLikeQuery(text: string): boolean {
  if (!text) {
    return false;
  }
  return /[?&]/.test(text) || /^\s*\//.test(text) || /\bhttps?:\/\//i.test(text);
}

/** Prose wrapped in `$...$` is shown as handwriting without the dollars. */
export function boardDisplayText(content: string): string {
  return isProseLabel(content) ? unwrapMathDelimiters(content) : content;
}

export function isBoardMath(content: string, _emphasis?: string | null): boolean {
  if (!content || looksLikeQuery(content)) {
    return false;
  }
  // Formula emphasis only colors the marker; KaTeX needs a real math token so
  // query assignments like "name=Mohsen should greet" stay readable handwriting.
  return looksLikeMath(content);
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
