import { playYear, solve } from './bot.ts';
import type { LevelDef } from './level.ts';
import type { Action, State } from './rules.ts';

export interface HintAsk { n: number; state: State; def: LevelDef | null }
export interface HintReply { n: number; actions: Action[] | null }

/** The next useful actions from here. An empty list means "ready"; null means no way to win was found. */
export function think({ n, state, def }: HintAsk): HintReply {
  if (!def) return { n, actions: playYear(state, () => 0.5, 0).actions };
  const best = solve(def, state, 8) ?? solve(def, state, 30);
  return { n, actions: best ? best.turns[0]! : null };
}
