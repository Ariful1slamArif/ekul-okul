/** Takes the store screenshots and records the demo clip from the real game. Serve dist-test on port 4174 first. Run: npm run media */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Action } from '../src/core/rules.ts';
import { dragPlot, floodDone, perform } from '../e2e/helpers.ts';

const solutions = JSON.parse(readFileSync('tests/solutions.json', 'utf8')) as Record<string, Action[][]>;
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const base = 'http://localhost:4174/';
mkdirSync('docs/screenshots', { recursive: true });

const unlock = (page: Page, lang = 'en') => page.evaluate((l) => {
  const a = (window as any).__app;
  const st = [[true, true, true], [true, true, false], [true, false, true]];
  for (let c = 1; c <= 4; c++) for (let j = 1; j <= 6; j++) if (c < 4 || j < 3) a.save.data.levels[`${c}-${j}`] = { stars: st[(c * j) % 3], rice: 20, wins: 1, plays: 2 };
  for (const k of ['first', 'r1', 'r2', 'r3', 'river18', 'stars45', 'nobamboo', 'hold3', 'feast', 'lakes10']) a.save.data.awards[k] = 1;
  a.save.data.settings.lang = l;
  a.applySettings();
}, lang);
const start = async (page: Page, id: string) => {
  await page.evaluate((key) => { const a = (window as any).__app; a.save.data.seen = { '2-1': true, '2-3': true, '2-4': true, '3-3': true, '4-1': true }; a.showMap(Number(key[0])); }, id);
  await page.locator(`#river-${id[0]} .node`).nth(Number(id[2]) - 1).click();
  await page.locator('.box .btn').last().click();
  await page.waitForTimeout(700);
};

// store screenshots, 1080 by 1920
{
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, locale: 'en-US' });
  const page = await ctx.newPage();
  const shot = async (n: string) => { await page.evaluate(() => document.querySelectorAll('.toast').forEach((e) => e.remove())); await page.screenshot({ path: `docs/screenshots/${n}.png` }); };
  await page.goto(base);
  await page.waitForTimeout(1500);
  await unlock(page);
  await page.evaluate(() => (window as any).__app.showMenu());
  await page.waitForTimeout(900);
  await shot('1-menu');
  await start(page, '2-6');
  await perform(page, solutions['2-6']![0]![0]!);
  await page.waitForTimeout(500);
  await shot('2-plan');
  await page.locator('.flood').click();
  await page.waitForTimeout(1550);
  await shot('3-flood');
  await floodDone(page);
  for (const a of solutions['2-6']![1]!) await perform(page, a);
  await page.locator('.flood').click();
  await floodDone(page);
  await page.waitForTimeout(700);
  await shot('4-lakes');
  await start(page, '1-1');
  await page.evaluate(() => { const p = (window as any).__app.playing; p.steps = []; p.refresh(); });
  await dragPlot(page, 3, 5, 3, 7);
  for (let i = 0; i < 2; i++) { await page.locator('.flood').click(); await floodDone(page); }
  await page.waitForTimeout(1700);
  await shot('5-stars');
  await page.evaluate(() => { const a = (window as any).__app; a.startEndless(false); });
  await page.evaluate(() => { const a = (window as any).__app; a.playing.session.run.state.rice = 40; a.openBoon(a.playing.session.run, ['boats', 'fish', 'reach'], () => undefined); });
  await page.waitForTimeout(500);
  await shot('6-endless');
  await page.evaluate(() => { const a = (window as any).__app; a.showMap(2); });
  await page.waitForTimeout(500);
  await shot('7-rivers');
  await unlock(page, 'bn');
  await start(page, '4-3');
  await page.waitForTimeout(500);
  await shot('8-bangla');
  await ctx.close();
}

// demo clip: frames from the browser, joined by ffmpeg with their real timing
{
  const dir = tmpdir().replaceAll('\\', '/') + '/ekul-frames';
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'en-US' });
  const page = await ctx.newPage();
  await page.goto(base);
  await unlock(page);
  await page.evaluate(() => (window as any).__app.showMenu());
  await page.waitForTimeout(800);
  const cdp = await ctx.newCDPSession(page);
  const frames: { t: number; file: string }[] = [];
  cdp.on('Page.screencastFrame', (f) => {
    const file = `${dir}/${String(frames.length).padStart(5, '0')}.jpg`;
    writeFileSync(file, Buffer.from(f.data, 'base64'));
    frames.push({ t: f.metadata.timestamp ?? 0, file });
    void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId });
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 390, maxHeight: 844 });
  await page.waitForTimeout(1300);
  await start(page, '2-6');
  for (const turn of solutions['2-6']!) {
    await page.waitForTimeout(500);
    for (const a of turn) { await perform(page, a); await page.waitForTimeout(450); }
    await page.locator('.flood').click();
    await floodDone(page);
  }
  await page.waitForTimeout(1800);
  await cdp.send('Page.stopScreencast');
  await ctx.close();
  writeFileSync(`${dir}/list.txt`, frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? f.t + 0.04) - f.t).toFixed(4)}`).join('\n'));
  mkdirSync('docs/media', { recursive: true });
  const ff = (...args: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${dir}/list.txt`, ...args]);
  ff('-vf', 'fps=30', '-c:v', 'libx264', '-crf', '25', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'docs/media/demo.mp4');
  ff('-ss', '1.4', '-t', '15', '-vf', 'fps=10,scale=270:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=80[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', 'docs/media/demo.gif');
}
await browser.close();
console.log('media written');
