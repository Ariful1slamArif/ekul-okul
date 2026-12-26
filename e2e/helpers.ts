import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Action } from '../src/core/rules.ts';

export const solutions = JSON.parse(readFileSync('tests/solutions.json', 'utf8')) as Record<string, Action[][]>;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Hook = any;
export const hook = <T>(page: Page, fn: (app: Hook) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__app)`) as Promise<T>;

/** Fails the test on any page error, console error, or request that leaves the game's own address. */
export function watch(page: Page): () => void {
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push('page error: ' + e.message));
  // Safari does not know this viewport key, says so, and ignores it. The key is there for Android.
  const known = 'Viewport argument key "interactive-widget" not recognized and ignored.';
  page.on('console', (m) => { if (m.type() === 'error' && m.text() !== known) bad.push('console: ' + m.text()); });
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4174|data:|blob:)/.test(r.url())) bad.push('outside request: ' + r.url()); });
  return () => expect(bad).toEqual([]);
}

export async function open(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('.menu')).toBeVisible();
}

export async function fast(page: Page): Promise<void> {
  await page.evaluate(() => {
    const a = (window as Hook).__app;
    a.save.data.settings.fast = true;
    a.save.data.settings.calm = true;
    a.applySettings();
  });
}

export async function level(page: Page, id: string): Promise<void> {
  await page.evaluate((key) => {
    const a = (window as Hook).__app;
    const [c, n] = key.split('-').map(Number);
    // open everything before this level, as if it had been won
    for (let i = 1; i <= c; i++) for (let j = 1; j <= 6; j++) {
      if (i < c || j < n) a.save.data.levels[`${i}-${j}`] ??= { stars: [true, false, false], rice: 1, wins: 1, plays: 1 };
    }
    a.showMap(c);
  }, id);
  await page.locator(`#river-${id[0]} .node`).nth(Number(id[2]) - 1).click();
  await page.locator('.box .btn.main').click();
  await expect(page.locator('.play')).toBeVisible();
}

export async function plot(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  return page.evaluate(([px, py]) => (window as Hook).__app.playing.view.toClient(px, py), [x, y]);
}

export async function tapPlot(page: Page, x: number, y: number): Promise<void> {
  const p = await plot(page, x, y);
  await page.mouse.click(p.x, p.y);
}

export async function dragPlot(page: Page, x0: number, y0: number, x1: number, y1: number): Promise<void> {
  const a = await plot(page, x0, y0);
  const b = await plot(page, x1, y1);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
}

export async function floodDone(page: Page): Promise<void> {
  await page.waitForFunction(() => { const p = (window as Hook).__app.playing; return !p || !p.flooding; }, null, { timeout: 20_000 });
}

export async function letFlood(page: Page): Promise<void> {
  await page.locator('.flood').click();
  await floodDone(page);
}

/** Does one stored action with real taps and drags. */
export async function perform(page: Page, a: Action): Promise<void> {
  if (a.t === 'move') {
    const h = await page.evaluate((id) => { const q = (window as Hook).__app.playing.state.houses.find((o: Hook) => o.id === id); return { x: q.x, y: q.y }; }, a.id);
    await dragPlot(page, h.x, h.y, a.x, a.y);
    return;
  }
  if (a.t === 'bamboo') {
    const p = await page.evaluate(([x, y]) => {
      const v = (window as Hook).__app.playing.view;
      const h = v.hits.find((q: Hook) => q.x === x && q.y === y && !q.edge);
      return v.toClient(x! - h.dx * 0.62, y! - h.dy * 0.62);
    }, [a.x, a.y]);
    await page.mouse.click(p.x, p.y);
    return;
  }
  const b = page.locator(`[data-tool=${a.t}]`);
  if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click();
  await tapPlot(page, a.x, a.y);
}

export const state = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as Hook).__app.playing.state)));
