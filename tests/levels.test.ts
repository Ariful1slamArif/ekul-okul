import { describe, expect, it } from 'vitest';
import { LEVELS, levelOpen, nextLevel, riverOpen } from '../src/core/campaign.ts';
import { judge, startLevel, starCount, stars } from '../src/core/level.ts';
import { act, at, flood, ghatIsWet, riverMask } from '../src/core/rules.ts';
import type { Action } from '../src/core/rules.ts';
import { freshSave } from '../src/save.ts';
import { bn } from '../src/i18n/bn.ts';
import { en } from '../src/i18n/en.ts';
import solutions from './solutions.json';

const runs = solutions as unknown as Record<string, Action[][]>;

describe('campaign', () => {
  it('has 30 levels in order, each with a name', () => {
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5].flatMap((c) => [1, 2, 3, 4, 5, 6].map((n) => `${c}-${n}`)));
    for (const l of LEVELS) expect(en[l.id as keyof typeof en]).toBeTruthy();
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))('%s starts in a fair position', (_, def) => {
    const s = startLevel(def);
    const mask = riverMask(s);
    const used = new Set<number>();
    for (const o of [...s.houses, ...s.fixed]) {
      const i = at(s, o.x, o.y);
      expect(mask[i]).toBe(false);
      expect(used.has(i)).toBe(false);
      used.add(i);
    }
    expect(judge(def, s).outcome).toBe('on');
    if (def.goal.kind === 'ghat') expect(ghatIsWet(s)).toBe(false);
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))('%s can be won with all three stars', (id, def) => {
    let s = startLevel(def);
    for (const turn of runs[id]!) {
      for (const a of turn) {
        const n = act(s, a);
        expect(n, `${id}: ${JSON.stringify(a)} must be allowed`).not.toBeNull();
        s = n!;
      }
      s = flood(s).state;
    }
    expect(judge(def, s).outcome).toBe('won');
    expect(starCount(stars(def, s))).toBe(3);
  });

  it.each(LEVELS.map((l) => [l.id, l] as const))('%s cannot be won by doing nothing', (_, def) => {
    let s = startLevel(def);
    while (judge(def, s).outcome === 'on') s = flood(s).state;
    expect(judge(def, s).outcome).toBe('lost');
  });

  it('opens rivers and levels step by step', () => {
    const save = freshSave();
    expect(levelOpen(save, '1-1')).toBe(true);
    expect(levelOpen(save, '1-2')).toBe(false);
    expect(riverOpen(save, 2)).toBe(false);
    for (const id of ['1-1', '1-2', '1-3', '1-4']) save.levels[id] = { stars: [true, false, false], rice: 1, wins: 1, plays: 1 };
    expect(riverOpen(save, 2)).toBe(true);
    expect(levelOpen(save, '2-2')).toBe(true);
    expect(levelOpen(save, '2-3')).toBe(false);
    expect(nextLevel(save, '1-4')?.id).toBe('1-5');
  });
});

describe('texts', () => {
  it('has every English text in Bangla, with the same placeholders', () => {
    const marks = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
    for (const k of Object.keys(en) as (keyof typeof en)[]) {
      expect(bn[k], k).toBeTruthy();
      expect(marks(bn[k]), k).toBe(marks(en[k]));
    }
    expect(Object.keys(bn).length).toBe(Object.keys(en).length);
  });
});
