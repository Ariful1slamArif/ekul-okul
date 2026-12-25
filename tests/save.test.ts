import { describe, expect, it } from 'vitest';
import { SAVE_VERSION, SaveFile, checksum, clean, freshSave, memoryStore, unwrap, wrap } from '../src/save.ts';
import { startRun } from '../src/core/endless.ts';

const A = 'ekul-okul.save.a';
const B = 'ekul-okul.save.b';

function played() {
  const store = memoryStore();
  const f = new SaveFile(store);
  f.data.levels['1-1'] = { stars: [true, true, false], rice: 5, wins: 1, plays: 2 };
  f.flush();
  f.data.levels['1-2'] = { stars: [true, false, false], rice: 3, wins: 1, plays: 1 };
  f.data.endless.run = startRun('endless', 5);
  f.flush();
  return store;
}

describe('save file', () => {
  it('starts new when nothing is stored', () => {
    expect(new SaveFile(memoryStore()).note).toBe('new');
    expect(new SaveFile(null).note).toBe('memory');
  });

  it('comes back complete after a restart', () => {
    const f = new SaveFile(played());
    expect(f.note).toBe('ok');
    expect(Object.keys(f.data.levels)).toEqual(['1-1', '1-2']);
    expect(f.data.endless.run).toEqual(startRun('endless', 5));
  });

  it('uses the backup when the newest copy is damaged', () => {
    for (const damage of [(t: string) => t.slice(0, t.length / 2), () => 'garbage', (t: string) => t.replace('1-2', '1-3'), () => '']) {
      const store = played();
      const [a, b] = [unwrap(store.get(A))!, unwrap(store.get(B))!];
      const newest = a.seq > b.seq ? A : B;
      store.set(newest, damage(store.get(newest)!));
      const f = new SaveFile(store);
      expect(f.data.levels['1-1']?.stars).toEqual([true, true, false]);
      expect(f.data.levels['1-2']).toBeUndefined();
      expect(f.note).toBe('recovered');
    }
  });

  it('starts again but keeps the old text when both copies are damaged', () => {
    const store = played();
    store.set(A, '{"half":');
    store.set(B, 'zzz');
    const f = new SaveFile(store);
    expect(f.note).toBe('lost');
    expect(f.data.levels).toEqual({});
    expect(store.get('ekul-okul.save.broken')).toBe('{"half":');
  });

  it('prefers a newer native copy when web storage was cleared', () => {
    const d = freshSave();
    d.stats.floods = 77;
    const f = new SaveFile(memoryStore(), wrap(d, 40));
    expect(f.data.stats.floods).toBe(77);
  });

  it('does not open a save from a newer version of the game', () => {
    const body = JSON.stringify(freshSave());
    expect(unwrap(JSON.stringify({ app: 'ekul-okul', v: SAVE_VERSION + 1, seq: 1, sum: checksum(body), data: body }))).toBeNull();
  });

  it('keeps good parts and drops bad parts', () => {
    const c = clean({
      settings: { lang: 'bn', music: 9, buzz: 'yes' },
      levels: { '1-1': { stars: [true, 'x', true], rice: -4 }, '../../x': {}, '2-2': 7 },
      stats: { floods: 12, rice: NaN },
      endless: { best: 50, run: { mode: 'endless', state: { w: 7 } } },
    });
    expect(c.settings).toMatchObject({ lang: 'bn', music: 0.6, buzz: true });
    expect(c.levels).toEqual({ '1-1': { stars: [true, false, true], rice: 0, wins: 0, plays: 0 } });
    expect(c.stats.floods).toBe(12);
    expect(c.stats.rice).toBe(0);
    expect(c.endless).toEqual({ best: 50, bestYears: 0, run: null });
  });

  it('survives storage that throws when full', () => {
    const store = memoryStore();
    store.set = () => { throw new Error('QuotaExceededError'); };
    const f = new SaveFile(store);
    f.flush();
    expect(f.failed).toBe(true);
  });

  it('erases both copies on reset and keeps the settings', () => {
    const store = played();
    const f = new SaveFile(store);
    f.data.settings.lang = 'bn';
    f.reset(f.data.settings);
    for (const k of [A, B]) {
      expect(unwrap(store.get(k))!.data.levels).toEqual({});
      expect(unwrap(store.get(k))!.data.settings.lang).toBe('bn');
    }
  });
});
