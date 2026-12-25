/**
 * Makes the 30 campaign levels.
 *
 * Levels 1-1 to 1-4 are written by hand because each teaches one idea. The rest
 * are searched for: thousands of random boards are tried against a written spec,
 * and a board is kept only when
 *   - the solver finds a run that earns all three stars,
 *   - doing nothing does not,
 *   - the tool the level is about is really needed (where the spec says so),
 *   - the win rate of a careless bot is close to the target for that level.
 *
 * Output: src/core/levels.json and tests/solutions.json (one three-star run per level).
 * Run with: npm run levels
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { bankPlans, playLevel, solve } from '../src/core/bot.ts';
import { randomRiver } from '../src/core/endless.ts';
import { BOARD_H, BOARD_W, judge, starCount, stars, startLevel } from '../src/core/level.ts';
import type { LevelDef } from '../src/core/level.ts';
import { at, flood, ghatIsWet, housesLost, riverMask } from '../src/core/rules.ts';
import type { Goal, Tool, YearPlan } from '../src/core/rules.ts';
import { hashString, makeRng, pick, randInt } from '../src/core/rng.ts';
import type { Rng } from '../src/core/rng.ts';

const MOVE: Tool[] = ['move'];
const BAMBOO: Tool[] = ['bamboo', 'move'];
const GRASS: Tool[] = ['bamboo', 'grass', 'move'];
const ALL: Tool[] = ['bamboo', 'grass', 'dig', 'move'];

const hand: LevelDef[] = [
  {
    id: '1-1', chapter: 1, xs: [2, 4], ys: [4], houses: [[3, 5], [6, 2]], hands: 1, years: 2,
    tools: MOVE, goal: { kind: 'keep', houses: 2 }, keep: 2, star3: { rice: 0 },
  },
  {
    id: '1-2', chapter: 1, xs: [2, 4], ys: [1], houses: [[6, 4]], fixed: [['school', 3, 2]], hands: 1, years: 1,
    tools: BAMBOO, goal: { kind: 'keep', houses: 1 }, keep: 1, star3: { rice: 0 },
  },
  {
    id: '1-3', chapter: 1, xs: [1, 4, 2], ys: [1, 5], houses: [[2, 2], [5, 3], [0, 7]], hands: 2, years: 3,
    tools: BAMBOO, goal: { kind: 'keep', houses: 2 }, keep: 2, star3: { rice: 0 },
  },
  {
    id: '1-4', chapter: 1, xs: [4, 1], ys: [3], houses: [[2, 1], [5, 5]], hands: 2, years: 4,
    tools: BAMBOO, goal: { kind: 'rice', rice: 0 }, keep: 1, star3: { by: 0 },
  },
];

interface Spec {
  id: string;
  hands: number;
  years: number;
  laterals: [number, number];
  houses: number;
  keep: number;
  tools: Tool[];
  goal: 'keep' | 'rice' | 'ghat' | 'lakes';
  lakes?: number;
  school?: number;
  banyan?: number;
  big?: number[];
  big2?: number[];
  shifts?: number[];
  /** the level must not be three-starred without this tool */
  need?: Tool;
  /** wanted win rate of the careless bot */
  win: number;
  /** how close to the best known harvest the third star is */
  greed: number;
}

const specs: Spec[] = [
  { id: '1-5', hands: 2, years: 3, laterals: [2, 2], houses: 3, keep: 2, tools: BAMBOO, goal: 'keep', need: 'bamboo', win: 0.95, greed: 0.7 },
  { id: '1-6', hands: 2, years: 4, laterals: [2, 3], houses: 3, keep: 2, tools: BAMBOO, goal: 'keep', school: 1, need: 'bamboo', win: 0.85, greed: 0.75 },

  { id: '2-1', hands: 2, years: 4, laterals: [2, 2], houses: 3, keep: 2, tools: GRASS, goal: 'keep', need: 'grass', school: 1, win: 0.8, greed: 0.6 },
  { id: '2-2', hands: 2, years: 4, laterals: [2, 3], houses: 3, keep: 2, tools: GRASS, goal: 'rice', win: 0.8, greed: 0.8 },
  { id: '2-3', hands: 2, years: 4, laterals: [2, 3], houses: 3, keep: 2, tools: GRASS, goal: 'keep', big: [2], win: 0.8, greed: 0.8 },
  { id: '2-4', hands: 2, years: 5, laterals: [2, 3], houses: 4, keep: 3, tools: GRASS, goal: 'keep', big: [3], banyan: 1, win: 0.75, greed: 0.8 },
  { id: '2-5', hands: 2, years: 5, laterals: [3, 3], houses: 4, keep: 3, tools: GRASS, goal: 'rice', big: [2], win: 0.7, greed: 0.85 },
  { id: '2-6', hands: 3, years: 5, laterals: [3, 3], houses: 4, keep: 3, tools: GRASS, goal: 'keep', big: [1, 4], school: 1, win: 0.62, greed: 0.8 },

  { id: '3-1', hands: 2, years: 3, laterals: [2, 3], houses: 2, keep: 1, tools: ALL, goal: 'lakes', lakes: 1, need: 'dig', win: 0.8, greed: 0.8 },
  { id: '3-2', hands: 3, years: 4, laterals: [2, 3], houses: 3, keep: 2, tools: ALL, goal: 'rice', need: 'dig', win: 0.75, greed: 0.85 },
  { id: '3-3', hands: 2, years: 5, laterals: [3, 3], houses: 3, keep: 2, tools: ALL, goal: 'keep', shifts: [1], win: 0.75, greed: 0.8 },
  { id: '3-4', hands: 3, years: 5, laterals: [3, 4], houses: 3, keep: 2, tools: ALL, goal: 'lakes', lakes: 2, shifts: [1], win: 0.6, greed: 0.85 },
  { id: '3-5', hands: 2, years: 5, laterals: [3, 3], houses: 4, keep: 3, tools: ALL, goal: 'keep', big: [3], shifts: [2], banyan: 1, win: 0.6, greed: 0.85 },
  { id: '3-6', hands: 3, years: 6, laterals: [3, 4], houses: 5, keep: 4, tools: ALL, goal: 'rice', big: [2, 5], shifts: [1, 4], win: 0.5, greed: 0.88 },

  { id: '4-1', hands: 2, years: 4, laterals: [2, 2], houses: 2, keep: 1, tools: ALL, goal: 'ghat', win: 0.6, greed: 0.8 },
  { id: '4-2', hands: 3, years: 5, laterals: [3, 3], houses: 4, keep: 3, tools: ALL, goal: 'keep', school: 1, big: [2], shifts: [1], win: 0.6, greed: 0.85 },
  { id: '4-3', hands: 3, years: 5, laterals: [3, 3], houses: 3, keep: 2, tools: ALL, goal: 'ghat', big: [2], win: 0.45, greed: 0.8 },
  { id: '4-4', hands: 3, years: 6, laterals: [3, 4], houses: 5, keep: 4, tools: ALL, goal: 'rice', big: [1, 4], shifts: [2], banyan: 1, win: 0.5, greed: 0.88 },
  { id: '4-5', hands: 3, years: 6, laterals: [3, 4], houses: 5, keep: 4, tools: ALL, goal: 'keep', school: 2, big: [2, 5], shifts: [1, 4], win: 0.45, greed: 0.85 },
  { id: '4-6', hands: 3, years: 6, laterals: [3, 4], houses: 4, keep: 3, tools: ALL, goal: 'lakes', lakes: 3, big: [3], shifts: [1, 3], win: 0.35, greed: 0.85 },

  { id: '5-1', hands: 3, years: 6, laterals: [3, 4], houses: 5, keep: 4, tools: ALL, goal: 'keep', big: [1, 3, 5], shifts: [2], win: 0.45, greed: 0.88 },
  { id: '5-2', hands: 3, years: 6, laterals: [3, 4], houses: 5, keep: 4, tools: ALL, goal: 'rice', big: [2, 4], shifts: [1, 3], win: 0.4, greed: 0.9 },
  { id: '5-3', hands: 3, years: 5, laterals: [3, 4], houses: 4, keep: 3, tools: ALL, goal: 'ghat', school: 1, big: [1, 3], shifts: [2], win: 0.3, greed: 0.85 },
  { id: '5-4', hands: 3, years: 7, laterals: [3, 4], houses: 6, keep: 5, tools: ALL, goal: 'keep', big: [2, 4], big2: [6], shifts: [1, 4], win: 0.35, greed: 0.88 },
  { id: '5-5', hands: 3, years: 7, laterals: [3, 4], houses: 6, keep: 5, tools: ALL, goal: 'rice', big: [1, 3, 5], shifts: [2, 5], banyan: 1, win: 0.3, greed: 0.9 },
  { id: '5-6', hands: 3, years: 8, laterals: [3, 4], houses: 6, keep: 5, tools: ALL, goal: 'keep', school: 2, big: [1, 3, 5], big2: [7], shifts: [2, 5], win: 0.25, greed: 0.88 },
];

const doNothing = (def: LevelDef) => {
  let s = startLevel(def);
  for (let y = 0; y < def.years; y++) {
    s = flood(s).state;
    if (judge(def, s).outcome !== 'on') break;
  }
  return { s, outcome: judge(def, s).outcome, stars: starCount(stars(def, s)) };
};

/** Best harvest with no house lost. */
function bestRice(def: LevelDef, width: number): number {
  const probe: LevelDef = { ...def, goal: { kind: 'keep', houses: def.keep }, star3: { rice: 9999 } };
  const r = solve(probe, startLevel(probe), width);
  return r && housesLost(r.state) === 0 ? r.state.rice : 0;
}

function careless(def: LevelDef, plays: number): number {
  let won = 0;
  for (let i = 0; i < plays; i++) if (playLevel(def, startLevel(def), makeRng(i * 31 + 7), 0.45).won) won++;
  return won / plays;
}

function candidate(spec: Spec, rng: Rng): LevelDef | null {
  const { xs, ys } = randomRiver(rng, randInt(rng, spec.laterals[0], spec.laterals[1]));
  const plan: YearPlan[] = Array.from({ length: spec.years }, () => ({}));
  for (const y of spec.big ?? []) plan[y]!.big = 1;
  for (const y of spec.big2 ?? []) plan[y]!.big = 2;
  let x = xs[0]!;
  for (const y of spec.shifts ?? []) {
    const cols = Array.from({ length: BOARD_W }, (_, i) => i).filter((c) => Math.abs(c - x) >= 2 && Math.abs(c - x) <= 4);
    x = pick(rng, cols);
    plan[y]!.shift = x;
  }
  const def: LevelDef = {
    id: spec.id, chapter: Number(spec.id[0]), xs, ys, houses: [], fixed: [], hands: spec.hands, years: spec.years,
    plan, tools: spec.tools, goal: { kind: 'keep', houses: spec.keep }, keep: spec.keep, star3: { rice: 0 },
  };
  const empty = startLevel(def);
  const mask = riverMask(empty);
  const free: number[] = [];
  mask.forEach((m, i) => { if (!m) free.push(i); });
  const nearWater = (i: number): number => {
    let d = 99;
    mask.forEach((m, j) => {
      if (m) d = Math.min(d, Math.max(Math.abs((i % BOARD_W) - (j % BOARD_W)), Math.abs(Math.floor(i / BOARD_W) - Math.floor(j / BOARD_W))));
    });
    return d;
  };
  const take = (ok: (i: number) => boolean): number | null => {
    const c = free.filter(ok);
    if (!c.length) return null;
    const i = pick(rng, c);
    free.splice(free.indexOf(i), 1);
    return i;
  };
  const xy = (i: number): [number, number] => [i % BOARD_W, Math.floor(i / BOARD_W)];
  for (let k = 0; k < (spec.school ?? 0); k++) {
    const i = take((c) => nearWater(c) <= 2);
    if (i === null) return null;
    def.fixed!.push(['school', ...xy(i)]);
  }
  for (let k = 0; k < (spec.banyan ?? 0); k++) {
    const i = take((c) => nearWater(c) === 1);
    if (i === null) return null;
    def.fixed!.push(['banyan', ...xy(i)]);
  }
  if (spec.goal === 'ghat') {
    const i = take((c) => nearWater(c) >= 2 && nearWater(c) <= 3);
    if (i === null) return null;
    def.fixed!.push(['ghat', ...xy(i)]);
    if (ghatIsWet(startLevel(def))) return null;
  }
  for (let k = 0; k < spec.houses; k++) {
    const i = take((c) => nearWater(c) <= (k % 2 ? 2 : 1));
    if (i === null) return null;
    def.houses.push(xy(i));
  }
  return def;
}

function finish(def: LevelDef, spec: { goal: string; greed: number; lakes?: number }, width: number): LevelDef | null {
  const best = bestRice(def, width);
  if (!best) return null;
  if (spec.goal === 'keep') return { ...def, star3: { rice: Math.max(1, Math.round(best * spec.greed)) } };
  let goal: Goal;
  if (spec.goal === 'rice') goal = { kind: 'rice', rice: Math.max(4, Math.round(best * spec.greed)) };
  else if (spec.goal === 'lakes') goal = { kind: 'lakes', lakes: spec.lakes ?? 1 };
  else goal = { kind: 'ghat' };
  const g: LevelDef = { ...def, goal };
  if (spec.goal === 'rice') {
    // third star: reach the harvest one year early if that is possible at all, otherwise ask a little less
    for (const cut of [1, 0.92, 0.84]) {
      const rice = Math.max(4, Math.round(best * spec.greed * cut));
      const t: LevelDef = { ...g, goal: { kind: 'rice', rice }, star3: { by: def.years - 1 } };
      if (solve(t, startLevel(t), width)?.stars === 3) return t;
    }
    return null;
  }
  for (let by = 1; by < def.years; by++) {
    const t: LevelDef = { ...g, star3: { by } };
    if (solve(t, startLevel(t), width)?.stars === 3) return by + 1 < def.years || by === 1 ? { ...t, star3: { by: Math.min(def.years - 1, by + (by === 1 && def.years > 3 ? 1 : 0)) } } : t;
  }
  return null;
}

const draw = (def: LevelDef): string => {
  const s = startLevel(def);
  const mask = riverMask(s);
  let o = '';
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      const f = s.fixed.find((q) => q.x === x && q.y === y);
      o += (mask[at(s, x, y)] ? '~' : s.houses.some((h) => h.x === x && h.y === y) ? 'H' : f ? f.kind[0]!.toUpperCase() : '.') + ' ';
    }
    o += '\n';
  }
  return o;
};

const only = process.argv[2];
const budget = Number(process.argv[3] ?? 25) * 1000;
const levels: LevelDef[] = [];

for (const h of hand) {
  let def = h;
  if (h.goal.kind === 'rice') def = finish({ ...h, goal: { kind: 'keep', houses: h.keep }, star3: { rice: 0 } }, { goal: 'rice', greed: 0.62 }, 30) ?? h;
  else def = { ...h, star3: { rice: Math.max(1, Math.round(bestRice(h, 30) * (h.id === '1-3' ? 0.7 : 0.75))) } };
  levels.push(def);
}

for (const spec of specs) {
  if (only && !only.split(',').includes(spec.id)) continue;
  const rng = makeRng(hashString('level ' + spec.id));
  const t0 = Date.now();
  let best: LevelDef | null = null;
  let bestGap = 9;
  let tried = 0;
  let passed = 0;
  while (Date.now() - t0 < budget) {
    tried++;
    const raw = candidate(spec, rng);
    if (!raw) continue;
    // cheap checks first
    const idle = doNothing(raw);
    if (idle.outcome === 'won' && spec.goal === 'keep' && housesLost(idle.s) === 0) continue;
    if (bankPlans(startLevel(raw)).length < 3) continue;
    const def = finish(raw, spec, 6);
    if (!def) continue;
    if (doNothing(def).outcome === 'won') continue;
    if (spec.need) {
      const without: LevelDef = { ...def, tools: def.tools.filter((t) => t !== spec.need) };
      if ((solve(without, startLevel(without), 12)?.stars ?? 0) === 3) continue;
    }
    passed++;
    const gap = Math.abs(careless(def, 30) - spec.win);
    if (gap < bestGap) {
      bestGap = gap;
      best = def;
    }
    if (bestGap < 0.02 && passed > 6) break;
  }
  if (!best) {
    console.log(spec.id, 'NO LEVEL FOUND after', tried);
    continue;
  }
  levels.push(best);
  console.log(`${spec.id}  tried ${tried}  passed ${passed}  careless win ${careless(best, 60).toFixed(2)} (want ${spec.win})  goal ${JSON.stringify(best.goal)}  star3 ${JSON.stringify(best.star3)}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

const solutions: Record<string, unknown> = {};
for (const def of levels) {
  let r = solve(def, startLevel(def), 6);
  if (r?.stars !== 3) r = solve(def, startLevel(def), 60);
  if (r?.stars !== 3) throw new Error(`${def.id} has no three-star run (${r?.stars ?? 'no win'})\n${draw(def)}`);
  solutions[def.id] = r.turns;
  if (hand.some((h) => h.id === def.id)) {
    console.log(def.id, 'idle:', doNothing(def).outcome, doNothing(def).stars, 'careless', careless(def, 60).toFixed(2), JSON.stringify(def.goal), JSON.stringify(def.star3), '\n' + draw(def), JSON.stringify(r.turns));
  }
}
if (only) {
  // replace just these levels, keep the rest
  const file = new URL('../src/core/levels.json', import.meta.url);
  const solFile = new URL('../tests/solutions.json', import.meta.url);
  const old = JSON.parse(readFileSync(file, 'utf8')) as LevelDef[];
  const oldSol = JSON.parse(readFileSync(solFile, 'utf8')) as Record<string, unknown>;
  const ids = only.split(',');
  for (const l of levels) if (ids.includes(l.id) || (ids.includes('hand') && hand.some((h) => h.id === l.id))) old[old.findIndex((o) => o.id === l.id)] = l;
  for (const id of Object.keys(solutions)) if (ids.includes(id) || ids.includes('hand')) oldSol[id] = solutions[id];
  writeFileSync(file, '[\n' + old.map((l) => '  ' + JSON.stringify(l)).join(',\n') + '\n]\n');
  writeFileSync(solFile, JSON.stringify(oldSol, null, 1) + '\n');
  console.log('replaced', ids.join(', '));
} else {
  writeFileSync(new URL('../src/core/levels.json', import.meta.url), '[\n' + levels.map((l) => '  ' + JSON.stringify(l)).join(',\n') + '\n]\n');
  writeFileSync(new URL('../tests/solutions.json', import.meta.url), JSON.stringify(solutions, null, 1) + '\n');
  console.log('wrote', levels.length, 'levels');
}
