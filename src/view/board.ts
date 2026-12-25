/** Draws the board and plays the flood. Knows nothing about menus, goals or saving. */
import { computeHits, flood } from '../core/rules.ts';
import type { FloodReport, Hit, House, State } from '../core/rules.ts';
import type { Cell, River } from '../core/river.ts';
import { hash2, lerpRiver, linePath, pointAt, riverLine } from './geometry.ts';
import type { Line } from './geometry.ts';
import { paintGround } from './ground.ts';
import { DANGER, GOLD, INK, PALETTES, PAPER, ROOFS, SAFE } from './palette.ts';
import type { Palette } from './palette.ts';
import { drawBamboo, drawBanyan, drawBoat, drawFish, drawGhat, drawGrass, drawHouse, drawSchool, sprite } from './sprites.ts';

export type FxSound = 'rain' | 'rainEnd' | 'hold' | 'break' | 'splash' | 'cut' | 'lost' | 'rice' | 'silt' | 'thunder';

export interface ViewOptions {
  /** full-bleed background without frame, markers or numbers */
  poster?: boolean;
  onSound?: (s: FxSound, n?: number) => void;
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; spin: number; g: number }
interface Float { x: number; y: number; text: string; t: number; color: string }
interface Tween { t: number; dur: number; fn: (k: number) => void; done: () => void }

const DAY = 1;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

export class BoardView {
  readonly root: HTMLDivElement;
  private groundA: HTMLCanvasElement;
  private groundB: HTMLCanvasElement;
  private frame: HTMLCanvasElement;
  /** river body and flood marks; painted once per change, not per frame */
  private bed: HTMLCanvasElement;
  private live: HTMLCanvasElement;
  private c: CanvasRenderingContext2D;
  private pal: Palette = PALETTES[0]!;
  private opt: ViewOptions;
  private dpr = 1;
  /** plot size and board origin, both in device pixels */
  private cell = 40;
  private ox = 0;
  private oy = 0;
  private state!: State;
  private hits: Hit[] = [];
  private preview: FloodReport | null = null;
  private line!: Line;
  private river: Path2D = new Path2D();
  private flowA: Path2D = new Path2D();
  private flowB: Path2D = new Path2D();
  private ghost: Path2D | null = null;
  private lossPath: Path2D | null = null;
  private lossStripes: Path2D | null = null;
  private gainPath: Path2D | null = null;
  private gainDots: Path2D | null = null;
  private targets: Cell[] = [];
  private targetSet = new Set<number>();
  private selected = -1;
  private drag: { id: number; x: number; y: number; over: Cell | null } | null = null;
  private cursor: Cell | null = null;
  private pointer: { x: number; y: number; kind: 'tap' | 'drag'; tx: number; ty: number } | null = null;
  private tweens: Tween[] = [];
  private particles: Particle[] = [];
  private floats: Float[] = [];
  private raf = 0;
  private last = 0;
  private time = 0;
  private lastDraw = 0;
  private busyUntil = 0;
  private flooding = false;
  private swell = 0;
  private dark = 0;
  private rain = 0;
  private shakeHits = 0;
  private sinking: { h: House; t: number; line: Line; at: number }[] = [];
  private houseAnim = new Map<number, { fx: number; fy: number; t: number }>();
  private boat = { t: -0.4, v: 0.035 };
  speed = 1;
  calm = false;
  hiddenThings = new Set<number>();
  /** rolling average of frame time, in ms */
  frameMs = 16;
  private slow = 0;
  /** shared by all boards, so a slow phone is noticed once and not again on every level */
  private static maxDpr = 2;
  private ro: ResizeObserver;

  constructor(parent: HTMLElement, opt: ViewOptions = {}) {
    this.opt = opt;
    this.root = document.createElement('div');
    this.root.className = 'board' + (opt.poster ? ' poster' : '');
    const mk = (cls: string) => {
      const cv = document.createElement('canvas');
      cv.className = cls;
      cv.setAttribute('aria-hidden', 'true');
      this.root.append(cv);
      return cv;
    };
    this.frame = mk('frame');
    this.groundA = mk('ground');
    this.groundB = mk('ground');
    this.groundB.style.opacity = '0';
    this.bed = mk('ground');
    this.live = mk('live');
    this.c = this.live.getContext('2d')!;
    parent.append(this.root);
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(this.root);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro.disconnect();
    for (const t of this.tweens) t.done();
    this.tweens = [];
    this.root.remove();
  }

  start(): void {
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.tick(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  get running(): boolean { return this.raf !== 0; }
  get isFlooding(): boolean { return this.flooding; }

  setPalette(chapter: number): void {
    this.pal = PALETTES[(chapter - 1 + PALETTES.length) % PALETTES.length]!;
    if (this.state) {
      this.paintFrame();
      paintGround(this.groundA, this.state, this.cell, this.pal);
    }
    this.wake();
  }

  get palette(): Palette { return this.pal; }

  /** Shows a new state at once. Houses that moved slide to their new plot. */
  setState(s: State, animate = true): void {
    const old = this.state as State | undefined;
    if (!this.flooding) this.floats = [];
    if (old && animate && !this.calm) {
      for (const h of s.houses) {
        const o = old.houses.find((q) => q.id === h.id);
        if (o && !h.lost && (o.x !== h.x || o.y !== h.y)) this.houseAnim.set(h.id, { fx: o.x, fy: o.y, t: 0 });
      }
    }
    const landChanged = !old || old.land !== s.land && old.land.join('') !== s.land.join('') || old.river.xs.join() !== s.river.xs.join() || old.river.ys.join() !== s.river.ys.join();
    this.state = s;
    if (landChanged) {
      paintGround(this.groundA, s, this.cell, this.pal);
      this.setRiver(s.river);
    }
    this.hits = computeHits(s);
    this.setPreview(this.opt.poster ? null : flood(s).report);
    this.wake();
  }

  setSelection(id: number, targets: Cell[]): void {
    this.selected = id;
    this.targets = targets;
    this.targetSet = new Set(targets.map((t) => t.y * this.state.w + t.x));
    this.wake();
  }

  setDrag(d: { id: number; x: number; y: number } | null): void {
    if (!d) this.drag = null;
    else {
      const cx = Math.floor(d.x);
      const cy = Math.floor(d.y);
      const over = this.targetSet.has(cy * this.state.w + cx) && cx >= 0 && cx < this.state.w ? { x: cx, y: cy } : null;
      this.drag = { ...d, over };
    }
    this.wake();
  }

  setCursor(c: Cell | null): void {
    this.cursor = c;
    this.wake();
  }

  /** Teaching hand: taps a spot or drags from one spot to another. */
  setPointer(p: BoardView['pointer']): void {
    this.pointer = p;
    this.wake();
  }

  /** Client pixels to plot units (fractions kept). */
  toBoard(clientX: number, clientY: number): { x: number; y: number } {
    const r = this.live.getBoundingClientRect();
    const k = this.live.width / (r.width || 1);
    return { x: ((clientX - r.left) * k - this.ox) / this.cell, y: ((clientY - r.top) * k - this.oy) / this.cell };
  }

  /** Middle of a plot in client pixels. Used by the keyboard cursor and by tests. */
  toClient(x: number, y: number): { x: number; y: number } {
    const r = this.live.getBoundingClientRect();
    const k = r.width / (this.live.width || 1);
    return { x: r.left + (this.ox + (x + 0.5) * this.cell) * k, y: r.top + (this.oy + (y + 0.5) * this.cell) * k };
  }

  wake(): void {
    this.busyUntil = this.time + 1.2;
  }

  // -------------------------------------------------------------- layout

  layout(): void {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    if (!w || !h || !this.state) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, BoardView.maxDpr);
    const W = Math.round(w * this.dpr);
    const H = Math.round(h * this.dpr);
    const s = this.state;
    if (this.opt.poster) {
      this.cell = Math.ceil(Math.max(W / (s.w - 0.6), H / (s.h - 0.6)));
      this.ox = Math.round((W - this.cell * s.w) / 2);
      this.oy = Math.round((H - this.cell * s.h) / 2);
    } else {
      const band = Math.round(Math.max(8, Math.min(16, w * 0.026)) * this.dpr);
      this.cell = Math.floor(Math.min((W - band * 2) / s.w, (H - band * 2) / s.h));
      this.ox = Math.round((W - this.cell * s.w) / 2);
      this.oy = Math.round((H - this.cell * s.h) / 2);
    }
    for (const cv of [this.live, this.frame]) {
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
    }
    for (const g of [this.groundA, this.groundB, this.bed]) {
      g.style.left = this.ox / this.dpr + 'px';
      g.style.top = this.oy / this.dpr + 'px';
      g.style.width = (this.cell * s.w) / this.dpr + 'px';
      g.style.height = (this.cell * s.h) / this.dpr + 'px';
    }
    this.paintFrame();
    paintGround(this.groundA, s, this.cell, this.pal);
    this.setRiver(s.river);
    this.setPreview(this.preview);
    this.draw();
    this.wake();
  }

  private paintFrame(): void {
    const cv = this.frame;
    const c = cv.getContext('2d')!;
    c.clearRect(0, 0, cv.width, cv.height);
    if (this.opt.poster || !this.state) return;
    const bw = this.cell * this.state.w;
    const bh = this.cell * this.state.h;
    const band = Math.max(8, Math.min(16, (cv.width / this.dpr) * 0.026)) * this.dpr;
    const x = this.ox - band;
    const y = this.oy - band;
    c.fillStyle = INK;
    c.beginPath();
    c.roundRect(x - 2 * this.dpr, y - 2 * this.dpr, bw + band * 2 + 4 * this.dpr, bh + band * 2 + 4 * this.dpr, band * 0.55);
    c.fill();
    c.fillStyle = this.pal.frame;
    c.beginPath();
    c.roundRect(x, y, bw + band * 2, bh + band * 2, band * 0.45);
    c.fill();
    // a row of petals all the way round
    c.fillStyle = this.pal.frameMark;
    const petal = (px: number, py: number, a: number) => {
      c.save();
      c.translate(px, py);
      c.rotate(a);
      c.beginPath();
      c.moveTo(-band * 0.42, band * 0.3);
      c.quadraticCurveTo(0, -band * 0.62, band * 0.42, band * 0.3);
      c.closePath();
      c.fill();
      c.restore();
    };
    const run = (len: number, put: (t: number) => void) => {
      const n = Math.round(len / (band * 1.15));
      for (let i = 0; i < n; i++) put(((i + 0.5) / n) * len);
    };
    run(bw, (t) => { petal(this.ox + t, y + band / 2, 0); petal(this.ox + t, this.oy + bh + band / 2, Math.PI); });
    run(bh, (t) => { petal(x + band / 2, this.oy + t, -Math.PI / 2); petal(this.ox + bw + band / 2, this.oy + t, Math.PI / 2); });
    c.fillStyle = INK;
    c.fillRect(this.ox - 2 * this.dpr, this.oy - 2 * this.dpr, bw + 4 * this.dpr, bh + 4 * this.dpr);
  }

  private setRiver(r: River): void {
    this.line = riverLine(r, this.state.h);
    this.river = linePath(this.line, this.cell);
    this.flowA = linePath(this.line, this.cell, -0.17);
    this.flowB = linePath(this.line, this.cell, 0.17);
    if (!this.flooding) this.paintBed();
  }

  private setPreview(r: FloodReport | null): void {
    this.preview = r;
    this.ghost = this.lossPath = this.lossStripes = this.gainPath = this.gainDots = null;
    if (r) this.buildMarks(r);
    this.paintBed();
  }

  private buildMarks(r: FloodReport): void {
    const u = this.cell;
    if (JSON.stringify(r.to) !== JSON.stringify(r.from)) this.ghost = linePath(riverLine(r.to, this.state.h), u);
    if (r.eroded.length) {
      const area = new Path2D();
      const st = new Path2D();
      for (const { x, y } of r.eroded) {
        area.rect(x * u, y * u, u, u);
        for (let k = 0; k < 8; k++) { // parallel stripes that line up across plots
          const a = (k / 4) * u;
          const x0 = Math.max(0, a - u), y0 = Math.min(u, a);
          const x1 = Math.min(u, a), y1 = Math.max(0, a - u);
          if (x1 <= x0) continue;
          st.moveTo(x * u + x0, y * u + y0);
          st.lineTo(x * u + x1, y * u + y1);
        }
      }
      this.lossPath = area;
      this.lossStripes = st;
    }
    const gain = [...r.silt, ...r.lake];
    if (gain.length) {
      const area = new Path2D();
      const dots = new Path2D();
      for (const { x, y } of gain) {
        area.rect(x * u, y * u, u, u);
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
          const px = (x + 0.2 + i * 0.3) * u;
          const py = (y + 0.2 + j * 0.3) * u;
          dots.moveTo(px + u * 0.06, py);
          dots.arc(px, py, u * 0.06, 0, 7);
        }
      }
      this.gainPath = area;
      this.gainDots = dots;
    }
  }

  // -------------------------------------------------------------- the flood

  private tween(dur: number, fn: (k: number) => void): Promise<void> {
    return new Promise((done) => {
      if (this.calm) dur = Math.min(dur, 0.25);
      this.tweens.push({ t: 0, dur, fn, done });
    });
  }

  private sound(s: FxSound, n?: number): void {
    this.opt.onSound?.(s, n);
  }

  /** Plays one monsoon from the state on show to `after`. */
  async playFlood(after: State, r: FloodReport): Promise<void> {
    if (this.flooding) return;
    this.flooding = true;
    this.setSelection(-1, []);
    this.setPointer(null);
    this.setPreview(null);
    this.draw(); // the river is on this layer from now on, in the same frame
    const before = this.state;
    const hits = this.hits;
    try {
      this.sound('rain');
      if (r.big) this.sound('thunder');
      await this.tween(0.55, (k) => { this.dark = k; this.rain = k; this.swell = easeInOut(k); });

      const held = hits.filter((h) => h.held && !h.edge && h.hold > 0);
      if (held.length) {
        this.sound('hold', held.length);
        for (const h of held) this.burst((h.x + 0.5 - h.dx * 0.5), (h.y + 0.5 - h.dy * 0.5), 10, '#ffffff', 2.2);
        await this.tween(0.4, (k) => { this.shakeHits = 1 - k; });
        this.shakeHits = 0;
      }

      const movedState: State = { ...after };
      paintGround(this.groundB, movedState, this.cell, this.pal);
      this.groundB.style.opacity = '0';
      const lost = r.lostHouses.map((id) => before.houses.find((h) => h.id === id)!);
      if (r.eroded.length) this.sound('break', r.eroded.length);
      let nextCrumb = 0;
      const lostAt = new Set<number>();
      this.hits = [];
      await this.tween(1.25, (k) => {
        const e = easeInOut(k);
        this.setRiver(lerpRiver(r.from, r.moved, e));
        this.groundB.style.opacity = String(Math.min(1, e * 1.1));
        while (nextCrumb < r.eroded.length && nextCrumb / r.eroded.length < k) {
          const p = r.eroded[nextCrumb++]!;
          this.burst(p.x + 0.5, p.y + 0.5, 7, hash2(p.x, p.y) > 0.5 ? '#8a5a2e' : '#c99a55', 1.6);
        }
        for (const h of lost) {
          if (k > 0.45 && !lostAt.has(h.id)) {
            lostAt.add(h.id);
            this.hiddenThings.add(h.id);
            this.sinking.push({ h, t: 0, line: this.line, at: 0 });
            this.burst(h.x + 0.5, h.y + 0.6, 14, '#cfe5ff', 2.6);
            this.sound('lost');
          }
        }
      });

      const same = JSON.stringify(r.moved) === JSON.stringify(r.to);
      if (!same) {
        if (r.cuts.length) {
          this.sound('cut');
          for (const cut of r.cuts) this.burst(cut.at.x + 0.5, cut.at.y + 1, 22, '#ffffff', 3);
        }
        this.setRiver(r.to);
        await this.tween(0.45, (k) => { this.swell = 1 + 0.25 * Math.sin(k * Math.PI); });
      }
      this.state = after;
      this.hiddenThings.clear();
      [this.groundA, this.groundB] = [this.groundB, this.groundA];
      this.groundA.style.opacity = '1';
      this.groundB.style.opacity = '0';
      this.root.insertBefore(this.groundB, this.groundA);

      this.sound('rainEnd');
      await this.tween(0.5, (k) => { this.dark = 1 - k; this.rain = 1 - k; this.swell = 1 - k; });

      let i = 0;
      for (const line of r.harvest) {
        if (this.opt.poster) break;
        this.floats.push({ x: line.x + 0.5, y: line.y + 0.25, text: '+' + line.total, t: -i * 0.09, color: line.total > 1 ? GOLD : PAPER });
        if (line.silt || line.lake) this.burst(line.x + 0.5, line.y + 0.5, 6, GOLD, 1.4);
        const n = i++;
        void this.tween(0.01 + n * 0.09, () => undefined).then(() => this.sound('rice', n));
      }
      if (i) await this.tween(0.35 + i * 0.09, () => undefined);
    } finally {
      this.dark = this.rain = this.swell = this.shakeHits = 0;
      this.hiddenThings.clear();
      this.flooding = false;
    }
    this.hits = computeHits(after);
    this.setPreview(this.opt.poster ? null : flood(after).report);
    this.setRiver(after.river);
    if (Math.min(window.devicePixelRatio || 1, BoardView.maxDpr) !== this.dpr) this.layout();
    this.wake();
  }

  burst(x: number, y: number, n: number, color: string, power: number): void {
    if (this.calm || this.particles.length > 220) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.4 + Math.random()) * power * 0.7;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.5, life: 0, max: 0.4 + Math.random() * 0.5, size: 0.04 + Math.random() * 0.07, color, spin: Math.random() * 6, g: 4.5 });
    }
  }

  celebrate(): void {
    if (this.calm) return;
    const cols = [GOLD, '#e23b34', '#2f7fd0', '#28a06a', PAPER, '#e56aa0'];
    for (let i = 0; i < 90; i++) {
      this.particles.push({ x: Math.random() * this.state.w, y: -0.5 - Math.random() * 3, vx: (Math.random() - 0.5) * 1.2, vy: 1 + Math.random() * 2, life: 0, max: 2.4 + Math.random(), size: 0.06 + Math.random() * 0.08, color: cols[i % cols.length]!, spin: Math.random() * 9, g: 0.6 });
    }
    this.wake();
  }

  // -------------------------------------------------------------- frame loop

  private tick(now: number): void {
    const real = now - this.last;
    this.last = now;
    const raw = Math.min(0.05, real / 1000);
    this.time += raw;
    const active = this.flooding || this.tweens.length > 0 || this.particles.length > 0 || this.floats.length > 0 || this.sinking.length > 0 || this.houseAnim.size > 0 || this.drag !== null || this.time < this.busyUntil;
    // when nothing is happening the water runs at half rate, and stands still in calm mode
    if (!active) {
      if (this.calm && !this.pointer) return;
      if (now - this.lastDraw < 32) return;
    }
    if (real < 100) {
      this.frameMs += (real - this.frameMs) * 0.05;
      this.adapt(real);
    }
    const dt = Math.min(0.05, (now - this.lastDraw) / 1000);
    this.lastDraw = now;
    this.step(dt * (this.flooding ? this.speed : 1), dt);
    this.draw();
  }

  /** Drops the drawing resolution when a device cannot keep up. */
  private adapt(ms: number): void {
    this.slow = ms > 22 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 24 && this.dpr > 1 && BoardView.maxDpr >= this.dpr) {
      BoardView.maxDpr = Math.max(1, this.dpr - 0.5);
      this.slow = 0;
      if (!this.flooding) this.layout(); // during a flood it waits for the end, so nothing jumps
    }
  }

  private step(dt: number, realDt: number): void {
    for (const t of this.tweens.slice()) {
      t.t += dt;
      const k = Math.min(1, t.t / t.dur);
      t.fn(k);
      if (k >= 1) {
        this.tweens.splice(this.tweens.indexOf(t), 1);
        t.done();
      }
    }
    for (const p of this.particles) {
      p.life += dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (this.particles.length) this.particles = this.particles.filter((p) => p.life < p.max);
    for (const f of this.floats) f.t += realDt;
    if (this.floats.length) this.floats = this.floats.filter((f) => f.t < 1.5);
    for (const s of this.sinking) {
      s.t += dt;
    }
    if (this.sinking.length) this.sinking = this.sinking.filter((s) => s.t < 2.2);
    for (const [id, a] of this.houseAnim) {
      a.t += realDt / 0.26;
      if (a.t >= 1) this.houseAnim.delete(id);
    }
    this.boat.t += this.boat.v * realDt * (this.flooding ? 2.4 : 1);
    if (this.boat.t > 1.5) this.boat.t = -0.5 - Math.random();
  }

  private stamp(key: string, x: number, y: number, size: number, paint: (c: CanvasRenderingContext2D) => void, rot = 0, alpha = 1): void {
    const px = Math.round(this.cell * size);
    const img = sprite(key, px, paint);
    const c = this.c;
    if (rot || alpha !== 1) {
      c.save();
      c.globalAlpha = alpha;
      c.translate(x * this.cell, y * this.cell);
      if (rot) c.rotate(rot);
      c.drawImage(img, -img.width / 2, -img.height / 2);
      c.restore();
    } else {
      c.drawImage(img, Math.round(x * this.cell - img.width / 2), Math.round(y * this.cell - img.height / 2));
    }
  }

  private draw(): void {
    const s = this.state;
    if (!s || !this.line) return;
    const c = this.c;
    const u = this.cell;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.live.width, this.live.height);
    c.translate(this.ox, this.oy);
    c.save();
    c.beginPath();
    c.rect(0, 0, s.w * u, s.h * u);
    c.clip();

    if (this.flooding) this.drawRiverBody(c, u);
    this.drawFlow(c, u);
    this.drawBoatAndFish(u);

    if (this.preview && !this.flooding) {
      if (this.ghost) {
        c.lineCap = 'butt';
        c.setLineDash([u * 0.2, u * 0.16]);
        c.lineDashOffset = -this.time * u * 0.25;
        c.strokeStyle = 'rgba(27,23,48,.75)';
        c.lineWidth = u * 0.13;
        c.stroke(this.ghost);
        c.strokeStyle = PAPER;
        c.lineWidth = u * 0.07;
        c.stroke(this.ghost);
        c.setLineDash([]);
      }
    }

    this.drawTargets(c, u);
    this.drawThings(c, u);
    if (!this.opt.poster) this.drawHits(c, u);
    this.drawSinking(u);
    if (this.drag) this.drawDrag(c, u);
    if (this.cursor) {
      c.strokeStyle = INK;
      c.lineWidth = u * 0.12;
      c.strokeRect(this.cursor.x * u + u * 0.06, this.cursor.y * u + u * 0.06, u * 0.88, u * 0.88);
      c.strokeStyle = PAPER;
      c.lineWidth = u * 0.06;
      c.strokeRect(this.cursor.x * u + u * 0.06, this.cursor.y * u + u * 0.06, u * 0.88, u * 0.88);
    }

    for (const p of this.particles) {
      c.globalAlpha = Math.min(1, 2 * (1 - p.life / p.max));
      c.fillStyle = p.color;
      const z = p.size * u;
      const w = z * Math.abs(Math.cos(p.spin + p.life * 7));
      c.fillRect(p.x * u - w / 2, p.y * u - z / 2, w + 1, z);
    }
    c.globalAlpha = 1;

    if (this.dark > 0) {
      c.fillStyle = `rgba(20,24,66,${0.36 * this.dark * DAY})`;
      c.fillRect(0, 0, s.w * u, s.h * u);
    }
    if (this.rain > 0 && !this.calm) {
      c.strokeStyle = 'rgba(214,232,255,.6)';
      c.lineWidth = u * 0.03;
      c.beginPath();
      const n = Math.round(80 * this.rain);
      for (let i = 0; i < n; i++) {
        const speed = 7 + hash2(i, 3) * 5;
        const y = ((hash2(i, 1) * 12 + this.time * speed) % (s.h + 2)) - 1;
        const x = hash2(i, 2) * (s.w + 2) - y * 0.14;
        c.moveTo(x * u, y * u);
        c.lineTo((x - 0.07) * u, (y + 0.48) * u);
      }
      c.stroke();
    }
    c.restore();

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const f of this.floats) {
      if (f.t < 0) continue;
      const k = Math.min(1, f.t / 1.5);
      const pop = f.t < 0.18 ? 0.6 + (f.t / 0.18) * 0.6 : 1.2 - Math.min(0.2, (f.t - 0.18) * 1.2);
      c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      c.font = `700 ${Math.round(u * 0.52 * pop)}px Atma, sans-serif`;
      c.lineWidth = u * 0.13;
      c.lineJoin = 'round';
      c.strokeStyle = INK;
      const y = (f.y - easeOut(k) * 0.65) * u;
      c.strokeText(f.text, f.x * u, y);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x * u, y);
    }
    c.globalAlpha = 1;
    if (this.pointer) this.drawPointer(c, u);
  }

  private paintBed(): void {
    const s = this.state;
    const u = this.cell;
    const wpx = Math.round(s.w * u);
    const hpx = Math.round(s.h * u);
    if (this.bed.width !== wpx || this.bed.height !== hpx) {
      this.bed.width = wpx;
      this.bed.height = hpx;
    }
    const c = this.bed.getContext('2d')!;
    c.clearRect(0, 0, wpx, hpx);
    if (this.flooding) return; // the river moves then, so the live layer draws it
    // what this flood would take and give
    if (this.gainPath) {
      c.fillStyle = 'rgba(255,210,63,.42)';
      c.fill(this.gainPath);
    }
    if (this.lossPath && this.lossStripes) {
      c.fillStyle = 'rgba(216,35,47,.36)';
      c.fill(this.lossPath);
      c.strokeStyle = 'rgba(200,22,38,.92)';
      c.lineWidth = u * 0.075;
      c.lineCap = 'butt';
      c.stroke(this.lossStripes);
    }
    this.drawRiverBody(c, u);
    if (this.gainDots) {
      c.fillStyle = GOLD;
      c.fill(this.gainDots);
      c.strokeStyle = 'rgba(27,23,48,.55)';
      c.lineWidth = u * 0.018;
      c.stroke(this.gainDots);
    }
  }

  private drawRiverBody(c: CanvasRenderingContext2D, u: number): void {
    const w = 0.7 + 0.16 * this.swell;
    c.lineJoin = 'round';
    c.lineCap = 'butt';
    c.strokeStyle = this.pal.sand;
    c.lineWidth = u * (w + 0.2);
    c.stroke(this.river);
    c.strokeStyle = INK;
    c.lineWidth = u * (w + 0.07);
    c.stroke(this.river);
    c.strokeStyle = this.swell > 0.5 ? this.pal.waterDeep : this.pal.water;
    c.lineWidth = u * w;
    c.stroke(this.river);
    if (this.flooding) return; // one wide stroke less while everything moves
    c.strokeStyle = this.pal.waterDeep;
    c.globalAlpha = 0.55;
    c.lineWidth = u * w * 0.36;
    c.stroke(this.river);
    c.globalAlpha = 1;
  }

  /** White painted wave strokes that travel downstream. */
  private drawFlow(c: CanvasRenderingContext2D, u: number): void {
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.strokeStyle = this.pal.waterLine;
    const t = this.calm ? 0 : this.time * (0.55 + this.swell * 1.6);
    c.lineWidth = u * 0.045;
    c.setLineDash([u * 0.26, u * 0.52]);
    c.lineDashOffset = -t * u;
    c.stroke(this.flowA);
    c.setLineDash([u * 0.18, u * 0.66]);
    c.lineDashOffset = -t * u * 0.92 + u * 0.4;
    c.stroke(this.flowB);
    c.globalAlpha = 0.7;
    c.lineWidth = u * 0.032;
    c.setLineDash([u * 0.12, u * 0.98]);
    c.lineDashOffset = -t * u * 1.12 + u * 0.2;
    c.stroke(this.river);
    c.globalAlpha = 1;
    c.setLineDash([]);
  }

  private drawBoatAndFish(u: number): void {
    const c = this.c;
    if (this.calm) return;
    const b = this.boat.t;
    if (b > 0 && b < 1) {
      const p = pointAt(this.line, b);
      const flip = Math.cos(p.a) < -0.2 ? -1 : 1;
      c.save();
      c.translate(p.x * u, (p.y - 0.05 + Math.sin(this.time * 2.4) * 0.025) * u);
      c.scale(u * 0.72 * flip, u * 0.72);
      c.rotate(Math.sin(this.time * 1.9) * 0.06);
      drawBoat(c);
      c.restore();
    }
    for (let i = 0; i < 2; i++) {
      const cycle = (this.time * 0.05 + i * 0.47) % 1;
      const leap = (this.time * 0.9 + i * 2.3) % 6;
      if (leap > 1) continue;
      const p = pointAt(this.line, 0.12 + cycle * 0.76);
      c.save();
      c.globalAlpha = Math.sin(leap * Math.PI);
      c.translate((p.x + (leap - 0.5) * 0.3) * u, (p.y - Math.sin(leap * Math.PI) * 0.3) * u);
      c.rotate(-0.8 + leap * 1.6);
      c.scale(u * 0.62, u * 0.62);
      drawFish(c, i ? '#f4a62a' : '#dfe8ee');
      c.restore();
    }
  }

  private drawTargets(c: CanvasRenderingContext2D, u: number): void {
    if (!this.targets.length) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
    for (const t of this.targets) {
      const over = this.drag?.over;
      const hot = over && over.x === t.x && over.y === t.y;
      c.fillStyle = hot ? 'rgba(255,247,226,.75)' : `rgba(255,247,226,${0.2 + pulse * 0.16})`;
      c.strokeStyle = hot ? INK : PAPER;
      c.lineWidth = u * (hot ? 0.07 : 0.05);
      c.beginPath();
      c.roundRect((t.x + 0.1) * u, (t.y + 0.1) * u, u * 0.8, u * 0.8, u * 0.16);
      c.fill();
      c.stroke();
    }
  }

  private drawThings(c: CanvasRenderingContext2D, u: number): void {
    const s = this.state;
    for (let i = 0; i < s.grass.length; i++) {
      const g = s.grass[i]!;
      if (g) this.stamp(g === 2 ? 'grass2' : 'grass1', (i % s.w) + 0.5, Math.floor(i / s.w) + 0.48, 0.92, (k) => drawGrass(k, g === 2));
    }
    const list: { y: number; draw: () => void }[] = [];
    for (const f of s.fixed) {
      if (f.lost) continue;
      const paint = f.kind === 'school' ? drawSchool : f.kind === 'banyan' ? drawBanyan : drawGhat;
      list.push({ y: f.y, draw: () => this.stamp(f.kind, f.x + 0.5, f.y + 0.46, 0.96, paint) });
    }
    const doomed = this.flooding ? null : this.preview?.lostHouses;
    for (const h of s.houses) {
      if (h.lost || this.hiddenThings.has(h.id) || this.drag?.id === h.id) continue;
      const a = this.houseAnim.get(h.id);
      const k = a ? easeOut(a.t) : 1;
      const x = a ? a.fx + (h.x - a.fx) * k : h.x;
      const y = (a ? a.fy + (h.y - a.fy) * k : h.y) - (a ? Math.sin(k * Math.PI) * 0.35 : 0);
      const bad = doomed?.includes(h.id);
      const jig = bad && !this.calm ? Math.sin(this.time * 26 + h.id) * 0.018 : 0;
      list.push({
        y: h.y + 0.01,
        draw: () => {
          if (this.selected === h.id) {
            c.strokeStyle = PAPER;
            c.lineWidth = u * 0.07;
            c.beginPath();
            c.ellipse((x + 0.5) * u, (y + 0.78) * u, u * 0.48, u * 0.17, 0, 0, 7);
            c.stroke();
          }
          const roof = ROOFS[h.id % ROOFS.length]!;
          this.stamp('house' + (h.id % ROOFS.length), x + 0.5 + jig, y + 0.46, 0.96, (g) => drawHouse(g, roof, h.id));
          if (bad) this.badgeMark(c, (x + 0.82) * u, (y + 0.1 - 0.05 * Math.abs(Math.sin(this.time * 5))) * u, u);
        },
      });
    }
    list.sort((p, q) => p.y - q.y);
    for (const o of list) o.draw();
  }

  private badgeMark(c: CanvasRenderingContext2D, x: number, y: number, u: number): void {
    c.fillStyle = DANGER;
    c.strokeStyle = INK;
    c.lineWidth = u * 0.045;
    c.beginPath();
    c.moveTo(x, y - u * 0.17);
    c.lineTo(x + u * 0.19, y + u * 0.15);
    c.lineTo(x - u * 0.19, y + u * 0.15);
    c.closePath();
    c.lineJoin = 'round';
    c.stroke();
    c.fill();
    c.fillStyle = PAPER;
    c.fillRect(x - u * 0.022, y - u * 0.07, u * 0.044, u * 0.12);
    c.fillRect(x - u * 0.022, y + u * 0.075, u * 0.044, u * 0.044);
  }

  private drawHits(c: CanvasRenderingContext2D, u: number): void {
    const s = this.state;
    for (let i = 0; i < this.hits.length; i++) {
      const h = this.hits[i]!;
      const bx = h.x + 0.5 - h.dx * 0.5;
      const by = h.y + 0.5 - h.dy * 0.5;
      if (h.edge) {
        // high ground: a short comb of ink marks, no action needed
        c.strokeStyle = INK;
        c.lineWidth = u * 0.06;
        c.beginPath();
        for (let k = -2; k <= 2; k++) {
          c.moveTo((bx + (h.dy ? k * 0.12 : -0.03)) * u, (by + (h.dx ? k * 0.12 : -0.03)) * u);
          c.lineTo((bx + (h.dy ? k * 0.12 : -0.03) - h.dx * 0.12) * u, (by + (h.dx ? k * 0.12 : -0.03) - h.dy * 0.12) * u);
        }
        c.stroke();
      }
      const idx = h.edge ? -1 : h.y * s.w + h.x;
      const rows = idx >= 0 ? s.bamboo[idx]! : 0;
      if (rows) {
        const rot = h.dx === 1 ? Math.PI / 2 : h.dx === -1 ? -Math.PI / 2 : 0;
        const jig = this.shakeHits ? Math.sin(this.time * 60) * 0.05 * this.shakeHits : 0;
        this.stamp('bam' + rows, bx + h.dx * 0.12 + jig, by + h.dy * 0.12, 0.96, (g) => drawBamboo(g, Math.min(4, rows)), rot);
      }
      if (h.held && !this.flooding) this.drawHandOn(c, u, i);
    }
    if (this.flooding) return;
    for (const h of this.hits) {
      if (h.edge) continue;
      const bx = (h.x + 0.5 - h.dx * 0.62) * u;
      const by = (h.y + 0.5 - h.dy * 0.62) * u;
      const need = h.force - h.hold;
      const beat = need > 0 && !this.calm ? 1 + 0.06 * Math.sin(this.time * 6) : 1;
      const rad = u * 0.25 * beat;
      // pointed drop aimed at the bank
      c.save();
      c.translate(bx, by);
      c.rotate(Math.atan2(h.dy, h.dx));
      c.beginPath();
      c.arc(0, 0, rad, 0.75, Math.PI * 2 - 0.75);
      c.lineTo(rad * 1.62, 0);
      c.closePath();
      c.fillStyle = need > 0 ? DANGER : SAFE;
      c.strokeStyle = PAPER;
      c.lineJoin = 'round';
      c.lineWidth = u * 0.1;
      c.stroke();
      c.strokeStyle = INK;
      c.lineWidth = u * 0.05;
      c.stroke();
      c.fill();
      c.restore();
      if (need > 0) {
        c.fillStyle = PAPER;
        c.font = `700 ${Math.round(u * 0.4)}px Atma, sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(String(need), bx, by + u * 0.025);
      } else {
        c.strokeStyle = PAPER;
        c.lineWidth = u * 0.07;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(bx - u * 0.1, by);
        c.lineTo(bx - u * 0.02, by + u * 0.085);
        c.lineTo(bx + u * 0.12, by - u * 0.09);
        c.stroke();
      }
    }
  }

  /** Orange streaks from a bank that held to the next bend: the force has to go somewhere. */
  private drawHandOn(c: CanvasRenderingContext2D, u: number, i: number): void {
    const h = this.hits[i]!;
    const next = this.hits[i + 1];
    if (!next || !next.carried) return;
    const x0 = (h.x - h.dx + 0.5) * u;
    const y0 = (h.y - h.dy + 0.5) * u;
    const x1 = (next.x - next.dx + 0.5) * u;
    const y1 = (next.y - next.dy + 0.5) * u;
    c.lineCap = 'round';
    c.setLineDash([u * 0.16, u * 0.24]);
    c.lineDashOffset = -this.time * u * 1.4;
    c.strokeStyle = INK;
    c.lineWidth = u * 0.17;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
    c.strokeStyle = '#ff8a1f';
    c.lineWidth = u * 0.1;
    c.stroke();
    c.setLineDash([]);
  }

  private drawSinking(u: number): void {
    for (const s of this.sinking) {
      const k = s.t / 2.2;
      const start = Math.min(0.92, (s.h.y + 0.5) / this.state.h);
      const p = pointAt(this.line, start + k * (1 - start) * 0.9);
      const m = Math.min(1, s.t / 0.6);
      const x = s.h.x + 0.5 + (p.x - s.h.x - 0.5) * m;
      const y = s.h.y + 0.5 + (p.y - s.h.y - 0.5) * m;
      const roof = ROOFS[s.h.id % ROOFS.length]!;
      this.stamp('house' + (s.h.id % ROOFS.length), x, y, 0.96 - k * 0.3, (g) => drawHouse(g, roof, s.h.id), Math.sin(s.t * 3) * 0.35, Math.max(0, 1 - k * k));
    }
    void u;
  }

  private drawDrag(c: CanvasRenderingContext2D, u: number): void {
    const d = this.drag!;
    const h = this.state.houses.find((q) => q.id === d.id);
    if (!h) return;
    c.globalAlpha = 0.3;
    c.fillStyle = INK;
    c.beginPath();
    c.ellipse(d.x * u, (d.y + 0.3) * u, u * 0.4, u * 0.13, 0, 0, 7);
    c.fill();
    c.globalAlpha = 1;
    const roof = ROOFS[h.id % ROOFS.length]!;
    this.stamp('house' + (h.id % ROOFS.length), d.x, d.y - 0.35, 1.18, (g) => drawHouse(g, roof, h.id));
  }

  private drawPointer(c: CanvasRenderingContext2D, u: number): void {
    const p = this.pointer!;
    const cyc = (this.time % 1.7) / 1.7;
    let x = p.x + 0.5;
    let y = p.y + 0.5;
    let press = 0;
    if (p.kind === 'drag') {
      const k = easeInOut(Math.max(0, Math.min(1, (cyc - 0.2) / 0.55)));
      x += (p.tx - p.x) * k;
      y += (p.ty - p.y) * k;
      press = cyc > 0.12 && cyc < 0.82 ? 1 : 0;
    } else press = cyc > 0.35 && cyc < 0.6 ? 1 : 0;
    c.save();
    c.globalAlpha = cyc > 0.9 ? (1 - cyc) * 10 : Math.min(1, cyc * 10);
    if (press) {
      c.strokeStyle = PAPER;
      c.lineWidth = u * 0.06;
      c.beginPath();
      c.arc(x * u, y * u, u * 0.3, 0, 7);
      c.stroke();
    }
    c.translate(x * u, (y + (press ? 0 : 0.1)) * u);
    c.scale(u * 0.95, u * 0.95);
    c.lineJoin = 'round';
    c.beginPath(); // a pointing hand
    c.moveTo(0, 0);
    c.quadraticCurveTo(0.07, -0.07, 0.13, 0.02);
    c.lineTo(0.2, 0.25);
    c.quadraticCurveTo(0.44, 0.24, 0.5, 0.4);
    c.quadraticCurveTo(0.56, 0.6, 0.44, 0.78);
    c.lineTo(0.18, 0.8);
    c.quadraticCurveTo(0.04, 0.62, -0.06, 0.46);
    c.quadraticCurveTo(0.0, 0.38, 0.09, 0.46);
    c.closePath();
    c.fillStyle = PAPER;
    c.strokeStyle = INK;
    c.lineWidth = 0.05;
    c.fill();
    c.stroke();
    c.restore();
  }
}
