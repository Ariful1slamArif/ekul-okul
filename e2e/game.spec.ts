import { expect, test } from '@playwright/test';
import { dragPlot, fast, floodDone, hook, letFlood, level, open, perform, solutions, state, tapPlot, watch } from './helpers.ts';

test('a new player learns the game and wins the first level', async ({ page }) => {
  const clean = watch(page);
  await open(page);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.say')).toContainText('hits the bank ahead');
  await page.locator('.saynext').click();
  await expect(page.locator('.say')).toContainText("Rahima's house");
  await dragPlot(page, 3, 5, 3, 7);
  expect((await state(page)).houses[0]).toMatchObject({ x: 3, y: 7 });
  await expect(page.locator('.say')).toContainText('let the flood come');
  await letFlood(page);
  await expect(page.locator('.say')).toContainText('One bank broke');
  await letFlood(page);
  await expect(page.getByRole('dialog')).toContainText('Not one roof lost');
  // no warning about a flood that will not come
  await expect(page.locator('.say p')).toHaveText('');
  await page.getByRole('button', { name: /Next level/ }).click();
  await expect(page.locator('.goal')).toContainText('Save the school');
  clean();
});

test('every menu button opens its page and comes back', async ({ page }) => {
  const clean = watch(page);
  await open(page);
  for (const name of ['Awards', 'Numbers', 'How to play', 'Settings']) {
    await page.getByRole('button', { name }).click();
    await expect(page.getByRole('dialog')).toContainText(name);
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  for (const name of ['Endless', 'Daily river']) {
    await page.getByRole('button', { name }).click();
    await expect(page.getByRole('dialog')).toContainText(name);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Rivers' }).click();
  await expect(page.locator('.river')).toHaveCount(5);
  await expect(page.locator('.node:not(:disabled)')).toHaveCount(1);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('.menu')).toBeVisible();
  clean();
});

test('bamboo, grass, digging, undo and the hand count', async ({ page }) => {
  const clean = watch(page);
  await open(page);
  await fast(page);
  await level(page, '3-1');
  const before = await state(page);
  await page.locator('[data-tool=grass]').click();
  const spot = await hook(page, (a) => { const t = a.playing.view.targets; return t[t.length - 1]; });
  await tapPlot(page, spot.x, spot.y);
  expect((await state(page)).planted).toBe(1);
  await expect(page.locator('.hands')).toContainText('1 hand left');
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await state(page)).toEqual(before);
  await page.locator('[data-tool=dig]').click();
  const neck = await hook(page, (a) => a.playing.view.targets[0]);
  await tapPlot(page, neck.x, neck.y);
  const dug = await state(page);
  expect(dug.lakes).toBe(1);
  await expect(page.locator('.hands')).toContainText('No hands left');
  // a tap on a red mark with no hands left explains itself and changes nothing
  const hit = await hook(page, (a) => { const v = a.playing.view; const h = v.hits.find((q: any) => !q.edge); return h ? v.toClient(h.x - h.dx * 0.62, h.y - h.dy * 0.62) : null; });
  if (hit) {
    await page.mouse.click(hit.x, hit.y);
    expect(await state(page)).toEqual(dug);
    await expect(page.locator('.say')).toContainText('No hands left');
  }
  clean();
});

test('a second tap takes the bamboo back', async ({ page }) => {
  await open(page);
  await fast(page);
  await level(page, '1-2');
  await perform(page, { t: 'bamboo', x: 2, y: 2 });
  expect((await state(page)).bamboo.reduce((n: number, b: number) => n + b, 0)).toBe(1);
  await page.waitForTimeout(400);
  await perform(page, { t: 'bamboo', x: 2, y: 2 });
  expect((await state(page)).bamboo.reduce((n: number, b: number) => n + b, 0)).toBe(0);
});

test('a house can be moved with two taps, and not onto the river', async ({ page }) => {
  await open(page);
  await fast(page);
  await level(page, '1-1');
  await tapPlot(page, 3, 5);
  await expect(page.locator('.say')).toBeVisible();
  await tapPlot(page, 1, 6);
  expect((await state(page)).houses[0]).toMatchObject({ x: 1, y: 6 });
  await dragPlot(page, 1, 6, 2, 1);
  expect((await state(page)).houses[0]).toMatchObject({ x: 1, y: 6 });
});

for (const id of ['1-6', '2-4', '3-4', '4-3', '5-4']) {
  test(`level ${id} played with real taps and drags earns three stars`, async ({ page }) => {
    const clean = watch(page);
    await open(page);
    await fast(page);
    await level(page, id);
    for (const turn of solutions[id]!) {
      for (const a of turn) await perform(page, a);
      await letFlood(page);
    }
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await hook(page, (a) => a.save.data.levels)).toHaveProperty([id, 'stars'], [true, true, true]);
    clean();
  });
}

test('losing the first level leaves no empty lesson box', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.locator('.saynext').click();
  await letFlood(page);
  await expect(page.getByRole('dialog')).toContainText('The river won');
  await expect(page.locator('.say')).not.toHaveClass(/lesson/);
});

test('losing, going back a year, and starting again', async ({ page }) => {
  await open(page);
  await fast(page);
  await level(page, '1-2');
  await letFlood(page);
  await expect(page.getByRole('dialog')).toContainText('The school is gone');
  await expect(page.locator('.say p')).toHaveText('');
  await page.getByRole('button', { name: 'Go back one year' }).click();
  expect((await state(page)).year).toBe(0);
  await expect(page.locator('.say p')).not.toHaveText('');
  await perform(page, { t: 'bamboo', x: 2, y: 2 });
  await letFlood(page);
  await expect(page.getByRole('dialog')).toContainText('Goal reached');
  await expect(page.getByRole('dialog').getByText('1 rice in 1 flood', { exact: true })).toBeVisible();
  await expect(page.locator('.say p')).toHaveText('');
  await page.getByRole('button', { name: 'Play again' }).click();
  expect((await state(page)).year).toBe(0);
});

test('pause stops the drawing loop and resume starts it', async ({ page }) => {
  await open(page);
  await level(page, '2-4');
  expect(await hook(page, (a) => a.playing.view.running)).toBe(true);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('dialog')).toContainText('Paused');
  expect(await hook(page, (a) => a.playing.view.running)).toBe(false);
  await page.getByRole('button', { name: 'Resume' }).click();
  expect(await hook(page, (a) => a.playing.view.running)).toBe(true);
  // pausing in the middle of a flood holds it and then lets it finish
  await page.locator('.flood').click();
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  const t0 = await hook(page, (a) => a.playing.view.time);
  await page.waitForTimeout(500);
  expect(await hook(page, (a) => a.playing.view.time)).toBe(t0);
  await page.getByRole('button', { name: 'Resume' }).click();
  await floodDone(page);
  expect((await state(page)).year).toBe(1);
});

test('hints point at a real move', async ({ page }) => {
  const clean = watch(page);
  await open(page);
  await fast(page);
  await level(page, '2-4');
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(page.locator('.say')).toContainText(/Try|ready/, { timeout: 15_000 });
  clean();
});

test('endless: boons, saving in the middle, and the end of a run', async ({ page }) => {
  const clean = watch(page);
  await open(page);
  await fast(page);
  await page.getByRole('button', { name: 'Endless' }).click();
  await page.getByRole('button', { name: 'Start a new river' }).click();
  await expect(page.locator('.lanterns .on')).toHaveCount(3);
  await hook(page, (a) => { a.playing.session.run.state.rice = 14; });
  await letFlood(page);
  await expect(page.getByRole('dialog')).toContainText('The village grows');
  await expect(page.locator('.boon')).toHaveCount(3);
  const houses = await hook(page, (a) => a.playing.state.houses.length);
  await page.locator('.boon').first().click();
  expect(await hook(page, (a) => a.playing.state.houses.length)).toBe(houses + 1);
  // leave and come back
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /Leave/ }).click();
  await page.getByRole('button', { name: 'Endless' }).click();
  await page.getByRole('button', { name: /Go on from flood 2/ }).click();
  expect(await hook(page, (a) => a.playing.session.run.boons.length)).toBe(1);
  // a known river, with a house exactly where this flood breaks the bank, and one lantern left
  await hook(page, (a) => {
    const p = a.playing;
    const s = p.state;
    s.river.xs = [3, 5];
    s.river.ys = [4];
    s.plan[s.year] = {};
    s.houses = [{ id: 0, x: 4, y: 5, ox: 4, oy: 5, lost: false }];
    p.session.run.lanterns = 1;
    p.view.setState({ ...s });
  });
  await letFlood(page);
  await expect(page.getByRole('dialog')).toContainText('The last lantern is out');
  expect(await hook(page, (a) => a.save.data.endless.run)).toBeNull();
  expect(await hook(page, (a) => a.save.data.endless.best)).toBeGreaterThan(0);
  clean();
});

test('daily: twelve floods, a result, and one river per day', async ({ page }) => {
  const clean = watch(page);
  await open(page);
  await fast(page);
  await page.getByRole('button', { name: 'Daily river' }).click();
  await page.getByRole('button', { name: "Play today's river" }).click();
  const first = await hook(page, (a) => JSON.stringify(a.playing.state.river));
  await hook(page, (a) => { a.playing.session.run.lanterns = 99; });
  for (let i = 0; i < 12; i++) {
    await letFlood(page);
    const boon = page.locator('.boon').first();
    if (await boon.isVisible().catch(() => false)) await boon.click();
  }
  await expect(page.getByRole('dialog')).toContainText('Twelve floods');
  await page.getByRole('button', { name: 'Try today again' }).click();
  expect(await hook(page, (a) => JSON.stringify(a.playing.state.river))).toBe(first);
  expect(await hook(page, (a) => a.save.data.daily.days)).toBe(1);
  clean();
});

test('Bangla from top to bottom', async ({ page }) => {
  const clean = watch(page);
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'বাংলা' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  await expect(page.getByRole('dialog')).toContainText('সেটিংস');
  await page.keyboard.press('Escape');
  await expect(page.locator('.logo h1')).toContainText('এ কূল');
  await page.getByRole('button', { name: 'শুরু করো' }).click();
  await expect(page.locator('.goal')).toContainText('২টি');
  const latin = await page.locator('#app').innerText();
  expect(latin).not.toMatch(/[A-Za-z]/);
  clean();
});

test('the whole first level with only the keyboard', async ({ page }) => {
  await open(page);
  await fast(page);
  await page.getByRole('button', { name: 'Start' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.play')).toBeVisible();
  await page.keyboard.press('ArrowDown'); // cursor appears at 3,4
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  expect((await state(page)).houses[0]).toMatchObject({ x: 3, y: 7 });
  await page.keyboard.press('f');
  await floodDone(page);
  await page.keyboard.press('f');
  await floodDone(page);
  await expect(page.getByRole('dialog')).toContainText('Goal reached');
});

test('the back button of a phone always leads one step back', async ({ page }) => {
  await open(page);
  await level(page, '1-3');
  await hook(page, (a) => a.back());
  await expect(page.getByRole('dialog')).toContainText('Paused');
  await hook(page, (a) => a.back());
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await hook(page, (a) => a.showMap());
  await hook(page, (a) => a.back());
  await expect(page.locator('.menu')).toBeVisible();
  await hook(page, (a) => { a.exitApp = () => { (window as any).left = true; }; a.back(); });
  expect(await page.evaluate(() => (window as any).left)).toBe(true);
});

test('a crash shows a way out instead of a blank page', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { setTimeout(() => { throw new Error('test crash'); }, 0); });
  await expect(page.getByRole('alertdialog')).toContainText('Your progress is saved');
});
