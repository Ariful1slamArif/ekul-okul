import { expect, test } from '@playwright/test';
import { hook, level, open } from './helpers.ts';

const sizes = [
  ['small phone', 320, 568], ['common Android', 360, 640], ['tall Android', 412, 915], ['iPhone', 393, 852], ['landscape phone', 844, 390],
  ['small tablet', 768, 1024], ['tablet landscape', 1180, 820], ['laptop', 1366, 768], ['wide desktop', 1920, 1080],
] as const;

for (const [name, width, height] of sizes) {
  test(`fits a ${name} (${width} by ${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const inside = async (sel: string) => {
      for (const el of await page.locator(sel).all()) {
        if (!(await el.isVisible())) continue;
        const b = (await el.boundingBox())!;
        expect(b.x, sel).toBeGreaterThanOrEqual(-0.5);
        expect(b.y, sel).toBeGreaterThanOrEqual(-0.5);
        expect(b.x + b.width, sel).toBeLessThanOrEqual(width + 0.5);
        expect(b.y + b.height, sel).toBeLessThanOrEqual(height + 0.5);
      }
    };
    const targets = async (sel: string) => {
      for (const el of await page.locator(sel).all()) {
        if (!(await el.isVisible())) continue;
        const b = (await el.boundingBox())!;
        expect(Math.min(b.width, b.height), `${sel} is big enough to tap`).toBeGreaterThanOrEqual(43.5);
      }
    };
    await inside('.menu button');
    await targets('.menu button');
    for (const lang of ['en', 'bn']) {
      await hook(page, (a) => a.showMenu());
      await page.evaluate((l) => { const a = (window as any).__app; a.save.data.settings.lang = l; a.applySettings(); }, lang);
      await level(page, '5-6');
      await inside('.play button, .goal, .say, .hands, .count');
      await targets('.play button');
      const cell = await hook(page, (a) => a.playing.view.cell / a.playing.view.dpr);
      expect(cell, 'plots are big enough to tap').toBeGreaterThanOrEqual(height < 600 ? 33 : 38);
      // the text line never overflows its box
      const over = await page.locator('.say').evaluate((e) => e.scrollHeight - e.clientHeight);
      expect(over).toBeLessThanOrEqual(1);
    }
  });
}

test('turning the phone keeps the game', async ({ page }) => {
  await open(page);
  await level(page, '3-6');
  const before = await hook(page, (a) => JSON.stringify(a.playing.state));
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(200);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  expect(await hook(page, (a) => JSON.stringify(a.playing.state))).toBe(before);
});

test('every lesson text fits its box in both languages on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page);
  for (const lang of ['en', 'bn']) {
    await page.evaluate((l) => { const a = (window as any).__app; a.save.data.settings.lang = l; a.applySettings(); a.save.data.seen = {}; a.save.data.current = null; }, lang);
    for (const id of ['1-1', '1-2', '1-3', '1-4', '2-1', '2-3', '3-1', '3-3', '4-1']) {
      await level(page, id);
      const over = await page.locator('.say').evaluate((e) => e.scrollHeight - e.clientHeight);
      expect(over, `${lang} ${id}`).toBeLessThanOrEqual(1);
      await page.evaluate(() => { (window as any).__app.save.data.current = null; });
    }
  }
});
