import { LAND, baseMods, ghatIsWet, housesLeft, housesLost } from './rules.ts';
import type { FixedKind, Goal, State, Tool, YearPlan } from './rules.ts';

export type Star3 = { rice: number } | { by: number };

export interface LevelDef {
  id: string;
  chapter: number;
  xs: number[];
  ys: number[];
  houses: [number, number][];
  fixed?: [FixedKind, number, number][];
  /** cells that already hold rooted grass */
  grass?: [number, number][];
  hands: number;
  years: number;
  plan?: YearPlan[];
  tools: Tool[];
  goal: Goal;
  /** fewer houses than this and the level is lost */
  keep: number;
  star3: Star3;
}

export const BOARD_W = 7;
export const BOARD_H = 9;

export function startLevel(def: LevelDef): State {
  const n = BOARD_W * BOARD_H;
  const zero = () => new Array<number>(n).fill(0);
  const grass = zero();
  for (const [x, y] of def.grass ?? []) grass[y * BOARD_W + x] = 2;
  return {
    w: BOARD_W,
    h: BOARD_H,
    river: { xs: def.xs.slice(), ys: def.ys.slice() },
    land: new Array<number>(n).fill(LAND),
    age: zero(),
    grass,
    bamboo: zero(),
    houses: def.houses.map(([x, y], id) => ({ id, x, y, ox: x, oy: y, lost: false })),
    fixed: (def.fixed ?? []).map(([kind, x, y]) => ({ kind, x, y, lost: false })),
    hands: def.hands,
    mods: baseMods(),
    digs: 0,
    planted: 0,
    year: 0,
    rice: 0,
    lakes: 0,
    plan: Array.from({ length: def.years + 1 }, (_, i) => def.plan?.[i] ?? {}),
    tools: def.tools,
  };
}

export type Outcome = 'on' | 'won' | 'lost';
export type LoseReason = 'houses' | 'school' | 'ghat' | 'time' | '';

export function judge(def: LevelDef, s: State): { outcome: Outcome; reason: LoseReason } {
  for (const f of s.fixed) {
    if (f.lost && f.kind === 'school') return { outcome: 'lost', reason: 'school' };
    if (f.lost && f.kind === 'ghat') return { outcome: 'lost', reason: 'ghat' };
  }
  if (housesLeft(s) < def.keep) return { outcome: 'lost', reason: 'houses' };
  const g = def.goal;
  const done = s.year >= def.years;
  if (g.kind === 'keep') return done ? { outcome: 'won', reason: '' } : { outcome: 'on', reason: '' };
  const reached =
    g.kind === 'rice' ? s.rice >= g.rice :
    g.kind === 'lakes' ? s.lakes >= g.lakes :
    s.year > 0 && ghatIsWet(s);
  if (reached) return { outcome: 'won', reason: '' };
  return done ? { outcome: 'lost', reason: 'time' } : { outcome: 'on', reason: '' };
}

/** [goal reached, no house lost, bonus target] */
export function stars(def: LevelDef, s: State): [boolean, boolean, boolean] {
  if (judge(def, s).outcome !== 'won') return [false, false, false];
  const third = 'rice' in def.star3 ? s.rice >= def.star3.rice : s.year <= def.star3.by;
  return [true, housesLost(s) === 0, third];
}

export const starCount = (st: readonly boolean[]): number => st.filter(Boolean).length;
