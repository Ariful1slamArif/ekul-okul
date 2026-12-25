/** Endless and daily runs: a river made from a seed, families that arrive, and boons to choose. */
import { BOARD_H, BOARD_W, startLevel } from './level.ts';
import type { LevelDef } from './level.ts';
import { LAND, at, computeHits, flood, housesLost, riverMask } from './rules.ts';
import type { State, YearPlan } from './rules.ts';
import { hashString, makeRng, pick, randInt } from './rng.ts';
import type { Rng } from './rng.ts';

export type BoonId = 'hands' | 'bamboo' | 'roots' | 'fish' | 'carry' | 'reach' | 'boats' | 'silt' | 'spade' | 'lantern';
export const BOONS: readonly BoonId[] = ['hands', 'bamboo', 'roots', 'fish', 'carry', 'reach', 'boats', 'silt', 'spade', 'lantern'];
/** how many times each boon can be taken in one run */
export const BOON_LIMIT: Record<BoonId, number> = {
  hands: 2, bamboo: 1, roots: 1, fish: 2, carry: 1, reach: 1, boats: 1, silt: 1, spade: 1, lantern: 2,
};

export const LANTERNS = 3;
export const DAILY_YEARS = 12;
const PLAN_YEARS = 200;
export const MAX_FAMILIES = 12;

export interface Run {
  mode: 'endless' | 'daily';
  seed: number;
  state: State;
  lanterns: number;
  boons: BoonId[];
  /** rice needed for the next boon */
  nextAt: number;
  milestones: number;
}

export const milestoneAt = (n: number): number => 15 + n * 20 + n * n * 5;

export function randomRiver(rng: Rng, laterals: number): { xs: number[]; ys: number[] } {
  for (;;) {
    const xs = [randInt(rng, 1, BOARD_W - 2)];
    const ys: number[] = [];
    let y = randInt(rng, 1, 2);
    let ok = true;
    for (let i = 0; i < laterals; i++) {
      const prev = xs[i]!;
      const nx = randInt(rng, 0, BOARD_W - 1);
      if (Math.abs(nx - prev) < 2) { ok = false; break; }
      if (i > 0) {
        const opposite = Math.sign(nx - prev) !== Math.sign(prev - xs[i - 1]!);
        y += randInt(rng, opposite ? 2 : 1, 3);
      }
      if (y > BOARD_H - 2) { ok = false; break; }
      xs.push(nx);
      ys.push(y);
    }
    if (ok) return { xs, ys };
  }
}

export function yearPlans(rng: Rng, x0: number, years: number): YearPlan[] {
  const out: YearPlan[] = [];
  let x = x0;
  let sinceShift = 0;
  for (let y = 0; y < years; y++) {
    const p: YearPlan = {};
    const gap = y < 10 ? 4 : y < 20 ? 3 : y < 30 ? 2 : 1;
    if (y > 1 && (y + 1) % gap === 0) p.big = y < 18 ? 1 : y < 32 ? 2 : 3;
    sinceShift++;
    if (sinceShift >= 3 && rng() < 0.6) {
      const options = Array.from({ length: BOARD_W }, (_, i) => i).filter((c) => Math.abs(c - x) >= 2 && Math.abs(c - x) <= 4);
      x = pick(rng, options);
      p.shift = x;
      sinceShift = 0;
    }
    out.push(p);
  }
  return out;
}

function freeCells(s: State): number[] {
  const mask = riverMask(s);
  const next = riverMask(flood(s).state);
  const hot = new Set(computeHits(s).map((h) => at(s, h.x, h.y)));
  const out: number[] = [];
  for (let i = 0; i < mask.length; i++) {
    const x = i % s.w;
    const y = Math.floor(i / s.w);
    if (mask[i] || next[i] || hot.has(i) || s.land[i] !== LAND || s.grass[i]) continue;
    if (s.houses.some((h) => !h.lost && h.x === x && h.y === y)) continue;
    if (s.fixed.some((f) => !f.lost && f.x === x && f.y === y)) continue;
    out.push(i);
  }
  return out;
}

/** Adds a family on dry land that the coming flood will not reach. */
export function addFamily(s: State, rng: Rng): boolean {
  const cells = freeCells(s);
  if (!cells.length) return false;
  const i = pick(rng, cells);
  const x = i % s.w;
  const y = Math.floor(i / s.w);
  const id = s.houses.reduce((m, h) => Math.max(m, h.id), -1) + 1;
  s.houses.push({ id, x, y, ox: x, oy: y, lost: false });
  return true;
}

export function startRun(mode: 'endless' | 'daily', seed: number): Run {
  const rng = makeRng(seed);
  const { xs, ys } = randomRiver(rng, randInt(rng, 2, 3));
  const years = mode === 'daily' ? DAILY_YEARS : PLAN_YEARS;
  const def: LevelDef = {
    id: mode, chapter: 0, xs, ys, houses: [], hands: 2, years,
    plan: yearPlans(rng, xs[0]!, years), tools: ['bamboo', 'grass', 'dig', 'move'],
    goal: { kind: 'keep', houses: 1 }, keep: 1, star3: { rice: 0 },
  };
  const state = startLevel(def);
  for (let i = 0; i < 3; i++) addFamily(state, rng);
  return { mode, seed, state, lanterns: LANTERNS, boons: [], nextAt: milestoneAt(0), milestones: 0 };
}

export const dailySeed = (day: string): number => hashString('ekul-okul/' + day);

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const lanternsLeft = (r: Run): number => Math.max(0, r.lanterns - housesLost(r.state));

export function runOver(r: Run): 'on' | 'lost' | 'done' {
  if (lanternsLeft(r) === 0) return 'lost';
  if (r.mode === 'daily' && r.state.year >= DAILY_YEARS) return 'done';
  if (r.state.year >= PLAN_YEARS) return 'done';
  return 'on';
}

/** Three boons to choose from. Depends only on the seed and progress, so reloading cannot reroll it. */
export function offerBoons(r: Run): BoonId[] {
  const rng = makeRng((r.seed ^ Math.imul(r.milestones + 1, 0x9e3779b1)) >>> 0);
  const open = BOONS.filter((b) => {
    if (r.boons.filter((o) => o === b).length >= BOON_LIMIT[b]) return false;
    if (b === 'lantern' && housesLost(r.state) === 0) return false;
    return true;
  });
  const out: BoonId[] = [];
  while (out.length < 3 && open.length) out.push(open.splice(Math.floor(rng() * open.length), 1)[0]!);
  return out;
}

export function takeBoon(r: Run, b: BoonId): Run {
  const state: State = { ...r.state, houses: r.state.houses.map((h) => ({ ...h })), mods: { ...r.state.mods } };
  const m = state.mods;
  let lanterns = r.lanterns;
  if (b === 'hands') m.hands += 1;
  if (b === 'bamboo') m.bamboo = 2;
  if (b === 'roots') m.quickRoots = true;
  if (b === 'fish') m.lakeRice += 1;
  if (b === 'carry') m.freeMoves += 1;
  if (b === 'reach') m.reach += 1;
  if (b === 'boats') m.boats = true;
  if (b === 'silt') m.siltRice += 1;
  if (b === 'spade') m.digCost = 1;
  if (b === 'lantern') lanterns += 1;
  const milestones = r.milestones + 1;
  const living = state.houses.filter((h) => !h.lost).length;
  if (living < MAX_FAMILIES) addFamily(state, makeRng((r.seed + milestones * 7919) >>> 0));
  return { ...r, state, lanterns, boons: [...r.boons, b], milestones, nextAt: milestoneAt(milestones) };
}
