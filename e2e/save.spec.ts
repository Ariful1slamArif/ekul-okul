import { expect, test } from '@playwright/test';
import type { BrowserType } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fast, hook, letFlood, level, open, perform, state, watch } from './helpers.ts';

const launch = (type: BrowserType, dir: string) => type.launchPersistentContext(dir, {
  baseURL: 'http://localhost:4174/', viewport: { width: 390, height: 844 }, locale: 'en-US',
  ...(type.name() === 'chromium' && process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});

test('progress is still there after the browser is fully closed and opened again', async ({ playwright, browserName }) => {
  const type = playwright[browserName];
  const dir = mkdtempSync(join(tmpdir(), 'ekul-'));
  try {
    let ctx = await launch(type, dir);
    let page = ctx.pages()[0]!;
    await open(page);
    await fast(page);
    await level(page, '1-2');
    await perform(page, { t: 'bamboo', x: 2, y: 2 });
    await letFlood(page);
    await expect(page.getByRole('dialog')).toContainText('Goal reached');
    await page.getByRole('button', { name: /Next level/ }).click();
    await letFlood(page); // 1-3, one year in
    await page.waitForTimeout(400);
    const mid = await state(page);
    const stats = await hook(page, (a) => a.save.data.stats.floods);
    const awards = await hook(page, (a) => Object.keys(a.save.data.awards));
    await ctx.close();

    ctx = await launch(type, dir);
    page = ctx.pages()[0]!;
    await open(page);
    expect(await hook(page, (a) => a.save.note)).toBe('ok');
    expect(await hook(page, (a) => a.save.data.levels['1-2'])).toMatchObject({ stars: [true, true, true] });
    expect(await hook(page, (a) => a.save.data.stats.floods)).toBe(stats);
    expect(await hook(page, (a) => Object.keys(a.save.data.awards))).toEqual(awards);
    expect(await hook(page, (a) => a.save.data.settings.fast)).toBe(true);
    await expect(page.locator('.btn.main')).toContainText('1-3');
    await page.locator('.btn.main').click();
    expect(await state(page)).toEqual(mid);
    await ctx.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a kill in the middle of a flood does not lose the year', async ({ page }) => {
  await open(page);
  await level(page, '2-4');
  await page.locator('.flood').click();
  await page.waitForTimeout(300); // the animation is still running
  await page.goto('about:blank');
  await open(page);
  await page.locator('.btn.main').click();
  expect((await state(page)).year).toBe(1);
});

test('a damaged save comes back from the backup, with a message', async ({ page }) => {
  await open(page);
  await fast(page);
  await level(page, '1-2');
  await perform(page, { t: 'bamboo', x: 2, y: 2 });
  await letFlood(page);
  await hook(page, (a) => { a.save.flush(); a.save.flush(); });
  await page.evaluate(() => {
    const seq = (k: string) => JSON.parse(localStorage.getItem(k)!).seq as number;
    const k = seq('ekul-okul.save.a') > seq('ekul-okul.save.b') ? 'ekul-okul.save.a' : 'ekul-okul.save.b';
    sessionStorage.setItem('target', k);
  });
  await page.goto('/manifest.webmanifest'); // leave first, because leaving also saves
  await page.evaluate(() => {
    const seq = (k: string) => JSON.parse(localStorage.getItem(k)!).seq as number;
    const k = seq('ekul-okul.save.a') > seq('ekul-okul.save.b') ? 'ekul-okul.save.a' : 'ekul-okul.save.b';
    localStorage.setItem(k, localStorage.getItem(k)!.slice(0, 200));
  });
  await open(page);
  await expect(page.locator('.toast')).toContainText('brought back from the backup');
  expect(await hook(page, (a) => a.save.data.levels['1-2'].wins)).toBe(1);
});

test('two damaged copies start a new game instead of crashing', async ({ page }) => {
  await page.goto('/manifest.webmanifest');
  await page.evaluate(() => { localStorage.setItem('ekul-okul.save.a', '{{{'); localStorage.setItem('ekul-okul.save.b', 'null'); });
  await open(page);
  await expect(page.locator('.toast')).toContainText('could not be read');
  await expect(page.locator('.btn.main')).toContainText('Start');
});

test('blocked storage: the game plays and says that it cannot save', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); });
  await open(page);
  await expect(page.locator('.toast')).toContainText('does not allow saving');
  await page.locator('.btn.main').click();
  await expect(page.locator('.play')).toBeVisible();
});

test('erase asks first, then really erases', async ({ page }) => {
  await open(page);
  await level(page, '1-3');
  await hook(page, (a) => a.showMenu());
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Erase all progress' }).click();
  await page.getByRole('button', { name: 'No' }).or(page.getByRole('button', { name: 'Cancel' })).click();
  expect(await hook(page, (a) => Object.keys(a.save.data.levels).length)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Erase all progress' }).click();
  await page.getByRole('button', { name: 'Erase everything' }).click();
  expect(await hook(page, (a) => Object.keys(a.save.data.levels).length)).toBe(0);
  await page.reload();
  await expect(page.locator('.btn.main')).toContainText('Start');
});

test('works with no network after the first visit', async ({ page, context }) => {
  const clean = watch(page);
  await open(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0]!)).keys()).length >= 15);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.menu')).toBeVisible();
  expect(await page.evaluate(() => document.fonts.check('700 20px Atma'))).toBe(true);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.play')).toBeVisible();
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(page.locator('.say')).toContainText(/Try|ready/, { timeout: 15_000 });
  await context.setOffline(false);
  clean();
});

test('in the background: drawing stops and the game is saved; it wakes up again', async ({ page }) => {
  await open(page);
  await level(page, '2-4');
  const setHidden = (v: boolean) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, v);
  const seq = await hook(page, (a) => a.save.seq);
  await setHidden(true);
  expect(await hook(page, (a) => a.playing.view.running)).toBe(false);
  expect(await hook(page, (a) => a.save.seq)).toBeGreaterThan(seq);
  await setHidden(false);
  expect(await hook(page, (a) => a.playing.view.running)).toBe(true);
});
