import { LAKE, SILT, at, riverMask } from '../core/rules.ts';
import type { State } from '../core/rules.ts';
import { hash2 } from './geometry.ts';
import type { Palette } from './palette.ts';

type Ctx = CanvasRenderingContext2D;

/** Corner points are nudged so the fields look like hand-made plots, not a chessboard. */
function corner(x: number, y: number, w: number, h: number): [number, number] {
  const edgeX = x === 0 || x === w;
  const edgeY = y === 0 || y === h;
  return [x + (edgeX ? 0 : (hash2(x, y, 1) - 0.5) * 0.2), y + (edgeY ? 0 : (hash2(x, y, 2) - 0.5) * 0.2)];
}

function plotPath(c: Ctx, x: number, y: number, w: number, h: number): void {
  const a = corner(x, y, w, h);
  const b = corner(x + 1, y, w, h);
  const d = corner(x + 1, y + 1, w, h);
  const e = corner(x, y + 1, w, h);
  c.beginPath();
  c.moveTo(a[0], a[1]);
  c.lineTo(b[0], b[1]);
  c.lineTo(d[0], d[1]);
  c.lineTo(e[0], e[1]);
  c.closePath();
}

function crops(c: Ctx, x: number, y: number, kind: number, color: string): void {
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineCap = 'round';
  const slant = hash2(x, y, 5) > 0.5;
  if (kind === 0) { // mustard: dots
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(x + 0.17 + i * 0.22 + (j % 2) * 0.07, y + 0.17 + j * 0.22, 0.034, 0, 7);
      c.fill();
    }
  } else if (kind === 1) { // rice: little v strokes
    c.lineWidth = 0.028;
    c.beginPath();
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const px = x + 0.17 + i * 0.21 + (j % 2) * 0.08;
      const py = y + 0.24 + j * 0.21;
      c.moveTo(px - 0.045, py - 0.09);
      c.lineTo(px, py);
      c.lineTo(px + 0.045, py - 0.09);
    }
    c.stroke();
  } else if (kind === 2) { // young rice: rows
    c.lineWidth = 0.03;
    c.setLineDash([0.07, 0.07]);
    c.beginPath();
    for (let j = 0; j < 5; j++) {
      const k = 0.15 + j * 0.175;
      if (slant) { c.moveTo(x + 0.12, y + k); c.lineTo(x + 0.9, y + k); }
      else { c.moveTo(x + k, y + 0.12); c.lineTo(x + k, y + 0.9); }
    }
    c.stroke();
    c.setLineDash([]);
  } else { // ploughed: furrows
    c.lineWidth = 0.026;
    c.beginPath();
    for (let j = 0; j < 5; j++) {
      const k = 0.16 + j * 0.17;
      if (slant) { c.moveTo(x + 0.1, y + k); c.quadraticCurveTo(x + 0.5, y + k + 0.07, x + 0.9, y + k); }
      else { c.moveTo(x + k, y + 0.1); c.quadraticCurveTo(x + k + 0.07, y + 0.5, x + k, y + 0.9); }
    }
    c.stroke();
  }
}

/** Neighbouring plots often share a crop, as real fields do, which also keeps the board calm to look at. */
function cropAt(x: number, y: number): 0 | 1 | 2 | 3 {
  const loose = hash2(x, y, 31) < 0.3;
  const h = loose ? hash2(x, y, 9) : hash2((x + (y >> 1)) >> 1, y >> 1, 17);
  return h < 0.3 ? 1 : h < 0.62 ? 2 : h < 0.88 ? 0 : 3;
}

/** Paints all land once. The river, houses and markers are drawn on top each frame. */
export function paintGround(cv: HTMLCanvasElement, s: State, cell: number, pal: Palette): void {
  const wpx = Math.round(s.w * cell);
  const hpx = Math.round(s.h * cell);
  if (cv.width !== wpx || cv.height !== hpx) {
    cv.width = wpx;
    cv.height = hpx;
  }
  const c = cv.getContext('2d')!;
  c.setTransform(cell, 0, 0, cell, 0, 0);
  c.clearRect(0, 0, s.w, s.h);
  const mask = riverMask(s);
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const i = at(s, x, y);
      const kind = cropAt(x, y);
      plotPath(c, x, y, s.w, s.h);
      const wet = mask[i]!;
      const lake = s.land[i] === LAKE;
      const silt = s.land[i] === SILT;
      c.fillStyle = wet || lake ? pal.sand : silt ? pal.silt : pal.crops[kind];
      c.fill();
      c.strokeStyle = 'rgba(27,23,48,.34)';
      c.lineWidth = 0.03;
      c.stroke();
      if (silt) {
        c.strokeStyle = pal.siltMark;
        c.lineWidth = 0.026;
        c.lineCap = 'round';
        c.beginPath();
        for (let j = 0; j < 3; j++) {
          c.moveTo(x + 0.14, y + 0.26 + j * 0.24);
          c.bezierCurveTo(x + 0.35, y + 0.16 + j * 0.24, x + 0.6, y + 0.36 + j * 0.24, x + 0.86, y + 0.26 + j * 0.24);
        }
        c.stroke();
        if (s.age[i]! >= 1) { // seedlings after one dry season
          c.strokeStyle = '#4f9a3a';
          c.lineWidth = 0.03;
          c.beginPath();
          for (let k = 0; k < 4; k++) {
            const px = x + 0.26 + (k % 2) * 0.46;
            const py = y + 0.44 + Math.floor(k / 2) * 0.34;
            c.moveTo(px - 0.05, py - 0.1); c.lineTo(px, py); c.lineTo(px + 0.05, py - 0.1);
          }
          c.stroke();
        }
      } else if (!wet && !lake) crops(c, x, y, kind, pal.cropMarks[kind]);
    }
  }
  paintLakes(c, s, pal);
}

/** Lakes are the old river, so they are drawn as one joined shape. */
function paintLakes(c: Ctx, s: State, pal: Palette): void {
  const is = (x: number, y: number) => x >= 0 && y >= 0 && x < s.w && y < s.h && s.land[at(s, x, y)] === LAKE;
  const shape = new Path2D();
  let any = false;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    if (!is(x, y)) continue;
    any = true;
    shape.moveTo(x + 0.5, y + 0.5);
    shape.lineTo(x + 0.501, y + 0.5);
    if (is(x + 1, y)) { shape.moveTo(x + 0.5, y + 0.5); shape.lineTo(x + 1.5, y + 0.5); }
    if (is(x, y + 1)) { shape.moveTo(x + 0.5, y + 0.5); shape.lineTo(x + 0.5, y + 1.5); }
    if (is(x + 1, y) && is(x, y + 1) && is(x + 1, y + 1)) { shape.moveTo(x + 0.5, y + 0.5); shape.lineTo(x + 1.5, y + 1.5); }
  }
  if (!any) return;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = '#1b1730';
  c.lineWidth = 0.76;
  c.stroke(shape);
  c.strokeStyle = pal.lake;
  c.lineWidth = 0.68;
  c.stroke(shape);
  c.strokeStyle = 'rgba(255,255,255,.55)';
  c.lineWidth = 0.028;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    if (!is(x, y)) continue;
    c.beginPath();
    c.arc(x + 0.36, y + 0.42, 0.09, 0.2, Math.PI - 0.2);
    c.moveTo(x + 0.72, y + 0.62);
    c.arc(x + 0.63, y + 0.6, 0.09, 0.2, Math.PI - 0.2);
    c.stroke();
    if (hash2(x, y, 21) > 0.35) { // water lily
      const px = x + 0.3 + hash2(x, y, 22) * 0.4;
      const py = y + 0.34 + hash2(x, y, 23) * 0.34;
      c.fillStyle = '#58b368';
      c.beginPath();
      c.ellipse(px, py + 0.05, 0.11, 0.05, 0, 0, 7);
      c.fill();
      c.fillStyle = '#ff8fb8';
      for (const a of [-0.8, -0.3, 0.3, 0.8]) {
        c.beginPath();
        c.ellipse(px + a * 0.07, py - 0.01, 0.026, 0.062, a, 0, 7);
        c.fill();
      }
    }
  }
}
