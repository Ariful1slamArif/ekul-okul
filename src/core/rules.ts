/** Pure game rules. No drawing, no sound, no storage, no clock. */
import { cloneRiver, findNecks, riverCells, settleRiver } from './river.ts';
import type { Cell, Cut, River } from './river.ts';

export const LAND = 0;
export const SILT = 1;
export const LAKE = 2;

export type FixedKind = 'school' | 'banyan' | 'ghat';
export type Tool = 'bamboo' | 'grass' | 'dig' | 'move';

export interface House {
  id: number;
  x: number;
  y: number;
  /** position at the start of this dry season; moving back is free */
  ox: number;
  oy: number;
  lost: boolean;
}

export interface Fixed {
  kind: FixedKind;
  x: number;
  y: number;
  lost: boolean;
}

export type Goal =
  | { kind: 'keep'; houses: number }
  | { kind: 'rice'; rice: number }
  | { kind: 'ghat' }
  | { kind: 'lakes'; lakes: number };

export interface YearPlan {
  /** a big flood: every running bend hits this much harder */
  big?: number;
  /** column where the river will enter after this flood */
  shift?: number;
}

/** How far (in plots, diagonals allowed) a house can be carried in one dry season. */
export const CARRY = 2;

export interface Mods {
  hands: number;
  /** extra carrying distance */
  reach: number;
  bamboo: number;
  quickRoots: boolean;
  lakeRice: number;
  freeMoves: number;
  boats: boolean;
  siltRice: number;
  digCost: number;
}

export const baseMods = (): Mods => ({
  hands: 0,
  reach: 0,
  bamboo: 1,
  quickRoots: false,
  lakeRice: 2,
  freeMoves: 0,
  boats: false,
  siltRice: 1,
  digCost: 2,
});

export interface State {
  w: number;
  h: number;
  river: River;
  land: number[];
  /** dry seasons a silt cell has been through */
  age: number[];
  grass: number[];
  bamboo: number[];
  houses: House[];
  fixed: Fixed[];
  hands: number;
  mods: Mods;
  digs: number;
  planted: number;
  year: number;
  rice: number;
  lakes: number;
  plan: YearPlan[];
  tools: Tool[];
}

export interface Hit {
  /** the land cell the current runs into */
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** strength made by this straight run */
  own: number;
  /** strength handed on by a bank upstream that held */
  carried: number;
  force: number;
  hold: number;
  held: boolean;
  /** true when the board edge (high ground) stops it */
  edge: boolean;
  /** index of the reach that moves if the bank breaks */
  axis: 'x' | 'y';
  index: number;
}

export interface HarvestLine {
  id: number;
  x: number;
  y: number;
  base: number;
  silt: number;
  lake: number;
  total: number;
}

export interface FloodReport {
  year: number;
  big: number;
  hits: Hit[];
  from: River;
  /** same shape as `from`, after the banks moved, before loops are cut */
  moved: River;
  to: River;
  cuts: Cut[];
  eroded: Cell[];
  silt: Cell[];
  lake: Cell[];
  lostHouses: number[];
  lostFixed: number[];
  harvest: HarvestLine[];
  shifted: boolean;
}

export const at = (s: { w: number }, x: number, y: number): number => y * s.w + x;
export const inside = (s: State, x: number, y: number): boolean => x >= 0 && y >= 0 && x < s.w && y < s.h;

export function cloneState(s: State): State {
  return {
    ...s,
    river: cloneRiver(s.river),
    land: s.land.slice(),
    age: s.age.slice(),
    grass: s.grass.slice(),
    bamboo: s.bamboo.slice(),
    houses: s.houses.map((o) => ({ ...o })),
    fixed: s.fixed.map((o) => ({ ...o })),
    mods: { ...s.mods },
    plan: s.plan,
    tools: s.tools,
  };
}

export function riverMask(s: State): boolean[] {
  const m = new Array<boolean>(s.w * s.h).fill(false);
  for (const c of riverCells(s.river, s.h)) m[at(s, c.x, c.y)] = true;
  return m;
}

/** Run length (cells moved) to strength. Two cells is calm, five or more is the worst. */
export const runForce = (run: number): number => Math.max(0, Math.min(3, run - 2));

/** The river arrives with speed from upstream, so the first reach counts as longer than it looks. */
const firstRun = (y: number): number => Math.min(4, y + 2);

export function strength(s: State, x: number, y: number): number {
  const i = at(s, x, y);
  let v = s.bamboo[i]! * s.mods.bamboo;
  if (s.grass[i] === 2 || (s.grass[i] === 1 && s.mods.quickRoots)) v += 1;
  for (const f of s.fixed) if (f.kind === 'banyan' && !f.lost && f.x === x && f.y === y) v += 2;
  return v;
}

/** Walks the bends from upstream to downstream and says what this year's flood does at each one. */
export function computeHits(s: State): Hit[] {
  const { xs, ys } = s.river;
  const extra = s.plan[s.year]?.big ?? 0;
  const out: Hit[] = [];
  let carry = 0;
  const visit = (run: number, x: number, y: number, dx: number, dy: number, axis: 'x' | 'y', index: number) => {
    let own = runForce(run);
    if (extra && run >= 2) own += extra;
    const force = own + carry;
    if (force <= 0) {
      carry = 0;
      return;
    }
    const edge = !inside(s, x, y) || (axis === 'y' && y > s.h - 2);
    const hold = edge ? Infinity : strength(s, x, y);
    const held = hold >= force;
    out.push({ x, y, dx, dy, own, carried: carry, force, hold: edge ? 0 : hold, held, edge, axis, index });
    carry = held ? force : 0;
  };
  for (let i = 0; i < ys.length; i++) {
    const y0 = i === 0 ? 0 : ys[i - 1]!;
    const run = i === 0 ? firstRun(ys[0]!) : ys[i]! - y0;
    visit(run, xs[i]!, ys[i]! + 1, 0, 1, 'y', i);
    const d = Math.sign(xs[i + 1]! - xs[i]!);
    visit(Math.abs(xs[i + 1]! - xs[i]!), xs[i + 1]! + d, ys[i]!, d, 0, 'x', i + 1);
  }
  return out;
}

const NEAR: readonly (readonly [number, number])[] = [
  [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1],
];

export function harvestFor(s: State, h: House, freshSilt: (i: number) => boolean, mask: boolean[]): HarvestLine {
  let silt = 0;
  let lake = 0;
  for (const [dx, dy] of NEAR) {
    const x = h.x + dx;
    const y = h.y + dy;
    if (!inside(s, x, y)) continue;
    const i = at(s, x, y);
    if (mask[i]) continue;
    if (s.land[i] === SILT && freshSilt(i)) silt += s.mods.siltRice;
    if (s.land[i] === LAKE) lake = s.mods.lakeRice;
  }
  return { id: h.id, x: h.x, y: h.y, base: 1, silt, lake, total: 1 + silt + lake };
}

/** Runs one monsoon on a copy and returns the new state with a report of everything that happened. */
export function flood(prev: State): { state: State; report: FloodReport } {
  const s = cloneState(prev);
  const before = riverMask(s);
  const plan = s.plan[s.year] ?? {};
  const hits = computeHits(s);
  const from = cloneRiver(s.river);

  const moved = cloneRiver(s.river);
  for (const h of hits) {
    if (h.held) continue;
    if (h.axis === 'x') moved.xs[h.index]! += h.dx;
    else moved.ys[h.index]! += 1;
  }

  const to = cloneRiver(moved);
  let shifted = false;
  if (plan.shift !== undefined && plan.shift !== to.xs[0]) {
    shifted = true;
    if ((to.ys[0] ?? s.h) >= 3) {
      to.xs.unshift(plan.shift);
      to.ys.unshift(1);
    } else {
      to.xs[0] = plan.shift;
    }
  }
  const cuts = settleRiver(to);
  s.river = to;

  // every cell the water passed over while the banks moved counts as swept
  const swept = new Array<boolean>(s.w * s.h).fill(false);
  for (const c of riverCells(moved, s.h)) if (inside(s, c.x, c.y)) swept[at(s, c.x, c.y)] = true;
  const after = riverMask(s);

  // older silt settles first, so only this year's silt is fresh
  for (let i = 0; i < s.land.length; i++) {
    if (s.land[i] === SILT) {
      if (s.age[i]! >= 1) s.land[i] = LAND;
      else s.age[i] = 1;
    }
  }

  const isLake = new Array<boolean>(s.w * s.h).fill(false);
  for (const c of cuts) for (const p of c.cells) if (!after[at(s, p.x, p.y)]) isLake[at(s, p.x, p.y)] = true;

  const eroded: Cell[] = [];
  const silt: Cell[] = [];
  const lake: Cell[] = [];
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const i = at(s, x, y);
      const wet = after[i]! || swept[i]!;
      if (wet && !before[i]) {
        eroded.push({ x, y });
        s.grass[i] = 0;
        s.land[i] = LAND;
      }
      if (!after[i] && (before[i] || swept[i])) {
        if (isLake[i]) {
          s.land[i] = LAKE;
          lake.push({ x, y });
        } else {
          s.land[i] = SILT;
          s.age[i] = 0;
          silt.push({ x, y });
        }
      }
      if (after[i]) s.land[i] = LAND;
    }
  }

  const wetNow = (x: number, y: number) => {
    const i = at(s, x, y);
    return (after[i]! || swept[i]!) && !before[i];
  };
  const lostHouses: number[] = [];
  for (const h of s.houses) {
    if (!h.lost && wetNow(h.x, h.y)) {
      h.lost = true;
      lostHouses.push(h.id);
    }
  }
  const lostFixed: number[] = [];
  s.fixed.forEach((f, i) => {
    if (!f.lost && wetNow(f.x, f.y)) {
      f.lost = true;
      lostFixed.push(i);
    }
  });

  const harvest: HarvestLine[] = [];
  for (const h of s.houses) {
    if (h.lost) continue;
    const line = harvestFor(s, h, (i) => s.age[i] === 0, after);
    harvest.push(line);
    s.rice += line.total;
    h.ox = h.x;
    h.oy = h.y;
  }

  s.lakes += cuts.filter((c) => c.cells.some((p) => isLake[at(s, p.x, p.y)])).length;
  for (let i = 0; i < s.grass.length; i++) {
    if (s.grass[i] === 1) s.grass[i] = 2;
    s.bamboo[i] = 0;
  }
  s.digs = 0;
  s.planted = 0;
  s.year += 1;

  return {
    state: s,
    report: {
      year: prev.year, big: plan.big ?? 0, hits, from, moved, to: cloneRiver(to), cuts,
      eroded, silt, lake, lostHouses, lostFixed, harvest, shifted,
    },
  };
}

// ---------------------------------------------------------------- actions

export type Action =
  | { t: 'bamboo'; x: number; y: number }
  | { t: 'unbamboo'; x: number; y: number }
  | { t: 'grass'; x: number; y: number }
  | { t: 'dig'; x: number; y: number }
  | { t: 'move'; id: number; x: number; y: number };

export const handsTotal = (s: State): number => s.hands + s.mods.hands;

export function handsUsed(s: State): number {
  let n = s.digs * s.mods.digCost + s.planted;
  for (const b of s.bamboo) n += b;
  let moved = 0;
  for (const h of s.houses) if (!h.lost && (h.x !== h.ox || h.y !== h.oy)) moved++;
  return n + Math.max(0, moved - s.mods.freeMoves);
}

export const handsLeft = (s: State): number => handsTotal(s) - handsUsed(s);

const thingAt = (s: State, x: number, y: number): House | Fixed | undefined =>
  s.houses.find((h) => !h.lost && h.x === x && h.y === y) ??
  s.fixed.find((f) => !f.lost && f.x === x && f.y === y);

/** 0 for river, otherwise a number that is the same for every cell on the same bank. */
export function banks(s: State): number[] {
  const mask = riverMask(s);
  const id = new Array<number>(s.w * s.h).fill(0);
  let next = 0;
  for (let start = 0; start < id.length; start++) {
    if (mask[start] || id[start]) continue;
    next++;
    const stack = [start];
    id[start] = next;
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % s.w;
      const y = (i - x) / s.w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (!inside(s, x + dx, y + dy)) continue;
        const j = at(s, x + dx, y + dy);
        if (!mask[j] && !id[j]) {
          id[j] = next;
          stack.push(j);
        }
      }
    }
  }
  return id;
}

/** Plots a house can be carried to this season: near where it stood in spring, on the same bank. */
export function moveTargets(s: State, id: number): Cell[] {
  const h = s.houses.find((o) => o.id === id && !o.lost);
  if (!h || !s.tools.includes('move')) return [];
  const bank = banks(s);
  const mine = bank[at(s, h.ox, h.oy)];
  const far = CARRY + s.mods.reach;
  const out: Cell[] = [];
  for (let y = Math.max(0, h.oy - far); y <= Math.min(s.h - 1, h.oy + far); y++) {
    for (let x = Math.max(0, h.ox - far); x <= Math.min(s.w - 1, h.ox + far); x++) {
      const i = at(s, x, y);
      if (!bank[i] || (bank[i] !== mine && !s.mods.boats)) continue;
      if (x === h.x && y === h.y) continue;
      if ((x !== h.ox || y !== h.oy) && (s.land[i] !== LAND || s.grass[i])) continue;
      if (thingAt(s, x, y)) continue;
      out.push({ x, y });
    }
  }
  return out;
}

export function digTargets(s: State): Cell[] {
  if (!s.tools.includes('dig')) return [];
  const out: Cell[] = [];
  for (const n of findNecks(s.river)) {
    for (const x of n.cols) if (!thingAt(s, x, n.y)) out.push({ x, y: n.y });
  }
  return out;
}

export function grassTargets(s: State): Cell[] {
  if (!s.tools.includes('grass')) return [];
  const mask = riverMask(s);
  const out: Cell[] = [];
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const i = at(s, x, y);
      if (mask[i] || s.land[i] === LAKE || s.grass[i] || thingAt(s, x, y)) continue;
      out.push({ x, y });
    }
  }
  return out;
}

/** Returns the next state, or null when the action is not allowed. */
export function act(prev: State, a: Action): State | null {
  if (a.t === 'move') {
    const h0 = prev.houses.find((o) => o.id === a.id && !o.lost);
    if (!h0) return null;
    if (h0.x === a.x && h0.y === a.y) return null;
    if (!moveTargets(prev, a.id).some((c) => c.x === a.x && c.y === a.y)) return null;
    const s = cloneState(prev);
    const h = s.houses.find((o) => o.id === a.id)!;
    h.x = a.x;
    h.y = a.y;
    return handsLeft(s) < 0 ? null : s;
  }
  if (!inside(prev, a.x, a.y)) return null;
  const i = at(prev, a.x, a.y);
  if (a.t === 'unbamboo') {
    if (!prev.bamboo[i]) return null;
    const s = cloneState(prev);
    s.bamboo[i]! -= 1;
    return s;
  }
  if (a.t === 'bamboo') {
    if (!prev.tools.includes('bamboo') || handsLeft(prev) < 1) return null;
    const hit = computeHits(prev).find((h) => h.x === a.x && h.y === a.y && !h.edge);
    if (!hit || hit.held || prev.land[i] === LAKE) return null;
    const s = cloneState(prev);
    s.bamboo[i]! += 1;
    return s;
  }
  if (a.t === 'grass') {
    if (handsLeft(prev) < 1) return null;
    if (!grassTargets(prev).some((c) => c.x === a.x && c.y === a.y)) return null;
    const s = cloneState(prev);
    s.grass[i] = 1;
    s.planted += 1;
    return s;
  }
  // dig
  if (!prev.tools.includes('dig') || handsLeft(prev) < prev.mods.digCost) return null;
  const neck = findNecks(prev.river).find((n) => n.y === a.y && n.cols.includes(a.x));
  if (!neck || thingAt(prev, a.x, a.y)) return null;
  const s = cloneState(prev);
  const before = riverMask(s);
  s.river.xs[neck.reach] = a.x;
  settleRiver(s.river);
  const after = riverMask(s);
  let made = 0;
  for (let j = 0; j < before.length; j++) {
    if (before[j] && !after[j]) {
      s.land[j] = LAKE;
      made++;
    }
    if (after[j]) {
      s.land[j] = LAND;
      s.grass[j] = 0;
    }
  }
  if (made) s.lakes += 1;
  // bamboo that no longer faces the current goes back to the pile
  const hits = computeHits(s);
  for (let j = 0; j < s.bamboo.length; j++) {
    if (s.bamboo[j] && !hits.some((h) => at(s, h.x, h.y) === j && !h.edge)) s.bamboo[j] = 0;
  }
  s.digs += 1;
  return s;
}

// ---------------------------------------------------------------- goals

export const housesLeft = (s: State): number => s.houses.reduce((n, h) => n + (h.lost ? 0 : 1), 0);
export const housesLost = (s: State): number => s.houses.length - housesLeft(s);

export function ghatIsWet(s: State): boolean {
  const mask = riverMask(s);
  return s.fixed.some(
    (f) =>
      f.kind === 'ghat' && !f.lost &&
      ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(
        ([dx, dy]) => inside(s, f.x + dx, f.y + dy) && mask[at(s, f.x + dx, f.y + dy)],
      ),
  );
}
