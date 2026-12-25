import { computeHits, digTargets, flood, moveTargets } from '../core/rules.ts';
import type { State } from '../core/rules.ts';
import type { Key } from '../i18n/index.ts';

export interface Hand { x: number; y: number; kind: 'tap' | 'drag'; tx: number; ty: number }
export type Until = 'tap' | 'move' | 'bamboo' | 'grass' | 'dig' | 'flood' | 'act';
export interface Step {
  key: Key;
  /** year the step belongs to */
  year: number;
  until: Until;
  hand?: (s: State) => Hand | null;
  glow?: 'flood' | 'grass' | 'dig';
}

const tapHit = (s: State): Hand | null => {
  const h = computeHits(s).find((q) => !q.edge && !q.held);
  return h ? { x: h.x - h.dx * 0.62, y: h.y - h.dy * 0.62, kind: 'tap', tx: 0, ty: 0 } : null;
};

const dragDoomed = (s: State): Hand | null => {
  const id = flood(s).report.lostHouses[0];
  const h = s.houses.find((q) => q.id === id);
  if (!h) return null;
  const wash = flood(s).report.eroded;
  const spot = moveTargets(s, h.id).find((c) => c.y > h.y && !wash.some((e) => e.x === c.x && e.y === c.y));
  return spot ? { x: h.x, y: h.y, kind: 'drag', tx: spot.x, ty: spot.y } : null;
};

const tapDig = (s: State): Hand | null => {
  const c = digTargets(s)[0];
  return c ? { x: c.x, y: c.y, kind: 'tap', tx: 0, ty: 0 } : null;
};

export const LESSONS: Record<string, Step[]> = {
  '1-1': [
    { key: 'l.1-1.a', year: 0, until: 'tap' },
    { key: 'l.1-1.b', year: 0, until: 'move', hand: dragDoomed },
    { key: 'l.1-1.c', year: 0, until: 'flood', glow: 'flood' },
    { key: 'l.1-1.d', year: 1, until: 'flood' },
  ],
  '1-2': [
    { key: 'l.1-2.a', year: 0, until: 'bamboo', hand: tapHit },
    { key: 'l.1-2.b', year: 0, until: 'flood', glow: 'flood' },
  ],
  '1-3': [{ key: 'l.1-3.a', year: 0, until: 'act' }],
  '1-4': [{ key: 'l.1-4.a', year: 0, until: 'act' }],
  '2-1': [{ key: 'l.2-1.a', year: 0, until: 'grass', glow: 'grass' }],
  '2-3': [{ key: 'l.2-3.a', year: 0, until: 'act' }],
  '2-4': [{ key: 'l.2-4.a', year: 0, until: 'act' }],
  '3-1': [
    { key: 'l.3-1.a', year: 0, until: 'dig', hand: tapDig, glow: 'dig' },
    { key: 'l.3-1.b', year: 0, until: 'flood' },
  ],
  '3-3': [{ key: 'l.3-3.a', year: 0, until: 'act' }],
  '4-1': [{ key: 'l.4-1.a', year: 0, until: 'act' }],
};
