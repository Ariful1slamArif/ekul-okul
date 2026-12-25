/**
 * The river is a chain of straight reaches: down, across, down, across ... down.
 *
 *   xs[i]  column of the i-th "down" reach
 *   ys[i]  row of the "across" reach that joins xs[i] to xs[i + 1]
 *
 * So xs has exactly one more entry than ys. Every bank movement is a change of
 * one number by one, which keeps the rules exact and the animation trivial.
 */
export interface River {
  xs: number[];
  ys: number[];
}

export interface Cell {
  x: number;
  y: number;
}

export const cloneRiver = (r: River): River => ({ xs: r.xs.slice(), ys: r.ys.slice() });

/** All cells the river covers, from the top edge to the bottom edge, in flow order. */
export function riverCells(r: River, h: number): Cell[] {
  const out: Cell[] = [];
  const n = r.ys.length;
  let y = 0;
  for (let i = 0; i <= n; i++) {
    const x = r.xs[i]!;
    const yEnd = i < n ? r.ys[i]! : h - 1;
    for (; y <= yEnd; y++) out.push({ x, y });
    y = yEnd;
    if (i < n) {
      const nx = r.xs[i + 1]!;
      const d = Math.sign(nx - x);
      for (let cx = x + d; d !== 0 && cx !== nx; cx += d) out.push({ x: cx, y });
      // the corner cell at nx is added by the next "down" reach, which starts on this row
    }
  }
  return out;
}

export interface Cut {
  /** cells left behind as a lake */
  cells: Cell[];
  /** column where the river broke through */
  at: Cell;
}

/**
 * Removes zero-length reaches and lets touching arms break through.
 * Two arms touch when a down reach of length one joins two across reaches
 * that run in opposite directions.
 */
export function settleRiver(r: River): Cut[] {
  const cuts: Cut[] = [];
  const { xs, ys } = r;
  for (let guard = 0; guard < 64; guard++) {
    let changed = false;
    for (let i = 0; i < ys.length; i++) {
      if (xs[i] === xs[i + 1]) {
        xs.splice(i + 1, 1);
        ys.splice(i, 1);
        changed = true;
        break;
      }
    }
    if (changed) continue;
    for (let i = 1; i < ys.length; i++) {
      const above = ys[i - 1]!;
      const below = ys[i]!;
      if (below === above) {
        xs.splice(i, 1);
        ys.splice(i, 1);
        changed = true;
        break;
      }
      const x0 = xs[i - 1]!;
      const x1 = xs[i]!;
      const x2 = xs[i + 1]!;
      const opposite = Math.sign(x1 - x0) === -Math.sign(x2 - x1);
      if (below - above === 1 && opposite) {
        const near = Math.abs(x1 - x0) <= Math.abs(x1 - x2) ? x0 : x2;
        const d = Math.sign(x1 - near);
        const cells: Cell[] = [];
        for (let x = near + d; x !== x1 + d; x += d) cells.push({ x, y: above }, { x, y: below });
        cuts.push({ cells, at: { x: near, y: above } });
        xs[i] = near;
        changed = true;
        break;
      }
    }
    if (!changed) break;
  }
  return cuts;
}

/** A neck is one row of land between two arms. Digging it cuts the loop off. */
export interface Neck {
  /** index into xs of the down reach that would be bypassed */
  reach: number;
  y: number;
  /** columns where a dig is possible */
  cols: number[];
}

export function findNecks(r: River): Neck[] {
  const out: Neck[] = [];
  for (let i = 1; i < r.ys.length; i++) {
    const above = r.ys[i - 1]!;
    const below = r.ys[i]!;
    if (below - above !== 2) continue;
    const x0 = r.xs[i - 1]!;
    const x1 = r.xs[i]!;
    const x2 = r.xs[i + 1]!;
    if (Math.sign(x1 - x0) !== -Math.sign(x2 - x1)) continue;
    const near = Math.abs(x1 - x0) <= Math.abs(x1 - x2) ? x0 : x2;
    const d = Math.sign(x1 - near);
    const cols: number[] = [];
    for (let x = near; x !== x1; x += d) cols.push(x);
    out.push({ reach: i, y: above + 1, cols });
  }
  return out;
}
