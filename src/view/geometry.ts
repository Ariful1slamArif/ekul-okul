import type { River } from '../core/river.ts';

export interface Line {
  /** x0, y0, x1, y1 ... in plot units; plot centres are at n + 0.5 */
  pts: number[];
  /** unit normals, same layout */
  nrm: number[];
}

/** A little fixed unevenness, so the banks look painted by hand. */
const wobble = (x: number, y: number): number =>
  0.045 * Math.sin(x * 2.1 + y * 1.3) + 0.03 * Math.sin(x * 4.7 - y * 3.9 + 1.7);

/** Turns the river (whole or fractional numbers) into one smooth line with rounded bends. */
export function riverLine(r: River, h: number): Line {
  const corners: [number, number][] = [[r.xs[0]!, -1.2]];
  for (let i = 0; i < r.ys.length; i++) {
    corners.push([r.xs[i]!, r.ys[i]!], [r.xs[i + 1]!, r.ys[i]!]);
  }
  corners.push([r.xs.at(-1)!, h + 0.2]);

  const raw: number[] = [];
  const add = (x: number, y: number) => {
    const n = raw.length;
    if (n >= 2 && Math.hypot(raw[n - 2]! - x, raw[n - 1]! - y) < 0.02) return;
    raw.push(x, y);
  };
  const straight = (x0: number, y0: number, x1: number, y1: number) => {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / 0.22));
    for (let k = 0; k <= n; k++) add(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
  };
  let px = corners[0]![0];
  let py = corners[0]![1];
  for (let i = 1; i < corners.length - 1; i++) {
    const [cx, cy] = corners[i]!;
    const [ax, ay] = corners[i - 1]!;
    const [bx, by] = corners[i + 1]!;
    const la = Math.hypot(cx - ax, cy - ay);
    const lb = Math.hypot(bx - cx, by - cy);
    const rad = Math.min(0.5, la / 2, lb / 2);
    if (rad < 0.01) continue;
    const sx = cx - ((cx - ax) / la) * rad;
    const sy = cy - ((cy - ay) / la) * rad;
    const ex = cx + ((bx - cx) / lb) * rad;
    const ey = cy + ((by - cy) / lb) * rad;
    straight(px, py, sx, sy);
    for (let k = 1; k <= 6; k++) {
      const t = k / 6;
      const u = 1 - t;
      add(u * u * sx + 2 * u * t * cx + t * t * ex, u * u * sy + 2 * u * t * cy + t * t * ey);
    }
    px = ex;
    py = ey;
  }
  const last = corners.at(-1)!;
  straight(px, py, last[0], last[1]);

  const n = raw.length / 2;
  const pts = new Array<number>(raw.length);
  const nrm = new Array<number>(raw.length);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dx = raw[b * 2]! - raw[a * 2]!;
    const dy = raw[b * 2 + 1]! - raw[a * 2 + 1]!;
    const d = Math.hypot(dx, dy) || 1;
    nrm[i * 2] = -dy / d;
    nrm[i * 2 + 1] = dx / d;
    const w = wobble(raw[i * 2]!, raw[i * 2 + 1]!);
    pts[i * 2] = raw[i * 2]! + 0.5 + nrm[i * 2]! * w;
    pts[i * 2 + 1] = raw[i * 2 + 1]! + 0.5 + nrm[i * 2 + 1]! * w;
  }
  return { pts, nrm };
}

export function linePath(line: Line, cell: number, offset = 0): Path2D {
  const p = new Path2D();
  const { pts, nrm } = line;
  for (let i = 0; i < pts.length; i += 2) {
    const x = (pts[i]! + nrm[i]! * offset) * cell;
    const y = (pts[i + 1]! + nrm[i + 1]! * offset) * cell;
    if (i === 0) p.moveTo(x, y);
    else p.lineTo(x, y);
  }
  return p;
}

/** Point and direction at a share t (0 to 1) of the line. */
export function pointAt(line: Line, t: number): { x: number; y: number; a: number } {
  const n = line.pts.length / 2 - 1;
  const f = Math.max(0, Math.min(0.9999, t)) * n;
  const i = Math.floor(f);
  const k = f - i;
  const x0 = line.pts[i * 2]!, y0 = line.pts[i * 2 + 1]!;
  const x1 = line.pts[i * 2 + 2]!, y1 = line.pts[i * 2 + 3]!;
  return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, a: Math.atan2(y1 - y0, x1 - x0) };
}

export const lerpRiver = (a: River, b: River, t: number): River => ({
  xs: a.xs.map((x, i) => x + (b.xs[i]! - x) * t),
  ys: a.ys.map((y, i) => y + (b.ys[i]! - y) * t),
});

export const hash2 = (x: number, y: number, k = 0): number => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
