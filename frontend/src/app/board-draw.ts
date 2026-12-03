export const DRAW_WIDTH = 640;
export const DRAW_HEIGHT = 280;
const PAD = 18;

export interface DrawPrim {
  kind: 'path' | 'circle' | 'dot' | 'text';
  d: string;
  cx: number;
  cy: number;
  r: number;
  color: string;
  dashed: boolean;
  fill: string;
  label: string;
  labelX: number;
  labelY: number;
  length: number;
}

export interface DrawView {
  title: string;
  width: number;
  height: number;
  shapes: DrawPrim[];
}

interface DrawShape {
  type: string;
  color?: string;
  dashed?: boolean;
  label?: string;
  x?: number;
  y?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  cx?: number;
  cy?: number;
  r?: number;
  rx?: number;
  ry?: number;
  w?: number;
  h?: number;
  start?: number;
  end?: number;
  points?: Array<[number, number]>;
}

interface DrawSpec {
  title?: string;
  shapes: DrawShape[];
}

const cache = new Map<string, DrawView | null>();

export function drawView(content: string): DrawView | null {
  if (!content) {
    return null;
  }
  if (cache.has(content)) {
    return cache.get(content) ?? null;
  }
  const view = build(content);
  cache.set(content, view);
  return view;
}

function build(content: string): DrawView | null {
  let spec: DrawSpec;
  try {
    const parsed = JSON.parse(content) as DrawSpec;
    if (!parsed || !Array.isArray(parsed.shapes) || parsed.shapes.length === 0) {
      return null;
    }
    spec = parsed;
  } catch {
    return null;
  }
  const shapes: DrawPrim[] = [];
  for (const raw of spec.shapes.slice(0, 24)) {
    const prim = primitive(raw);
    if (prim) {
      shapes.push(prim);
    }
  }
  if (shapes.length === 0) {
    return null;
  }
  return {
    title: String(spec.title ?? '').slice(0, 48),
    width: DRAW_WIDTH,
    height: DRAW_HEIGHT,
    shapes,
  };
}

function primitive(raw: DrawShape): DrawPrim | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const type = String(raw.type ?? '').toLowerCase();
  const color = typeof raw.color === 'string' && raw.color ? raw.color : '#243044';
  const dashed = raw.dashed === true;
  const label = sanitize(String(raw.label ?? ''));
  if (type === 'line' || type === 'arrow' || type === 'vector') {
    const x1 = sx(num(raw.x1));
    const y1 = sy(num(raw.y1));
    const x2 = sx(num(raw.x2));
    const y2 = sy(num(raw.y2));
    if (![x1, y1, x2, y2].every(finite)) {
      return null;
    }
    let d = `M ${x1} ${y1} L ${x2} ${y2}`;
    if (type !== 'line') {
      d += arrowHead(x1, y1, x2, y2);
    }
    return pathPrim(d, color, dashed, label, (x1 + x2) / 2, (y1 + y2) / 2 - 8, hypot(x2 - x1, y2 - y1));
  }
  if (type === 'circle' || type === 'point') {
    const cx = sx(num(raw.cx ?? raw.x));
    const cy = sy(num(raw.cy ?? raw.y));
    const r = type === 'point' ? 3.5 : Math.max(2, (num(raw.r) / 100) * (DRAW_WIDTH - PAD * 2));
    if (![cx, cy, r].every(finite)) {
      return null;
    }
    return {
      kind: type === 'point' ? 'dot' : 'circle',
      d: '',
      cx,
      cy,
      r,
      color,
      dashed,
      fill: type === 'point' ? color : 'transparent',
      label,
      labelX: cx,
      labelY: cy - r - 6,
      length: 2 * Math.PI * r,
    };
  }
  if (type === 'ellipse') {
    const cx = sx(num(raw.cx ?? raw.x));
    const cy = sy(num(raw.cy ?? raw.y));
    const rx = Math.max(2, (num(raw.rx ?? raw.w) / 100) * (DRAW_WIDTH - PAD * 2));
    const ry = Math.max(2, (num(raw.ry ?? raw.h) / 100) * (DRAW_HEIGHT - PAD * 2));
    if (![cx, cy, rx, ry].every(finite)) {
      return null;
    }
    const d = `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy}`;
    return pathPrim(d, color, dashed, label, cx, cy - ry - 6, Math.PI * (rx + ry));
  }
  if (type === 'rect') {
    const x = sx(num(raw.x));
    const y = sy(num(raw.y));
    const w = Math.max(2, (num(raw.w) / 100) * (DRAW_WIDTH - PAD * 2));
    const h = Math.max(2, (num(raw.h) / 100) * (DRAW_HEIGHT - PAD * 2));
    if (![x, y, w, h].every(finite)) {
      return null;
    }
    const d = `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`;
    return pathPrim(d, color, dashed, label, x + w / 2, y + h / 2 + 4, 2 * (w + h));
  }
  if (type === 'polygon' || type === 'polyline') {
    const pts = (raw.points ?? [])
      .filter((pair) => Array.isArray(pair) && pair.length >= 2)
      .slice(0, 16)
      .map((pair) => [sx(num(pair[0])), sy(num(pair[1]))] as [number, number])
      .filter((pair) => finite(pair[0]) && finite(pair[1]));
    if (pts.length < (type === 'polygon' ? 3 : 2)) {
      return null;
    }
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    let len = 0;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i][0]} ${pts[i][1]}`;
      len += hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    if (type === 'polygon') {
      d += ' Z';
      len += hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
    }
    const mid = pts[Math.floor(pts.length / 2)];
    return pathPrim(d, color, dashed, label, mid[0], mid[1] - 8, len);
  }
  if (type === 'arc' || type === 'angle') {
    const cx = sx(num(raw.cx ?? raw.x));
    const cy = sy(num(raw.cy ?? raw.y));
    const r = Math.max(2, (num(raw.r) / 100) * (DRAW_WIDTH - PAD * 2));
    const start = num(raw.start);
    const end = num(raw.end);
    if (![cx, cy, r, start, end].every(finite)) {
      return null;
    }
    const a1 = polar(cx, cy, r, start);
    const a2 = polar(cx, cy, r, end);
    const large = Math.abs(end - start) > 180 ? 1 : 0;
    const d = `M ${a1.x} ${a1.y} A ${r} ${r} 0 ${large} 1 ${a2.x} ${a2.y}`;
    return pathPrim(d, color, dashed, label, cx, cy, r * Math.abs(((end - start) * Math.PI) / 180));
  }
  if (type === 'text') {
    const x = sx(num(raw.x ?? raw.cx));
    const y = sy(num(raw.y ?? raw.cy));
    if (!finite(x) || !finite(y) || !label) {
      return null;
    }
    return {
      kind: 'text',
      d: '',
      cx: x,
      cy: y,
      r: 0,
      color,
      dashed: false,
      fill: 'none',
      label,
      labelX: x,
      labelY: y,
      length: 1,
    };
  }
  return null;
}

function pathPrim(
  d: string,
  color: string,
  dashed: boolean,
  label: string,
  labelX: number,
  labelY: number,
  length: number,
): DrawPrim {
  return {
    kind: 'path',
    d,
    cx: 0,
    cy: 0,
    r: 0,
    color,
    dashed,
    fill: 'none',
    label,
    labelX,
    labelY,
    length: Math.max(1, length),
  };
}

function arrowHead(x1: number, y1: number, x2: number, y2: number): string {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const size = 10;
  const left = { x: x2 - size * Math.cos(angle - 0.4), y: y2 - size * Math.sin(angle - 0.4) };
  const right = { x: x2 - size * Math.cos(angle + 0.4), y: y2 - size * Math.sin(angle + 0.4) };
  return ` M ${left.x} ${left.y} L ${x2} ${y2} L ${right.x} ${right.y}`;
}

function polar(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function sx(x: number): number {
  return PAD + (clamp(x) / 100) * (DRAW_WIDTH - PAD * 2);
}

function sy(y: number): number {
  return PAD + (clamp(y) / 100) * (DRAW_HEIGHT - PAD * 2);
}

function clamp(value: number): number {
  if (!finite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, value));
}

function num(value: unknown): number {
  return typeof value === 'number' ? value : Number.NaN;
}

function finite(value: number): boolean {
  return Number.isFinite(value);
}

function hypot(x: number, y: number): number {
  return Math.hypot(x, y);
}

function sanitize(value: string): string {
  return value.replace(/[<>&"']/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
}
