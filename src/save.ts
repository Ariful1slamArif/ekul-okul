/**
 * Saving.
 *
 * The save is one JSON document in an envelope { app, v, seq, sum, data }.
 * Every write goes to a second slot in turn, so a crash in the middle of a write
 * can damage only the older copy. On start both copies are checked (format,
 * checksum, shape) and the newest good one wins. In the Android and iOS apps the
 * same envelope is also handed to native storage, because a phone may clear web
 * storage when it is short of space.
 */
import type { State } from './core/rules.ts';
import type { Run } from './core/endless.ts';
import type { Lang } from './i18n/index.ts';

export const SAVE_VERSION = 1;
const APP = 'ekul-okul';
const SLOTS = ['ekul-okul.save.a', 'ekul-okul.save.b'] as const;
const BROKEN = 'ekul-okul.save.broken';

export interface LevelRecord { stars: [boolean, boolean, boolean]; rice: number; wins: number; plays: number }
export interface LevelRun { id: string; states: State[]; bambooUsed: number }
export interface Settings { lang: Lang; music: number; sound: number; buzz: boolean; fast: boolean; calm: boolean }
export interface Stats {
  floods: number; moved: number; lost: number; bamboo: number; grass: number; lakes: number; rice: number; seconds: number; hints: number;
}
export interface SaveData {
  settings: Settings;
  levels: Record<string, LevelRecord>;
  awards: Record<string, number>;
  stats: Stats;
  seen: Record<string, true>;
  current: LevelRun | null;
  endless: { best: number; bestYears: number; run: Run | null };
  daily: { best: number; day: string; today: number; days: number; run: Run | null };
}

export interface Store { get(k: string): string | null; set(k: string, v: string): void; remove(k: string): void }
export type LoadNote = 'new' | 'ok' | 'recovered' | 'lost' | 'memory';

export function freshSave(lang: Lang = 'en', calm = false): SaveData {
  return {
    settings: { lang, music: 0.6, sound: 0.8, buzz: true, fast: false, calm },
    levels: {},
    awards: {},
    stats: { floods: 0, moved: 0, lost: 0, bamboo: 0, grass: 0, lakes: 0, rice: 0, seconds: 0, hints: 0 },
    seen: {},
    current: null,
    endless: { best: 0, bestYears: 0, run: null },
    daily: { best: 0, day: '', today: 0, days: 0, run: null },
  };
}

export function checksum(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x1000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b + c, 0x5bd1e995) ^ (b >>> 13);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export const wrap = (data: SaveData, seq: number): string => {
  const body = JSON.stringify(data);
  return JSON.stringify({ app: APP, v: SAVE_VERSION, seq, sum: checksum(body), data: body });
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
const share = (v: unknown, d: number): number => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
const flag = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);

function okState(v: unknown): v is State {
  if (!isObj(v) || !isObj(v.river) || !isObj(v.mods)) return false;
  const { w, h } = v;
  if (typeof w !== 'number' || typeof h !== 'number') return false;
  const river = v.river as { xs?: unknown; ys?: unknown };
  if (!Array.isArray(river.xs) || !Array.isArray(river.ys) || river.xs.length !== river.ys.length + 1) return false;
  if (![...river.xs, ...river.ys].every((n) => Number.isInteger(n) && n >= 0)) return false;
  for (const k of ['land', 'age', 'grass', 'bamboo']) {
    const a = v[k];
    if (!Array.isArray(a) || a.length !== w * h || !a.every((n) => typeof n === 'number')) return false;
  }
  return Array.isArray(v.houses) && Array.isArray(v.fixed) && Array.isArray(v.plan) && Array.isArray(v.tools) &&
    typeof v.year === 'number' && typeof v.rice === 'number' && typeof v.hands === 'number';
}

function okRun(v: unknown, mode: string): v is Run {
  return isObj(v) && v.mode === mode && okState(v.state) && Array.isArray(v.boons) &&
    typeof v.seed === 'number' && typeof v.lanterns === 'number' && typeof v.nextAt === 'number' && typeof v.milestones === 'number';
}

/** Reads any object into a complete, valid save. Bad or missing parts fall back; good parts are kept. */
export function clean(raw: unknown): SaveData {
  const out = freshSave();
  if (!isObj(raw)) return out;
  const s = isObj(raw.settings) ? raw.settings : {};
  out.settings = {
    lang: s.lang === 'bn' ? 'bn' : 'en',
    music: share(s.music, out.settings.music),
    sound: share(s.sound, out.settings.sound),
    buzz: flag(s.buzz, true),
    fast: flag(s.fast, false),
    calm: flag(s.calm, false),
  };
  if (isObj(raw.levels)) {
    for (const [id, r] of Object.entries(raw.levels)) {
      if (!/^[1-9]-[1-9]$/.test(id) || !isObj(r)) continue;
      const st = Array.isArray(r.stars) ? r.stars : [];
      out.levels[id] = { stars: [st[0] === true, st[1] === true, st[2] === true], rice: count(r.rice), wins: count(r.wins), plays: count(r.plays) };
    }
  }
  if (isObj(raw.awards)) for (const [k, v] of Object.entries(raw.awards)) if (typeof v === 'number') out.awards[k] = v;
  if (isObj(raw.stats)) for (const k of Object.keys(out.stats) as (keyof Stats)[]) out.stats[k] = count(raw.stats[k]);
  if (isObj(raw.seen)) for (const [k, v] of Object.entries(raw.seen)) if (v === true) out.seen[k] = true;
  const cur = raw.current;
  if (isObj(cur) && typeof cur.id === 'string' && Array.isArray(cur.states) && cur.states.length && cur.states.every(okState)) {
    out.current = { id: cur.id, states: cur.states, bambooUsed: count(cur.bambooUsed) };
  }
  if (isObj(raw.endless)) {
    out.endless = {
      best: count(raw.endless.best), bestYears: count(raw.endless.bestYears),
      run: okRun(raw.endless.run, 'endless') ? raw.endless.run : null,
    };
  }
  if (isObj(raw.daily)) {
    const d = raw.daily;
    out.daily = {
      best: count(d.best), day: typeof d.day === 'string' ? d.day : '', today: count(d.today), days: count(d.days),
      run: okRun(d.run, 'daily') ? d.run : null,
    };
  }
  return out;
}

interface Opened { data: SaveData; seq: number }

/** Null when the text is missing, damaged, or written by a newer version of the game. */
export function unwrap(text: string | null): Opened | null {
  if (!text) return null;
  try {
    const e: unknown = JSON.parse(text);
    if (!isObj(e) || e.app !== APP || typeof e.data !== 'string' || typeof e.seq !== 'number') return null;
    if (typeof e.v !== 'number' || e.v > SAVE_VERSION || e.v < 1) return null;
    if (checksum(e.data) !== e.sum) return null;
    // Future versions: migrate step by step here, from e.v up to SAVE_VERSION, before clean().
    return { data: clean(JSON.parse(e.data)), seq: e.seq };
  } catch {
    return null;
  }
}

export function memoryStore(): Store {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k) };
}

/** Local storage, or null when the browser forbids it. */
export function webStore(): Store | null {
  try {
    const ls = window.localStorage;
    ls.setItem('ekul-okul.probe', '1');
    ls.removeItem('ekul-okul.probe');
    return { get: (k) => ls.getItem(k), set: (k, v) => ls.setItem(k, v), remove: (k) => ls.removeItem(k) };
  } catch {
    return null;
  }
}

export class SaveFile {
  data: SaveData;
  note: LoadNote;
  private seq = 0;
  private slot = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private store: Store;
  /** called with every envelope written; the native apps use it to keep a second copy */
  mirror: ((text: string) => void) | null = null;
  failed = false;

  constructor(store: Store | null, extra: string | null = null, first: () => SaveData = () => freshSave()) {
    this.store = store ?? memoryStore();
    const texts = SLOTS.map((k) => this.store.get(k));
    const opened = texts.map(unwrap);
    const native = unwrap(extra);
    let best: Opened | null = null;
    let from = 0;
    opened.forEach((o, i) => { if (o && (!best || o.seq > best.seq)) { best = o; from = i; } });
    if (native && (!best || native.seq > (best as Opened).seq)) best = native;
    const anyText = texts.some((x) => x !== null) || extra !== null;
    const damaged = texts.some((x, i) => x !== null && !opened[i]);
    if (damaged) {
      const bad = texts.find((x, i) => x !== null && !opened[i])!;
      try { this.store.set(BROKEN, bad); } catch { /* no room for the copy; carry on */ }
    }
    if (best) {
      this.data = (best as Opened).data;
      this.seq = (best as Opened).seq;
      this.slot = from;
      this.note = damaged ? 'recovered' : 'ok';
    } else {
      this.data = first();
      this.note = anyText ? 'lost' : store ? 'new' : 'memory';
    }
  }

  /** Saves soon. Many calls in a row become one write. */
  touch(): void {
    if (this.timer !== undefined) return;
    this.timer = setTimeout(() => this.flush(), 250);
  }

  /** Saves now. */
  flush(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.seq += 1;
    const text = wrap(this.data, this.seq);
    const next = 1 - this.slot;
    try {
      this.store.set(SLOTS[next]!, text);
      this.slot = next;
      this.failed = false;
    } catch {
      this.failed = true;
    }
    this.mirror?.(text);
  }

  reset(keep: Settings): void {
    this.data = freshSave();
    this.data.settings = { ...keep };
    this.flush();
    this.flush(); // both slots, so an old save cannot come back
  }
}
