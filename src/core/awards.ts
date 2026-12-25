import type { Run } from './endless.ts';
import type { LevelDef } from './level.ts';
import { housesLeft } from './rules.ts';
import type { FloodReport } from './rules.ts';
import type { SaveData } from '../save.ts';

export const AWARDS = [
  'first', 'r1', 'r2', 'r3', 'r4', 'r5', 'river18', 'stars45', 'stars90', 'nobamboo', 'hold3', 'feast', 'lakes10', 'great',
  'end20', 'rice300', 'village', 'daily5',
] as const;
export type AwardId = (typeof AWARDS)[number];

export interface Moment {
  report?: FloodReport;
  wonLevel?: { def: LevelDef; bambooUsed: number };
  run?: Run;
}

export const totalStars = (s: SaveData): number =>
  Object.values(s.levels).reduce((n, l) => n + l.stars.filter(Boolean).length, 0);

/** Awards newly earned at this moment. */
export function newAwards(s: SaveData, m: Moment, levels: readonly LevelDef[]): AwardId[] {
  const won = (id: string) => (s.levels[id]?.wins ?? 0) > 0;
  const riverIds = (c: number) => levels.filter((l) => l.chapter === c).map((l) => l.id);
  const starsOn = (c: number) => riverIds(c).reduce((n, id) => n + (s.levels[id]?.stars.filter(Boolean).length ?? 0), 0);
  const stars = totalStars(s);
  const r = m.report;
  const tests: Record<AwardId, boolean> = {
    first: s.stats.floods >= 1,
    r1: riverIds(1).every(won), r2: riverIds(2).every(won), r3: riverIds(3).every(won), r4: riverIds(4).every(won), r5: riverIds(5).every(won),
    river18: [1, 2, 3, 4, 5].some((c) => starsOn(c) >= 18),
    stars45: stars >= 45,
    stars90: stars >= 90,
    nobamboo: !!m.wonLevel && m.wonLevel.bambooUsed === 0 && m.wonLevel.def.years >= 4,
    hold3: !!r && r.hits.filter((h) => h.held && !h.edge).length >= 3,
    feast: !!r && r.harvest.some((h) => h.total >= 6),
    lakes10: s.stats.lakes >= 10,
    great: !!r && r.big >= 2 && r.lostHouses.length === 0 && r.lostFixed.length === 0,
    end20: m.run?.mode === 'endless' && m.run.state.year >= 20,
    rice300: m.run?.mode === 'endless' && m.run.state.rice >= 300,
    village: m.run?.mode === 'endless' && housesLeft(m.run.state) >= 8,
    daily5: s.daily.days >= 5,
  };
  return AWARDS.filter((a) => tests[a] && !(a in s.awards));
}
