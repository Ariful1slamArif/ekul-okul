/**
 * Measures frame times, start-up and memory in Chromium with the processor slowed down.
 * This is a stand-in for slower phones, not a test on a real phone.
 * Usage: npm run build:test, serve dist-test on port 4174, then: npm run perf
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
interface Row { scene: string; slow: string; fps: number; median: number; p95: number; worst: number; late: number; script: number }
const rows: Row[] = [];
const notes: Record<string, number> = {};

for (const [slow, dpr] of [[1, 2], [4, 2], [6, 2]] as const) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  const t0 = Date.now();
  await page.goto('http://localhost:4174/');
  await page.waitForSelector('.menu');
  notes[`start to menu, ${slow}x slower (ms)`] = Date.now() - t0;

  const measure = async (scene: string, ms: number, during?: () => Promise<void>) => {
    await page.evaluate(() => {
      const w = window as unknown as { __f: number[]; __s: number[]; __on: boolean; __app: { playing: { view: Record<string, unknown> } | null } };
      w.__f = []; w.__s = []; w.__on = true;
      const v = w.__app.playing?.view as undefined | { draw: () => void; __d?: () => void };
      if (v && !v.__d) {
        v.__d = v.draw;
        const real = v.draw.bind(v);
        v.draw = () => { const a = performance.now(); real(); w.__s.push(performance.now() - a); };
      }
      let last = performance.now();
      const f = (t: number) => { w.__f.push(t - last); last = t; if (w.__on) requestAnimationFrame(f); };
      requestAnimationFrame((t) => { last = t; requestAnimationFrame(f); });
    });
    await Promise.all([page.waitForTimeout(ms), during?.()]);
    const { f, s } = await page.evaluate(() => {
      const w = window as unknown as { __f: number[]; __s: number[]; __on: boolean };
      w.__on = false;
      return { f: w.__f, s: w.__s };
    });
    const sorted = f.slice().sort((a, b) => a - b);
    const q = (k: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * k))] ?? 0;
    const sum = f.reduce((a, b) => a + b, 0);
    const ss = s.slice().sort((a, b) => a - b);
    rows.push({
      scene, slow: `${slow}x`, fps: +(1000 / (sum / f.length)).toFixed(1), median: +q(0.5).toFixed(1), p95: +q(0.95).toFixed(1), worst: +q(1).toFixed(1),
      late: +((100 * f.filter((x) => x > 25).length) / f.length).toFixed(1), script: +(ss[Math.floor(ss.length / 2)] ?? 0).toFixed(2),
    });
  };

  await measure('menu', 3000);
  await page.evaluate(async () => {
    const a = (window as unknown as { __app: any }).__app;
    for (let i = 1; i <= 5; i++) for (let j = 1; j <= 6; j++) a.save.data.levels[`${i}-${j}`] = { stars: [true, false, false], rice: 1, wins: 1, plays: 1 };
    a.showMap(5);
  });
  await page.locator('#river-5 .node').nth(5).click();
  await page.locator('.box .btn.main').click();
  await page.waitForSelector('.play');
  await page.waitForTimeout(600);
  await measure('board at rest', 2500);
  await measure('dragging a house', 2500, async () => {
    const p = await page.evaluate(() => { const v = (window as unknown as { __app: any }).__app.playing; const h = v.state.houses[0]; return v.view.toClient(h.x, h.y); });
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    for (let i = 0; i < 60; i++) { await page.mouse.move(p.x + Math.sin(i / 5) * 90, p.y + Math.cos(i / 6) * 90); await page.waitForTimeout(30); }
    await page.mouse.move(p.x, p.y);
    await page.mouse.up();
  });
  await measure('flood', 4200, async () => { await page.locator('.flood').click(); });

  if (slow === 1) {
    // a long session: 150 floods in one run
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return page.evaluate(() => (performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1048576); };
    await page.waitForFunction(() => !(window as unknown as { __app: any }).__app.playing.flooding, null, { timeout: 20000 });
    await page.evaluate(() => { const a = (window as unknown as { __app: any }).__app; a.save.data.settings.fast = true; a.startEndless(false); });
    notes['memory at the start of a run (MB)'] = +(await heap()).toFixed(1);
    for (let i = 0; i < 150; i++) {
      await page.evaluate(() => { const a = (window as unknown as { __app: any }).__app; a.playing.session.run.lanterns = 999; a.playing.session.run.nextAt = 1e9; a.playing.view.speed = 40; void a.playing.letFlood(); a.playing.view.speed = 40; });
      await page.waitForFunction(() => !(window as unknown as { __app: any }).__app.playing.flooding, null, { timeout: 20000 });
    }
    notes['memory after 150 floods (MB)'] = +(await heap()).toFixed(1);
    const secs = await page.evaluate(async () => {
      const a = (window as unknown as { __app: any }).__app;
      let n = 0;
      const p0 = a.playing.view.constructor.prototype.draw ?? null;
      void p0;
      const v = a.playing.view;
      const d = v.draw.bind(v);
      v.draw = () => { n++; d(); };
      a.sleep();
      await new Promise((r) => setTimeout(r, 1500));
      a.wake();
      return n;
    });
    notes['frames drawn in 1.5 s while in the background'] = secs;
  }
  await ctx.close();
}
await browser.close();
console.table(rows);
console.table(notes);
writeFileSync('docs/perf-results.json', JSON.stringify({ when: new Date().toISOString().slice(0, 10), rows, notes }, null, 1) + '\n');
