import { expect, test } from '@playwright/test';
import { open, watch } from './helpers.ts';

/** Nobody listens to a test, so it checks what can be measured: every sound is heard, ends, and does not clip. */
test('every sound is audible, finite and does not clip', async ({ page }) => {
  await open(page);
  test.skip(await page.evaluate(() => !('AudioContext' in window)), 'Playwright\'s WebKit for Windows has no Web Audio');
  const out = await page.evaluate(async () => {
    const { Kit, musicStep } = (window as any).__audio;
    const names = ['tap', 'bamboo', 'unbamboo', 'grass', 'dig', 'lift', 'drop', 'no', 'win', 'lose', 'star', 'award', 'rain', 'rainEnd', 'hold', 'break', 'splash', 'cut', 'lost', 'rice', 'silt', 'thunder'];
    const run = async (seconds: number, make: (ctx: OfflineAudioContext, kit: any, out: GainNode) => void) => {
      const ctx = new OfflineAudioContext(1, 44100 * seconds, 44100);
      const g = ctx.createGain();
      g.gain.value = 0.72; // sound volume at its default
      g.connect(ctx.destination);
      make(ctx, new Kit(ctx, g), g);
      const d = (await ctx.startRendering()).getChannelData(0);
      let peak = 0, sum = 0, bad = 0, tail = 0;
      for (let i = 0; i < d.length; i++) {
        const v = Math.abs(d[i]!);
        if (!Number.isFinite(v)) bad++;
        peak = Math.max(peak, v);
        sum += v * v;
        if (i > d.length - 4410) tail = Math.max(tail, v);
      }
      return { peak, rms: Math.sqrt(sum / d.length), bad, tail };
    };
    const res: Record<string, { peak: number; rms: number; bad: number; tail: number }> = {};
    for (const n of names) res[n] = await run(6, (_c, k) => k.play(n, 0.05, 2));
    res.music = await run(27, (ctx, k, g) => { g.gain.value = 0.25; for (let i = 0; i < 64; i++) musicStep(k, g, 0.05 + i * 0.42, i, 196, [4, 5, 7, -1, 6, 5, 4, -1]); void ctx; });
    return res;
  });
  console.table(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { peak: +v.peak.toFixed(2), rms: +v.rms.toFixed(3) }])));
  for (const [name, v] of Object.entries(out)) {
    expect(v.bad, name).toBe(0);
    expect(v.peak, `${name} can be heard`).toBeGreaterThan(0.03);
    expect(v.peak, `${name} does not clip`).toBeLessThan(1);
    if (name !== 'music') expect(v.tail, `${name} ends`).toBeLessThan(0.02);
  }
});

test('sound starts with the first tap and sleeps in the background', async ({ page }) => {
  const clean = watch(page);
  await open(page);
  test.skip(await page.evaluate(() => !('AudioContext' in window)), 'Playwright\'s WebKit for Windows has no Web Audio');
  expect(await page.evaluate(() => (window as any).__app.sounds.ctx)).toBeNull();
  await page.getByRole('button', { name: 'Awards' }).click();
  await page.waitForFunction(() => (window as any).__app.sounds.ctx?.state === 'running');
  await page.evaluate(() => (window as any).__app.sleep());
  await page.waitForFunction(() => (window as any).__app.sounds.ctx?.state === 'suspended');
  expect(await page.evaluate(() => (window as any).__app.sounds.timer)).toBeUndefined();
  await page.evaluate(() => (window as any).__app.wake());
  await page.waitForFunction(() => (window as any).__app.sounds.ctx?.state === 'running');
  clean();
});
