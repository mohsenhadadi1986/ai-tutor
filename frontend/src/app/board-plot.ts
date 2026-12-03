import { evalSafeExpr, parseSafeExpr } from './board-expr';

export const PLOT_WIDTH = 640;
export const PLOT_HEIGHT = 268;
export const PLOT_PAD = { top: 28, right: 16, bottom: 36, left: 44 };

const SAMPLE_COUNT = 120;
const PALETTE = ['#1d4ed8', '#15803d', '#6d28d9', '#c2410c', '#243044', '#b91c1c'];

export interface PlotPoint {
  x: number;
  y: number;
}

export interface PlotCurve {
  label: string;
  color: string;
  kind: 'line' | 'hline' | 'points';
  d: string;
  length: number;
  dots: PlotPoint[];
}

export interface PlotTick {
  x: number;
  y: number;
  label: string;
  axis: 'x' | 'y';
}

export interface PlotView {
  title: string;
  xLabel: string;
  yLabel: string;
  width: number;
  height: number;
  plotX: number;
  plotY: number;
  plotW: number;
  plotH: number;
  grid: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  axisX: { x1: number; y1: number; x2: number; y2: number };
  axisY: { x1: number; y1: number; x2: number; y2: number };
  ticks: PlotTick[];
  curves: PlotCurve[];
}

interface PlotSeries {
  label: string;
  color: string;
  style: 'line' | 'hline' | 'points';
  expr?: string;
  points?: Array<[number, number]>;
  y?: number;
}

interface PlotSpec {
  title: string;
  xLabel: string;
  yLabel: string;
  xMin: number;
  xMax: number;
  yMin?: number;
  yMax?: number;
  series: PlotSeries[];
}

const cache = new Map<string, PlotView | null>();

export function plotView(content: string): PlotView | null {
  if (cache.has(content)) {
    return cache.get(content) ?? null;
  }
  try {
    const view = buildPlotView(parseSpec(content));
    cache.set(content, view);
    return view;
  } catch {
    cache.set(content, null);
    return null;
  }
}

function parseSpec(content: string): PlotSpec {
  const raw = JSON.parse(content) as Partial<PlotSpec> & { expr?: string };
  const xMin = Number(raw.xMin);
  const xMax = Number(raw.xMax);
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax <= xMin) {
    throw new Error('range');
  }
  const series = Array.isArray(raw.series) ? raw.series : raw.expr ? [{ expr: raw.expr, label: '', color: PALETTE[0], style: 'line' as const }] : [];
  if (series.length === 0) {
    throw new Error('series');
  }
  return {
    title: String(raw.title ?? ''),
    xLabel: String(raw.xLabel ?? 'x'),
    yLabel: String(raw.yLabel ?? ''),
    xMin,
    xMax,
    yMin: raw.yMin,
    yMax: raw.yMax,
    series: series.slice(0, 6).map((item, i) => ({
      label: String(item.label ?? ''),
      color: item.color || PALETTE[i % PALETTE.length],
      style: item.style === 'hline' || item.style === 'points' ? item.style : 'line',
      expr: item.expr,
      points: item.points,
      y: item.y,
    })),
  };
}

function buildPlotView(spec: PlotSpec): PlotView {
  const sampled = spec.series.map((series) => sampleSeries(series, spec.xMin, spec.xMax));
  let yMin = spec.yMin;
  let yMax = spec.yMax;
  if (yMin == null || yMax == null || !(yMax > yMin)) {
    const ys = sampled.flatMap((item) => item.pts.map((p) => p.y)).filter((y) => Number.isFinite(y));
    yMin = ys.length ? Math.min(...ys) : -1;
    yMax = ys.length ? Math.max(...ys) : 1;
    if (yMin === yMax) {
      yMin -= 1;
      yMax += 1;
    }
    const pad = (yMax - yMin) * 0.12;
    yMin -= pad;
    yMax += pad;
  }
  const plotX = PLOT_PAD.left;
  const plotY = PLOT_PAD.top;
  const plotW = PLOT_WIDTH - PLOT_PAD.left - PLOT_PAD.right;
  const plotH = PLOT_HEIGHT - PLOT_PAD.top - PLOT_PAD.bottom;
  const sx = (x: number) => plotX + ((x - spec.xMin) / (spec.xMax - spec.xMin)) * plotW;
  const sy = (y: number) => plotY + plotH - ((y - yMin) / (yMax - yMin)) * plotH;
  const grid: PlotView['grid'] = [];
  const ticks: PlotTick[] = [];
  for (const x of niceTicks(spec.xMin, spec.xMax, 5)) {
    const px = sx(x);
    grid.push({ x1: px, y1: plotY, x2: px, y2: plotY + plotH });
    ticks.push({ x: px, y: plotY + plotH + 14, label: formatTick(x), axis: 'x' });
  }
  for (const y of niceTicks(yMin, yMax, 4)) {
    const py = sy(y);
    grid.push({ x1: plotX, y1: py, x2: plotX + plotW, y2: py });
    ticks.push({ x: plotX - 6, y: py + 4, label: formatTick(y), axis: 'y' });
  }
  const curves: PlotCurve[] = sampled.map((item, i) => {
    const mapped = item.pts.map((p) => ({ x: sx(p.x), y: sy(p.y) }));
    const d = toPath(mapped);
    return {
      label: spec.series[i].label,
      color: spec.series[i].color,
      kind: spec.series[i].style,
      d,
      length: polylineLength(mapped),
      dots: spec.series[i].style === 'points' ? mapped : [],
    };
  });
  return {
    title: spec.title,
    xLabel: spec.xLabel,
    yLabel: spec.yLabel,
    width: PLOT_WIDTH,
    height: PLOT_HEIGHT,
    plotX,
    plotY,
    plotW,
    plotH,
    grid,
    axisX: { x1: plotX, y1: plotY + plotH, x2: plotX + plotW, y2: plotY + plotH },
    axisY: { x1: plotX, y1: plotY, x2: plotX, y2: plotY + plotH },
    ticks,
    curves,
  };
}

function sampleSeries(series: PlotSeries, xMin: number, xMax: number): { pts: PlotPoint[] } {
  if (series.style === 'hline' && series.y != null && Number.isFinite(series.y)) {
    return { pts: [{ x: xMin, y: series.y }, { x: xMax, y: series.y }] };
  }
  if (series.points && series.points.length >= 2) {
    return { pts: series.points.map(([x, y]) => ({ x, y })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) };
  }
  if (!series.expr) {
    return { pts: [] };
  }
  parseSafeExpr(series.expr);
  const pts: PlotPoint[] = [];
  const step = (xMax - xMin) / (SAMPLE_COUNT - 1);
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const x = xMin + step * i;
    const y = evalSafeExpr(series.expr, x);
    if (Number.isFinite(y)) {
      pts.push({ x, y });
    }
  }
  return { pts };
}

function toPath(points: PlotPoint[]): string {
  if (points.length === 0) {
    return '';
  }
  return points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
    .join(' ');
}

function polylineLength(points: PlotPoint[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return Math.max(1, len);
}

function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min;
  if (!(span > 0)) {
    return [min];
  }
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm >= 5 ? 5 : norm >= 2 ? 2 : 1) * mag;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.01; v += step) {
    ticks.push(Number(v.toPrecision(8)));
  }
  return ticks.length ? ticks : [min, max];
}

function formatTick(value: number): string {
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 1000 || abs < 0.01)) {
    return value.toExponential(0);
  }
  return String(Number(value.toFixed(2)));
}
