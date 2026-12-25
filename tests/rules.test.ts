import { describe, expect, it } from 'vitest';
import { judge, startLevel, stars } from '../src/core/level.ts';
import type { LevelDef } from '../src/core/level.ts';
import { LAKE, SILT, act, at, computeHits, flood, handsLeft, housesLeft } from '../src/core/rules.ts';

const base: LevelDef = {
  id: 't', chapter: 1, xs: [3, 5], ys: [4], houses: [[4, 5], [1, 1]], hands: 3, years: 3,
  tools: ['bamboo', 'grass', 'dig', 'move'], goal: { kind: 'keep', houses: 2 }, keep: 1, star3: { rice: 6 },
};
const make = (o: Partial<LevelDef> = {}) => startLevel({ ...base, ...o });

describe('what a flood does', () => {
  it('breaks the outer bank and builds silt on the inner one', () => {
    const { report, state } = flood(make());
    expect(report.to).toEqual({ xs: [3, 5], ys: [5] });
    expect(report.eroded.map((c) => [c.x, c.y])).toEqual([[4, 5], [3, 5]].sort((a, b) => a[0]! - b[0]!));
    expect(report.silt.map((c) => [c.x, c.y])).toEqual([[4, 4], [5, 4]]);
    expect(state.land[at(state, 4, 4)]).toBe(SILT);
    expect(report.lostHouses).toEqual([0]);
  });

  it('gives the same preview every time', () => {
    const s = make();
    expect(flood(s)).toEqual(flood(s));
    expect(s.year).toBe(0);
  });

  it('holds when bamboo matches the force, and hands the force on downstream', () => {
    let s = make({ xs: [2, 4], ys: [1], houses: [[3, 2]] });
    expect(computeHits(s).map((h) => h.force)).toEqual([1]);
    s = act(s, { t: 'bamboo', x: 2, y: 2 })!;
    const hits = computeHits(s);
    expect(hits[0]!.held).toBe(true);
    expect(hits[1]).toMatchObject({ x: 5, y: 1, own: 0, carried: 1, force: 1, held: false });
    const { state } = flood(s);
    expect(housesLeft(state)).toBe(1);
    expect(state.river).toEqual({ xs: [2, 5], ys: [1] });
    expect(state.bamboo.every((b) => b === 0), 'bamboo lasts one flood').toBe(true);
  });

  it('refuses more bamboo than a bend needs', () => {
    let s = make({ xs: [2, 4], ys: [1] });
    s = act(s, { t: 'bamboo', x: 2, y: 2 })!;
    expect(act(s, { t: 'bamboo', x: 2, y: 2 })).toBeNull();
    expect(act(s, { t: 'bamboo', x: 0, y: 8 })).toBeNull();
  });

  it('makes every running bend one stronger in a big flood', () => {
    const calm = computeHits(make({ xs: [2, 4], ys: [1] }));
    const big = computeHits(make({ xs: [2, 4], ys: [1], plan: [{ big: 1 }] }));
    expect(calm.map((h) => h.force)).toEqual([1]);
    expect(big.map((h) => h.own)).toEqual([2, 1]);
  });

  it('roots grass after one flood', () => {
    let s = make({ xs: [2, 4], ys: [1], houses: [[0, 8]] });
    s = act(s, { t: 'grass', x: 2, y: 3 })!;
    expect(s.grass[at(s, 2, 3)]).toBe(1);
    s = flood(s).state; // river moves down to row 2
    expect(s.grass[at(s, 2, 3)]).toBe(2);
    const hit = computeHits(s).find((h) => h.x === 2 && h.y === 3)!;
    expect(hit.hold).toBe(1);
  });

  it('makes silt firm enough for a house after two more floods', () => {
    let s = flood(make({ xs: [3, 5], ys: [4], houses: [[1, 1]] })).state;
    const i = at(s, 5, 4);
    expect([s.land[i], s.age[i]]).toEqual([SILT, 0]);
    s = flood(s).state;
    expect([s.land[i], s.age[i]]).toEqual([SILT, 1]);
    s = flood(s).state;
    expect(s.land[i]).toBe(0);
  });

  it('moves the entry of the river when the calendar says so', () => {
    const { state, report } = flood(make({ xs: [3, 5], ys: [4], houses: [], plan: [{ shift: 1 }] }));
    expect(report.shifted).toBe(true);
    expect(state.river.xs[0]).toBe(1);
  });
});

describe('actions', () => {
  it('charges one hand per moved house and gives it back when the house returns', () => {
    let s = make();
    s = act(s, { t: 'move', id: 0, x: 4, y: 7 })!;
    expect(handsLeft(s)).toBe(2);
    s = act(s, { t: 'move', id: 0, x: 3, y: 7 })!;
    expect(handsLeft(s)).toBe(2);
    s = act(s, { t: 'move', id: 0, x: 4, y: 5 })!;
    expect(handsLeft(s)).toBe(3);
  });

  it('does not carry a house across the river without boats', () => {
    const s = make();
    expect(act(s, { t: 'move', id: 0, x: 6, y: 5 })).toBeNull();
    const b = make();
    b.mods.boats = true;
    expect(act(b, { t: 'move', id: 0, x: 6, y: 5 })).not.toBeNull();
  });

  it('digs a neck and turns the loop into a lake that feeds nearby houses', () => {
    let s = make({ xs: [1, 5, 2], ys: [2, 4], houses: [[4, 3]] });
    s = act(s, { t: 'dig', x: 2, y: 3 })!;
    expect(s.river).toEqual({ xs: [1, 2], ys: [2] });
    expect(s.lakes).toBe(1);
    expect(s.land[at(s, 5, 3)]).toBe(LAKE);
    expect(handsLeft(s)).toBe(1);
    expect(act(s, { t: 'dig', x: 2, y: 3 })).toBeNull();
    const { report } = flood(s);
    expect(report.harvest[0]!.lake).toBe(2);
  });

  it('never changes the state it was given', () => {
    const s = make();
    const copy = JSON.stringify(s);
    act(s, { t: 'move', id: 0, x: 4, y: 7 });
    act(s, { t: 'grass', x: 0, y: 0 });
    flood(s);
    expect(JSON.stringify(s)).toBe(copy);
  });
});

describe('goals', () => {
  it('wins a keep level only when the years are over', () => {
    const def: LevelDef = { ...base, houses: [[0, 0], [6, 0]], years: 2 };
    let s = startLevel(def);
    s = flood(s).state;
    expect(judge(def, s).outcome).toBe('on');
    s = flood(s).state;
    expect(judge(def, s).outcome).toBe('won');
    expect(stars(def, s)[1]).toBe(true);
  });

  it('loses when the school is swept away', () => {
    const def: LevelDef = { ...base, houses: [[0, 0]], fixed: [['school', 4, 5]] };
    expect(judge(def, flood(startLevel(def)).state)).toEqual({ outcome: 'lost', reason: 'school' });
  });
});
