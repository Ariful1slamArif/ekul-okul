import { describe, expect, it } from 'vitest';
import { findNecks, riverCells, settleRiver } from '../src/core/river.ts';
import { randomRiver, startRun } from '../src/core/endless.ts';
import { makeRng, pick } from '../src/core/rng.ts';
import { act, at, computeHits, digTargets, flood, grassTargets, handsLeft, moveTargets, riverMask } from '../src/core/rules.ts';
import type { Action, State } from '../src/core/rules.ts';

/** The river must stay one clean line from top to bottom, never touching itself. */
function checkRiver(s: State): void {
  const cells = riverCells(s.river, s.h);
  const must = (ok: boolean, why: string) => { if (!ok) throw new Error(why + ' ' + JSON.stringify(s.river)); };
  must(cells[0]!.y === 0, 'starts at the top');
  must(cells.at(-1)!.y === s.h - 1, 'ends at the bottom');
  const seen = new Set<number>();
  cells.forEach((c, i) => {
    must(c.x >= 0 && c.x < s.w, 'stays on the board');
    const k = at(s, c.x, c.y);
    must(!seen.has(k), 'never crosses itself');
    seen.add(k);
    if (i) must(Math.abs(c.x - cells[i - 1]!.x) + Math.abs(c.y - cells[i - 1]!.y) === 1, 'has no gaps');
  });
  for (let i = 0; i < cells.length; i++) {
    for (let j = i + 3; j < cells.length; j++) {
      const d = Math.abs(cells[i]!.x - cells[j]!.x) + Math.abs(cells[i]!.y - cells[j]!.y);
      must(d > 1, 'arms never touch');
    }
  }
}

function checkThings(s: State): void {
  const mask = riverMask(s);
  const used = new Set<number>();
  for (const h of s.houses) {
    if (h.lost) continue;
    const i = at(s, h.x, h.y);
    if (mask[i]) throw new Error('a standing house is in the river');
    if (used.has(i)) throw new Error('two houses share a plot');
    used.add(i);
  }
  s.land.forEach((l, i) => { if (mask[i] && l !== 0) throw new Error('silt or lake under the river'); });
}

describe('river shape', () => {
  it('lists cells in flow order', () => {
    const c = riverCells({ xs: [1, 3], ys: [2] }, 4);
    expect(c.map((p) => `${p.x}${p.y}`)).toEqual(['10', '11', '12', '22', '32', '33']);
  });

  it('cuts a loop when two arms touch and leaves a lake', () => {
    const r = { xs: [1, 5, 2], ys: [2, 3] };
    const cuts = settleRiver(r);
    expect(cuts).toHaveLength(1);
    expect(cuts[0]!.cells).toHaveLength(6);
    expect(r).toEqual({ xs: [1, 2], ys: [2] });
  });

  it('finds a neck only between arms that run in opposite directions', () => {
    expect(findNecks({ xs: [1, 5, 2], ys: [2, 4] })).toHaveLength(1);
    expect(findNecks({ xs: [1, 3, 5], ys: [2, 4] })).toHaveLength(0);
  });
});

describe('flood rules, random play', () => {
  it('keeps the world valid over thousands of random years', () => {
    const rng = makeRng(20261225);
    let years = 0;
    for (let g = 0; g < 250; g++) {
      let s = startRun('endless', g * 7 + 1).state;
      s.river = randomRiver(rng, 1 + (g % 4));
      s.houses = s.houses.filter((h) => !riverMask(s)[at(s, h.x, h.y)]);
      for (let y = 0; y < 16; y++) {
        for (let k = 0; k < 4; k++) {
          const opts: Action[] = [
            ...computeHits(s).map((h): Action => ({ t: 'bamboo', x: h.x, y: h.y })),
            ...digTargets(s).map((c): Action => ({ t: 'dig', x: c.x, y: c.y })),
            ...grassTargets(s).slice(0, 5).map((c): Action => ({ t: 'grass', x: c.x, y: c.y })),
            ...s.houses.flatMap((h) => moveTargets(s, h.id).slice(0, 3).map((c): Action => ({ t: 'move', id: h.id, ...c }))),
          ];
          if (!opts.length) break;
          const n = act(s, pick(rng, opts));
          if (n) {
            s = n;
            if (handsLeft(s) < 0) throw new Error('spent more hands than there are');
            checkRiver(s);
            checkThings(s);
          }
        }
        const f = flood(s);
        s = f.state;
        years++;
        checkRiver(s);
        checkThings(s);
        const mask = riverMask(s);
        for (const c of f.report.silt) if (mask[at(s, c.x, c.y)]) throw new Error('silt reported on water');
      }
    }
    expect(years).toBe(4000);
  }, 60_000);
});
