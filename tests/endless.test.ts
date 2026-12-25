import { describe, expect, it } from 'vitest';
import { BOON_LIMIT, DAILY_YEARS, LANTERNS, dailySeed, dayKey, lanternsLeft, milestoneAt, offerBoons, runOver, startRun, takeBoon } from '../src/core/endless.ts';
import { playYear, solve } from '../src/core/bot.ts';
import { levelById } from '../src/core/campaign.ts';
import { startLevel } from '../src/core/level.ts';
import { act, flood, handsTotal, riverMask } from '../src/core/rules.ts';
import { makeRng } from '../src/core/rng.ts';

describe('endless and daily', () => {
  it('gives everyone the same daily river, and a new one the next day', () => {
    const a = startRun('daily', dailySeed('2026-12-25'));
    expect(startRun('daily', dailySeed('2026-12-25'))).toEqual(a);
    expect(startRun('daily', dailySeed('2026-12-26'))).not.toEqual(a);
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('starts every one of 500 rivers with three dry houses', () => {
    for (let i = 0; i < 500; i++) {
      const r = startRun('endless', i * 7919);
      const m = riverMask(r.state);
      expect(r.state.houses).toHaveLength(3);
      for (const h of r.state.houses) expect(m[h.y * r.state.w + h.x]).toBe(false);
    }
  });

  it('ends when the lanterns are out, and the daily after twelve floods', () => {
    const r = startRun('endless', 3);
    expect(lanternsLeft(r)).toBe(LANTERNS);
    r.state.houses.forEach((h) => { h.lost = true; });
    expect(runOver(r)).toBe('lost');
    const d = startRun('daily', 3);
    d.state.year = DAILY_YEARS;
    expect(runOver(d)).toBe('done');
  });

  it('offers three different boons, never above their limit, and the same ones after a reload', () => {
    let r = startRun('endless', 11);
    for (let i = 0; i < 12; i++) {
      const o = offerBoons(r);
      expect(offerBoons(JSON.parse(JSON.stringify(r)))).toEqual(o);
      expect(new Set(o).size).toBe(o.length);
      if (!o.length) break;
      r = takeBoon(r, o[0]!);
      expect(r.nextAt).toBe(milestoneAt(i + 1));
    }
    for (const b of r.boons) expect(r.boons.filter((q) => q === b).length).toBeLessThanOrEqual(BOON_LIMIT[b]);
  });

  it('makes boons do what they say', () => {
    const r = startRun('endless', 4);
    expect(handsTotal(takeBoon(r, 'hands').state)).toBe(handsTotal(r.state) + 1);
    expect(takeBoon(r, 'boats').state.mods.boats).toBe(true);
    expect(takeBoon(r, 'lantern').lanterns).toBe(4);
    expect(takeBoon(r, 'reach').state.mods.reach).toBe(1);
    expect(r.state.mods.hands, 'the old run is not changed').toBe(0);
  });

  it('rewards good play: a careful bot outlasts a careless one', () => {
    const years = (slip: number) => {
      let sum = 0;
      for (let g = 0; g < 12; g++) {
        let r = startRun('endless', g * 991 + 5);
        const rng = makeRng(g);
        while (runOver(r) === 'on' && r.state.year < 40) r = { ...r, state: flood(playYear(r.state, rng, slip).state).state };
        sum += r.state.year;
      }
      return sum / 12;
    };
    expect(years(0.1)).toBeGreaterThan(years(1) + 5);
  }, 30_000);
});

describe('hints', () => {
  it('finds a winning plan from the start, and still from the middle of the level', () => {
    const def = levelById('2-4')!;
    let s = startLevel(def);
    const first = solve(def, s, 8)!;
    expect(first.stars).toBeGreaterThan(0);
    for (const a of first.turns[0]!) s = act(s, a)!;
    s = flood(s).state;
    expect(s.year).toBe(1);
    expect(solve(def, s, 8)!.stars).toBeGreaterThan(0);
  });
});
