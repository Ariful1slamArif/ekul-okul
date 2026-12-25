/**
 * Every picture in the game is drawn here with plain shapes, in a unit square:
 * (0,0) is the top left of a plot and (1,1) the bottom right.
 */
import { INK, PAPER } from './palette.ts';

type Ctx = CanvasRenderingContext2D;

const OUT = 0.035;

function poly(c: Ctx, pts: number[], fill: string, line = OUT): void {
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.strokeStyle = INK;
    c.lineWidth = line;
    c.stroke();
  }
}

function strokeLine(c: Ctx, pts: number[], color: string, w: number): void {
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}

const round = (c: Ctx) => {
  c.lineJoin = 'round';
  c.lineCap = 'round';
};

function banana(c: Ctx, x: number, y: number, s: number): void {
  strokeLine(c, [x, y, x + 0.01 * s, y - 0.2 * s], '#7a8a34', 0.05 * s);
  for (const [dx, dy, a] of [[-0.17, -0.27, -0.5], [0.15, -0.3, 0.45], [-0.04, -0.4, -0.05], [0.2, -0.17, 0.9], [-0.2, -0.14, -0.95]] as const) {
    c.save();
    c.translate(x + (dx * s) / 2, y - 0.2 * s + ((dy + 0.2) * s) / 1.4);
    c.rotate(a);
    c.beginPath();
    c.ellipse(0, 0, 0.045 * s, 0.15 * s, 0, 0, 7);
    c.fillStyle = '#3f9a45';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 0.018;
    c.stroke();
    c.restore();
  }
}

export function drawHouse(c: Ctx, roof: string, variant: number): void {
  round(c);
  // yard
  c.beginPath();
  c.ellipse(0.5, 0.8, 0.44, 0.12, 0, 0, 7);
  c.fillStyle = '#e8c98a';
  c.fill();
  banana(c, variant % 2 ? 0.12 : 0.9, 0.8, 0.95);
  // wall
  poly(c, [0.2, 0.5, 0.82, 0.5, 0.8, 0.82, 0.22, 0.82], '#f6dfae');
  // woven wall marks
  c.globalAlpha = 0.45;
  for (let i = 0; i < 5; i++) strokeLine(c, [0.25 + i * 0.12, 0.57, 0.25 + i * 0.12, 0.79], '#b98a4a', 0.014);
  c.globalAlpha = 1;
  poly(c, [0.44, 0.58, 0.58, 0.58, 0.58, 0.82, 0.44, 0.82], '#7a3b22', 0.025);
  // tin roof with a ridge and folds
  poly(c, [0.3, 0.22, 0.72, 0.22, 0.95, 0.54, 0.07, 0.54], roof);
  c.globalAlpha = 0.5;
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    strokeLine(c, [0.32 + t * 0.38, 0.25, 0.14 + t * 0.74, 0.51], PAPER, 0.016);
  }
  c.globalAlpha = 1;
  strokeLine(c, [0.3, 0.22, 0.72, 0.22], INK, 0.05);
}

export function drawSchool(c: Ctx): void {
  round(c);
  strokeLine(c, [0.82, 0.84, 0.82, 0.06], INK, 0.03);
  poly(c, [0.82, 0.07, 0.99, 0.07, 0.99, 0.2, 0.82, 0.2], '#0f6e4a', 0.018);
  c.beginPath();
  c.arc(0.9, 0.135, 0.04, 0, 7);
  c.fillStyle = '#e02a34';
  c.fill();
  poly(c, [0.06, 0.42, 0.76, 0.42, 0.76, 0.86, 0.06, 0.86], '#c8492f');
  for (let i = 0; i < 4; i++) poly(c, [0.11 + i * 0.165, 0.52, 0.2 + i * 0.165, 0.52, 0.2 + i * 0.165, 0.66, 0.11 + i * 0.165, 0.66], '#ffe9b0', 0.018);
  poly(c, [0.35, 0.68, 0.48, 0.68, 0.48, 0.86, 0.35, 0.86], '#2a5f9e', 0.02);
  poly(c, [0.02, 0.42, 0.8, 0.42, 0.72, 0.26, 0.1, 0.26], '#fff2d0');
  strokeLine(c, [0.14, 0.34, 0.68, 0.34], '#c8492f', 0.03);
}

export function drawBanyan(c: Ctx): void {
  round(c);
  for (const [x, w] of [[0.34, 0.035], [0.42, 0.05], [0.5, 0.11], [0.6, 0.05], [0.68, 0.035]] as const) {
    strokeLine(c, [x, 0.5, x + (x - 0.5) * 0.25, 0.9], INK, w + 0.04);
    strokeLine(c, [x, 0.5, x + (x - 0.5) * 0.25, 0.89], '#8a5a34', w);
  }
  c.beginPath();
  for (const [x, y, r] of [[0.28, 0.42, 0.2], [0.72, 0.42, 0.2], [0.4, 0.26, 0.2], [0.62, 0.26, 0.2], [0.5, 0.42, 0.22]] as const) {
    c.moveTo(x + r, y);
    c.arc(x, y, r, 0, 7);
  }
  c.strokeStyle = INK;
  c.lineWidth = 0.07;
  c.stroke();
  c.fillStyle = '#1f7a43';
  c.fill();
  for (const [x, y] of [[0.24, 0.36], [0.4, 0.2], [0.6, 0.2], [0.76, 0.36], [0.5, 0.36], [0.35, 0.48], [0.66, 0.48]] as const) {
    c.beginPath();
    c.arc(x, y, 0.055, 0, 7);
    c.fillStyle = '#5cb35a';
    c.fill();
  }
}

export function drawGhat(c: Ctx): void {
  round(c);
  for (let i = 0; i < 3; i++) poly(c, [0.1 - i * 0.03, 0.78 + i * 0.06, 0.9 + i * 0.03, 0.78 + i * 0.06, 0.9 + i * 0.03, 0.84 + i * 0.06, 0.1 - i * 0.03, 0.84 + i * 0.06], '#e9dcc0', 0.02);
  strokeLine(c, [0.16, 0.42, 0.16, 0.78], INK, 0.045);
  strokeLine(c, [0.84, 0.42, 0.84, 0.78], INK, 0.045);
  poly(c, [0.24, 0.6, 0.76, 0.6, 0.76, 0.78, 0.24, 0.78], '#a9632d', 0.025);
  for (const [x, col] of [[0.33, '#f29a1f'], [0.45, '#d8322f'], [0.57, '#6cae3e'], [0.68, '#f29a1f']] as const) {
    c.beginPath();
    c.arc(x, 0.58, 0.055, 0, 7);
    c.fillStyle = col;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 0.016;
    c.stroke();
  }
  // striped awning
  const cols = ['#d8322f', PAPER, '#d8322f', PAPER, '#d8322f', PAPER];
  for (let i = 0; i < 6; i++) poly(c, [0.16 + i * 0.113, 0.2, 0.273 + i * 0.113, 0.2, 0.2 + (i + 1) * 0.135 - 0.105, 0.46, 0.2 + i * 0.135 - 0.105, 0.46], cols[i]!, 0.018);
  strokeLine(c, [0.16, 0.2, 0.84, 0.2], INK, 0.05);
}

/** Bamboo screen seen from the front; `rows` is how many hands went into it. */
export function drawBamboo(c: Ctx, rows: number): void {
  round(c);
  const h = 0.26;
  for (let r = rows - 1; r >= 0; r--) {
    const oy = 0.5 - r * 0.15 + (rows - 1) * 0.07;
    for (let i = 0; i < 7; i++) {
      const x = 0.14 + i * 0.12;
      const lift = (i % 2) * 0.035;
      strokeLine(c, [x, oy + h / 2, x, oy - h / 2 - lift], INK, 0.085);
      strokeLine(c, [x, oy + h / 2, x, oy - h / 2 - lift], i % 2 ? '#d9b34a' : '#efcf6a', 0.055);
      strokeLine(c, [x - 0.022, oy - 0.02 - lift, x + 0.022, oy - 0.02 - lift], '#8e6a1e', 0.018);
    }
    strokeLine(c, [0.08, oy + 0.03, 0.92, oy + 0.03], INK, 0.06);
    strokeLine(c, [0.08, oy + 0.03, 0.92, oy + 0.03], '#a4702a', 0.03);
  }
}

export function drawGrass(c: Ctx, rooted: boolean): void {
  round(c);
  const n = rooted ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const x = rooted ? 0.16 + i * 0.17 : 0.28 + i * 0.22;
    const y = 0.72 + (i % 2) * 0.1;
    const h = rooted ? 0.44 : 0.22;
    for (const a of [-0.55, -0.28, 0, 0.28, 0.55]) {
      const tx = x + Math.sin(a) * h * 0.8;
      const ty = y - Math.cos(a) * h;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.sin(a) * h * 0.2, y - h * 0.7, tx, ty);
      c.strokeStyle = INK;
      c.lineWidth = 0.05;
      c.stroke();
      c.strokeStyle = a === 0 ? '#c6e36b' : '#5fb44a';
      c.lineWidth = 0.028;
      c.stroke();
    }
    if (rooted) for (const a of [-0.3, 0, 0.3]) strokeLine(c, [x, y, x + a * 0.2, y + 0.13], '#7a5530', 0.018);
  }
}

export function drawSpade(c: Ctx): void {
  round(c);
  strokeLine(c, [0.68, 0.16, 0.42, 0.62], INK, 0.12);
  strokeLine(c, [0.68, 0.16, 0.42, 0.62], '#c98a3e', 0.07);
  poly(c, [0.3, 0.5, 0.56, 0.64, 0.4, 0.9, 0.2, 0.8], '#b9c7d2', 0.04);
}

export function drawBoat(c: Ctx): void {
  round(c);
  // unit boat points to the right and is centred on 0,0
  c.beginPath();
  c.moveTo(-0.46, -0.06);
  c.quadraticCurveTo(0, 0.3, 0.46, -0.06);
  c.quadraticCurveTo(0, 0.1, -0.46, -0.06);
  c.fillStyle = '#6b3b1f';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 0.035;
  c.stroke();
  c.beginPath();
  c.moveTo(-0.24, 0.02);
  c.quadraticCurveTo(-0.05, -0.26, 0.14, 0.03);
  c.closePath();
  c.fillStyle = '#e8b84a';
  c.fill();
  c.stroke();
  strokeLine(c, [-0.12, -0.08, -0.1, 0.03], '#a87420', 0.02);
  strokeLine(c, [0.0, -0.1, 0.02, 0.03], '#a87420', 0.02);
}

export function drawFish(c: Ctx, color: string): void {
  round(c);
  c.beginPath();
  c.moveTo(-0.2, 0);
  c.quadraticCurveTo(0, -0.16, 0.22, 0);
  c.quadraticCurveTo(0, 0.16, -0.2, 0);
  c.lineTo(-0.32, -0.1);
  c.lineTo(-0.3, 0.1);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 0.022;
  c.stroke();
  c.beginPath();
  c.arc(0.12, -0.02, 0.018, 0, 7);
  c.fillStyle = INK;
  c.fill();
}

export function drawLantern(c: Ctx): void {
  round(c);
  c.beginPath();
  c.arc(0.5, 0.2, 0.13, Math.PI, 0);
  c.strokeStyle = INK;
  c.lineWidth = 0.05;
  c.stroke();
  c.beginPath();
  c.arc(0.5, 0.52, 0.42, 0, 7);
  c.fillStyle = 'rgba(255,207,63,.35)';
  c.fill();
  poly(c, [0.36, 0.2, 0.64, 0.2, 0.7, 0.3, 0.3, 0.3], '#b9252f');
  poly(c, [0.34, 0.3, 0.66, 0.3, 0.72, 0.72, 0.28, 0.72], '#fff3c4');
  c.beginPath();
  c.moveTo(0.5, 0.4);
  c.quadraticCurveTo(0.62, 0.54, 0.5, 0.67);
  c.quadraticCurveTo(0.38, 0.54, 0.5, 0.4);
  c.fillStyle = '#f08a1c';
  c.fill();
  poly(c, [0.26, 0.72, 0.74, 0.72, 0.78, 0.9, 0.22, 0.9], '#b9252f');
}

export function drawHand(c: Ctx): void {
  round(c);
  c.beginPath();
  for (const [x, y] of [[0.3, 0.2], [0.44, 0.12], [0.58, 0.14], [0.71, 0.24]] as const) {
    c.moveTo(x, 0.6);
    c.lineTo(x, y);
  }
  c.moveTo(0.3, 0.68);
  c.lineTo(0.14, 0.5);
  for (const [w, col] of [[0.17, INK], [0.11, '#c98a56']] as const) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(0.3 - w / 2, 0.42 - w / 4, 0.41 + w, 0.4 + w / 2, 0.16);
    c.fill();
    c.beginPath();
    for (const [x, y] of [[0.3, 0.2], [0.44, 0.12], [0.58, 0.14], [0.71, 0.24]] as const) {
      c.moveTo(x, 0.6);
      c.lineTo(x, y);
    }
    c.moveTo(0.3, 0.68);
    c.lineTo(0.14, 0.5);
  }
  c.strokeStyle = '#c98a56';
  c.lineWidth = 0.11;
  c.stroke();
}

/** Small round picture used on buttons and in lists. */
export type IconId = 'lantern' | 'hand' | 'bamboo' | 'grass' | 'dig' | 'house' | 'school' | 'ghat' | 'fish' | 'boat' | 'banyan';

export function drawIcon(c: Ctx, id: IconId): void {
  if (id === 'bamboo') drawBamboo(c, 2);
  else if (id === 'grass') drawGrass(c, true);
  else if (id === 'dig') drawSpade(c);
  else if (id === 'house') drawHouse(c, '#e23b34', 0);
  else if (id === 'school') drawSchool(c);
  else if (id === 'ghat') drawGhat(c);
  else if (id === 'banyan') drawBanyan(c);
  else if (id === 'lantern') drawLantern(c);
  else if (id === 'hand') drawHand(c);
  else {
    c.translate(0.5, 0.5);
    if (id === 'fish') {
      c.scale(1.4, 1.4);
      drawFish(c, '#f4a62a');
    } else drawBoat(c);
  }
}

const cache = new Map<string, HTMLCanvasElement>();

/** Draws once per size, then reuses the picture. */
export function sprite(key: string, px: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  const k = key + '@' + px;
  let cv = cache.get(k);
  if (!cv) {
    if (cache.size > 160) cache.clear();
    cv = document.createElement('canvas');
    cv.width = cv.height = Math.max(1, Math.ceil(px * 1.2));
    const c = cv.getContext('2d')!;
    c.scale(px, px);
    c.translate(0.1, 0.1);
    paint(c);
    cache.set(k, cv);
  }
  return cv;
}

const urls = new Map<string, string>();

export function iconUrl(id: IconId, px = 96): string {
  const key = id + px;
  const old = urls.get(key);
  if (old) return old;
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const c = cv.getContext('2d')!;
  c.scale(px, px);
  drawIcon(c, id);
  const url = cv.toDataURL('image/png');
  urls.set(key, url);
  return url;
}
