/** All sound is made in code: no audio files. Plucked strings, a bamboo flute, rain, wood and water. */
import type { FxSound } from './view/board.ts';

export type Sound = FxSound | 'tap' | 'bamboo' | 'unbamboo' | 'grass' | 'dig' | 'lift' | 'drop' | 'no' | 'win' | 'lose' | 'star' | 'award';

/** Steps of a slow boatman-style scale with a flat seventh. */
const SCALE = [0, 2, 4, 5, 7, 9, 10, 12, 14, 16, 17, 19];
const ROOTS = [196, 174.6, 164.8, 185, 155.6];
const PHRASES = [
  [4, 5, 7, -1, 6, 5, 4, -1], [7, 8, 7, 6, 4, -1, -1, -1], [2, 4, 5, 4, 2, 1, 0, -1],
  [4, 7, -1, 6, 5, -1, 4, -1], [0, 2, 4, -1, 5, 4, 2, -1], [9, 8, 7, -1, 5, 6, 4, -1],
];

type Ctx = BaseAudioContext;

/** One plucked string (Karplus-Strong), rendered once and replayed at other speeds for other notes. */
export function pluckBuffer(ctx: Ctx, freq: number, seconds: number, bright: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const buf = ctx.createBuffer(1, Math.floor(sr * seconds), sr);
  const out = buf.getChannelData(0);
  const n = Math.round(sr / freq);
  const ring = new Float32Array(n);
  let seed = 7;
  for (let i = 0; i < n; i++) {
    seed = (seed * 16807) % 2147483647;
    ring[i] = (seed / 2147483647) * 2 - 1;
  }
  let p = 0;
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const a = ring[p]!;
    const b = ring[(p + 1) % n]!;
    const v = (a * bright + b * (1 - bright)) * 0.996;
    ring[p] = v;
    low += (a - low) * 0.5;
    out[i] = low * Math.min(1, (out.length - i) / (sr * 0.05));
    p = (p + 1) % n;
  }
  return buf;
}

export function noiseBuffer(ctx: Ctx, seconds: number): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let seed = 11;
  for (let i = 0; i < d.length; i++) {
    seed = (seed * 16807) % 2147483647;
    d[i] = (seed / 2147483647) * 2 - 1;
  }
  return buf;
}

export class Kit {
  readonly ctx: Ctx;
  readonly out: AudioNode;
  readonly noise: AudioBuffer;
  readonly pluck: AudioBuffer;
  constructor(ctx: Ctx, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
    this.noise = noiseBuffer(ctx, 2);
    this.pluck = pluckBuffer(ctx, 196, 2.2, 0.55);
  }

  string(at: number, freq: number, gain: number, dest: AudioNode = this.out): void {
    const s = this.ctx.createBufferSource();
    s.buffer = this.pluck;
    s.playbackRate.value = freq / 196;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    s.connect(g).connect(dest);
    s.start(at);
  }

  tone(at: number, f0: number, f1: number, dur: number, gain: number, type: OscillatorType = 'sine'): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.out);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  hiss(at: number, dur: number, gain: number, type: BiquadFilterType, f0: number, f1: number, q = 0.8): void {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, at);
    f.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(at, (at * 0.37) % 1.5);
    s.stop(at + dur + 0.02);
  }

  /** Bamboo flute: a soft tone with breath and a slow waver. */
  flute(at: number, freq: number, dur: number, gain: number, dest: AudioNode): void {
    const o = this.ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq * 0.985, at);
    o.frequency.linearRampToValueAtTime(freq, at + 0.09);
    const wob = this.ctx.createOscillator();
    wob.frequency.value = 5.1;
    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0, at);
    wg.gain.linearRampToValueAtTime(freq * 0.009, at + dur * 0.6);
    wob.connect(wg).connect(o.frequency);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.09);
    g.gain.setValueAtTime(gain, at + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, at + dur);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = freq * 3.2;
    o.connect(lp).connect(g).connect(dest);
    o.start(at);
    wob.start(at);
    o.stop(at + dur + 0.05);
    wob.stop(at + dur + 0.05);
  }

  play(s: Sound, at: number, n = 0): void {
    const note = (i: number) => 196 * 2 ** (SCALE[Math.min(SCALE.length - 1, i)]! / 12);
    switch (s) {
      case 'tap': this.tone(at, 620, 420, 0.05, 0.16, 'triangle'); break;
      case 'bamboo':
        this.tone(at, 940, 560, 0.09, 0.4, 'triangle');
        this.hiss(at, 0.05, 0.35, 'bandpass', 2400, 1300, 3);
        this.tone(at + 0.07, 700, 470, 0.1, 0.32, 'triangle');
        break;
      case 'unbamboo': this.tone(at, 460, 700, 0.09, 0.26, 'triangle'); break;
      case 'grass': for (let i = 0; i < 3; i++) this.hiss(at + i * 0.06, 0.1, 0.22, 'bandpass', 3200 - i * 500, 5200, 1.4); break;
      case 'dig':
        this.hiss(at, 0.16, 0.5, 'lowpass', 1800, 300);
        this.tone(at, 150, 70, 0.16, 0.5);
        this.hiss(at + 0.2, 0.45, 0.4, 'bandpass', 500, 1700, 0.7);
        break;
      case 'lift': this.tone(at, 300, 460, 0.1, 0.25, 'triangle'); break;
      case 'drop':
        this.tone(at, 210, 120, 0.12, 0.5);
        this.hiss(at, 0.07, 0.25, 'lowpass', 1500, 500);
        break;
      case 'no': this.tone(at, 190, 150, 0.12, 0.24, 'triangle'); break;
      case 'rain': this.hiss(at, 3.6, 0.22, 'highpass', 1500, 2600, 0.4); this.hiss(at, 3.2, 0.4, 'lowpass', 160, 420); break;
      case 'rainEnd': this.hiss(at, 0.8, 0.12, 'highpass', 2600, 5000, 0.4); break;
      case 'thunder': this.hiss(at, 1.9, 0.9, 'lowpass', 260, 50); this.tone(at, 70, 32, 1.4, 0.5); break;
      case 'hold':
        for (let i = 0; i < Math.min(3, n || 1); i++) {
          this.tone(at + i * 0.1, 520, 300, 0.14, 0.42, 'triangle');
          this.hiss(at + i * 0.1, 0.09, 0.4, 'bandpass', 1500, 800, 2);
        }
        break;
      case 'break':
        this.hiss(at, 1.2, 0.6, 'lowpass', 700, 130);
        for (let i = 0; i < Math.min(7, 2 + n / 2); i++) this.tone(at + 0.1 + i * 0.13, 130 - i * 6, 50, 0.14, 0.34);
        break;
      case 'silt': case 'splash': this.hiss(at, 0.35, 0.45, 'bandpass', 700, 2200, 0.8); break;
      case 'lost':
        this.hiss(at, 0.6, 0.55, 'bandpass', 1600, 400, 0.7);
        this.string(at + 0.1, note(4) / 2, 0.5);
        this.string(at + 0.42, note(2) / 2, 0.5);
        break;
      case 'cut':
        this.hiss(at, 0.9, 0.6, 'bandpass', 400, 2600, 0.6);
        [0, 4, 7].forEach((k, i) => this.string(at + 0.1 + i * 0.07, note(k), 0.42));
        break;
      case 'rice': this.string(at, note(Math.min(11, 4 + n)), 0.42); break;
      case 'star': this.string(at, note(Math.min(11, 4 + n * 3)), 0.6); this.tone(at, note(4 + n * 3) * 2, note(4 + n * 3) * 2, 0.4, 0.07); break;
      case 'award': [4, 7, 9, 11].forEach((k, i) => this.string(at + i * 0.09, note(k), 0.45)); break;
      case 'win': [0, 2, 4, 7, 4, 7, 11].forEach((k, i) => this.string(at + i * 0.13, note(k), 0.5)); break;
      case 'lose': [5, 4, 2, 0].forEach((k, i) => this.string(at + i * 0.26, note(k) / 2, 0.55)); break;
    }
  }
}

export class Sounds {
  private ctx: AudioContext | null = null;
  private kit: Kit | null = null;
  private fx!: GainNode;
  private music!: GainNode;
  private timer: ReturnType<typeof setInterval> | undefined;
  private next = 0;
  private step = 0;
  private phrase = PHRASES[0]!;
  private chapter = 1;
  private musicOn = false;
  private vol = { music: 0.6, sound: 0.8 };
  buzzOn = true;
  buzzer: ((ms: number) => void) | null = null;

  /** Browsers allow sound only after a tap, so this is called from every one. On iPhones a call or another app leaves the sound "interrupted". */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => undefined);
      return;
    }
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 5;
      comp.connect(ctx.destination);
      this.fx = ctx.createGain();
      this.fx.connect(comp);
      this.music = ctx.createGain();
      this.music.connect(comp);
      this.ctx = ctx;
      this.kit = new Kit(ctx, this.fx);
      this.setVolume(this.vol.music, this.vol.sound);
      if (this.musicOn) this.startMusic(this.chapter);
    } catch {
      this.ctx = null; // the game is fully playable without sound
    }
  }

  setVolume(music: number, sound: number): void {
    this.vol = { music, sound };
    if (!this.ctx) return;
    this.fx.gain.value = sound * 0.9;
    this.music.gain.value = music * 0.42;
  }

  play(s: Sound, n = 0): void {
    if (!this.ctx || !this.kit || this.vol.sound === 0 || this.ctx.state !== 'running') return;
    this.kit.play(s, this.ctx.currentTime + 0.005, n);
  }

  buzz(ms: number): void {
    if (this.buzzOn) this.buzzer?.(ms);
  }

  sleep(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    if (this.ctx?.state === 'running') this.ctx.suspend().catch(() => undefined);
  }

  wake(): void {
    if (!this.ctx) return;
    // the music clock starts at once and stays silent until the sound runs: on iPhones that can take the next tap
    if (this.musicOn && this.timer === undefined) this.run();
    this.ctx.resume().catch(() => undefined);
  }

  startMusic(chapter: number): void {
    this.chapter = chapter;
    this.musicOn = true;
    if (this.ctx && this.timer === undefined) this.run();
  }

  private run(): void {
    if (!this.ctx) return;
    this.next = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 180);
  }

  /** Writes the next moment of music: a low drone, plucked notes, and now and then the flute. */
  private schedule(): void {
    const { ctx, kit } = this;
    if (!ctx || !kit || ctx.state !== 'running') return;
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.5) {
      if (this.vol.music > 0) musicStep(kit, this.music, this.next, this.step, ROOTS[(this.chapter - 1) % ROOTS.length]!, this.phrase);
      this.step++;
      if (this.step % 8 === 0) this.phrase = PHRASES[Math.floor(Math.random() * PHRASES.length)]!;
      this.next += 0.42;
    }
  }
}

export function musicStep(kit: Kit, dest: AudioNode, at: number, step: number, root: number, phrase: readonly number[]): void {
  const deg = (i: number) => root * 2 ** (SCALE[i]! / 12);
  const beat = step % 16;
  if (beat === 0) kit.string(at, root / 2, 0.7, dest);
  if (beat === 6) kit.string(at, (root / 2) * 1.5, 0.5, dest);
  if (beat === 8) kit.string(at, root / 2, 0.55, dest);
  if (beat === 14) kit.string(at, root, 0.32, dest);
  const p = phrase[step % 8]!;
  const bar = Math.floor(step / 16) % 4;
  if (p >= 0 && (step % 2 === 0 || bar % 2 === 1)) kit.string(at + (step % 2) * 0.03, deg(p), 0.42, dest);
  if (bar === 2 && p >= 0 && step % 2 === 0) kit.flute(at, deg(p) * 2, 0.8, 0.12, dest);
}
