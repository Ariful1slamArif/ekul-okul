/** Computer players. Used to prove levels can be won, to measure difficulty, and to give hints. */
import { LAND, act, at, cloneState, computeHits, digTargets, flood, handsLeft, harvestFor, housesLeft, inside, moveTargets, riverMask } from './rules.ts';
import type { Action, State } from './rules.ts';
import { judge, starCount, stars } from './level.ts';
import type { LevelDef } from './level.ts';
import type { Rng } from './rng.ts';

export interface Turn {
  state: State;
  actions: Action[];
}

const keyOf = (s: State): string =>
  s.river.xs.join() + '|' + s.river.ys.join() + '|' + s.bamboo.join('') + '|' + s.grass.join('') + '|' +
  s.houses.map((h) => (h.lost ? 'x' : h.x + ',' + h.y)).join(';') + '|' + s.land.join('') + '|' + s.rice;

/** All sensible ways to spend hands on bamboo, grass and digging this year. */
export function bankPlans(s: State, max = 60): Turn[] {
  const out: Turn[] = [{ state: s, actions: [] }];
  const seen = new Set([keyOf(s)]);
  for (let i = 0; i < out.length && out.length < max; i++) {
    const cur = out[i]!;
    const opts: Action[] = [];
    for (const h of computeHits(cur.state)) {
      if (h.edge || h.held) continue;
      opts.push({ t: 'bamboo', x: h.x, y: h.y });
      opts.push({ t: 'grass', x: h.x, y: h.y });
      if (h.axis === 'y') {
        for (const dx of [-1, 1]) opts.push({ t: 'grass', x: h.x + dx, y: h.y });
      }
    }
    if (cur.state.digs === 0) for (const c of digTargets(cur.state)) opts.push({ t: 'dig', x: c.x, y: c.y });
    for (const a of opts) {
      const n = act(cur.state, a);
      if (!n) continue;
      const k = keyOf(n);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ state: n, actions: [...cur.actions, a] });
    }
  }
  return out;
}

/** Spends the remaining hands on carrying houses: first out of danger, then towards fresh silt. */
export function carryHouses(turn: Turn, spread = 1): Turn[] {
  let list: Turn[] = [turn];
  const base = turn.state;
  if (!base.tools.includes('move')) return list;
  const next = flood(base);
  const after = next.state;
  const mask = riverMask(after);
  const doomed = new Set(next.report.lostHouses);
  const value = (x: number, y: number, id: number): number => {
    const i = at(after, x, y);
    if (mask[i] || after.land[i] !== LAND) return -1;
    if (next.report.eroded.some((c) => c.x === x && c.y === y)) return -1;
    const h = { id, x, y, ox: x, oy: y, lost: false };
    let v = harvestFor(after, h, (j) => after.age[j] === 0, mask).total;
    // cells next to the new river are likely to be hit next
    for (const hit of computeHits(after)) if (Math.abs(hit.x - x) + Math.abs(hit.y - y) <= 1) v -= 0.4;
    return v;
  };
  const order = base.houses.filter((h) => !h.lost).sort((a, b) => Number(doomed.has(b.id)) - Number(doomed.has(a.id)));
  for (const h of order) {
    const grown: Turn[] = [];
    for (const t of list) {
      const now = doomed.has(h.id) ? -1 : value(h.x, h.y, h.id);
      const options = moveTargets(t.state, h.id)
        .map((c) => ({ c, v: value(c.x, c.y, h.id) }))
        .filter((o) => o.v > now)
        .sort((a, b) => b.v - a.v)
        .slice(0, spread);
      if (!doomed.has(h.id) || !options.length || handsLeft(t.state) < 1) grown.push(t);
      for (const o of options) {
        const a: Action = { t: 'move', id: h.id, x: o.c.x, y: o.c.y };
        const n = act(t.state, a);
        if (n) grown.push({ state: n, actions: [...t.actions, a] });
      }
      if (!grown.length) grown.push(t);
    }
    list = grown.slice(0, 24);
  }
  return list;
}

export function rate(s: State): number {
  let v = s.rice + housesLeft(s) * 12 + s.lakes * 3;
  const mask = riverMask(s);
  for (const h of s.houses) {
    if (h.lost) continue;
    // a little room to retreat is worth something
    let dry = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (inside(s, h.x + dx, h.y + dy) && !mask[at(s, h.x + dx, h.y + dy)]) dry++;
    }
    v += dry * 0.15;
  }
  for (const f of s.fixed) if (f.lost && f.kind !== 'banyan') v -= 200;
  return v;
}

export interface Solution {
  turns: Action[][];
  state: State;
  stars: number;
}

/** Beam search over the whole level. Returns the best finished run it finds. */
export function solve(def: LevelDef, start: State, width = 40): Solution | null {
  interface Node { s: State; turns: Action[][] }
  let beam: Node[] = [{ s: cloneState(start), turns: [] }];
  let best = null as Solution | null;
  const goalBonus = (s: State): number => {
    if (def.goal.kind !== 'ghat') return 0;
    const g = s.fixed.find((f) => f.kind === 'ghat');
    if (!g) return 0;
    let d = 99;
    riverMask(s).forEach((m, i) => {
      if (m) d = Math.min(d, Math.abs((i % s.w) - g.x) + Math.abs(Math.floor(i / s.w) - g.y));
    });
    return -d * 8;
  };
  for (let y = start.year; y < def.years && beam.length; y++) {
    const grown = new Map<string, Node & { v: number }>();
    for (const n of beam) {
      for (const p of bankPlans(n.s)) {
        for (const t of carryHouses(p, 2)) {
          const { state } = flood(t.state);
          const turns = [...n.turns, t.actions];
          const j = judge(def, state);
          if (j.outcome === 'lost') continue;
          if (j.outcome === 'won') {
            const c = starCount(stars(def, state));
            if (!best || c > best.stars || (c === best.stars && state.rice > best.state.rice)) best = { turns, state, stars: c };
            if (def.goal.kind !== 'keep') continue;
          }
          const k = keyOf(state);
          if (!grown.has(k)) grown.set(k, { s: state, turns, v: rate(state) + goalBonus(state) });
        }
      }
    }
    if (best?.stars === 3) return best;
    beam = [...grown.values()].sort((a, b) => b.v - a.v).slice(0, width);
  }
  return best;
}

/**
 * Plays one year the way a person might: it looks one flood ahead, and with
 * chance `slip` it picks a random plan instead of the best one it can see.
 */
export function playYear(s: State, rng: Rng, slip: number): Turn {
  const plans = bankPlans(s, 40).flatMap((p) => carryHouses(p, 1));
  if (rng() < slip) return plans[Math.floor(rng() * plans.length)]!;
  let best = plans[0]!;
  let bv = -Infinity;
  for (const p of plans) {
    const v = rate(flood(p.state).state) + rng() * 0.01;
    if (v > bv) {
      bv = v;
      best = p;
    }
  }
  return best;
}

export function playLevel(def: LevelDef, start: State, rng: Rng, slip: number): { won: boolean; stars: number; state: State } {
  let s = cloneState(start);
  for (let y = 0; y < def.years; y++) {
    s = flood(playYear(s, rng, slip).state).state;
    const j = judge(def, s);
    if (j.outcome !== 'on') return { won: j.outcome === 'won', stars: starCount(stars(def, s)), state: s };
  }
  return { won: false, stars: 0, state: s };
}
