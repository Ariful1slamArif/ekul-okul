import raw from './levels.json';
import type { LevelDef } from './level.ts';
import type { SaveData } from '../save.ts';

export const LEVELS = raw as unknown as readonly LevelDef[];
export const CHAPTERS = [1, 2, 3, 4, 5] as const;
export const WINS_TO_OPEN = 4;

export const levelById = (id: string): LevelDef | undefined => LEVELS.find((l) => l.id === id);
export const levelsOf = (chapter: number): LevelDef[] => LEVELS.filter((l) => l.chapter === chapter);
export const winsOn = (s: SaveData, chapter: number): number => levelsOf(chapter).filter((l) => (s.levels[l.id]?.wins ?? 0) > 0).length;

export const riverOpen = (s: SaveData, chapter: number): boolean => chapter === 1 || winsOn(s, chapter - 1) >= WINS_TO_OPEN;

/** On an open river the next two unwon levels can be played, so one hard level never stops anyone. */
export function levelOpen(s: SaveData, id: string): boolean {
  const def = levelById(id);
  if (!def || !riverOpen(s, def.chapter)) return false;
  let unwon = 0;
  for (const l of levelsOf(def.chapter)) {
    const won = (s.levels[l.id]?.wins ?? 0) > 0;
    if (l.id === id) return won || unwon < (def.chapter === 1 ? 1 : 2);
    if (!won) unwon++;
  }
  return false;
}

/** The level "Continue" should open: the first unwon one that is open. */
export function nextLevel(s: SaveData, after?: string): LevelDef | undefined {
  const from = after ? LEVELS.findIndex((l) => l.id === after) + 1 : 0;
  const open = (l: LevelDef) => levelOpen(s, l.id);
  const fresh = (l: LevelDef) => (s.levels[l.id]?.wins ?? 0) === 0;
  return LEVELS.slice(from).find((l) => open(l) && fresh(l)) ?? LEVELS.find((l) => open(l) && fresh(l)) ?? (after ? LEVELS[from] : LEVELS.at(-1));
}
