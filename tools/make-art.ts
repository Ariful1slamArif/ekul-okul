/** Renders every PNG from code: web icons, store graphic, logo, and the Android and iOS icons and splash pictures. Run: npm run art */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { logoArt } from '../src/ui/logo.ts';
import { ADAPTIVE, FULL, ROUND, iconArt } from './icon-art.ts';

const font = (f: string) => readFileSync(`node_modules/@fontsource/atma/files/${f}`).toString('base64');
const fonts = `@font-face{font-family:Atma;font-weight:700;src:url(data:font/woff2;base64,${font('atma-latin-700-normal.woff2')})}@font-face{font-family:AtmaB;font-weight:700;src:url(data:font/woff2;base64,${font('atma-bengali-700-normal.woff2')})}`;

// CHROMIUM_PATH lets you use a browser that is already installed
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage();
const shot = async (file: string, w: number, h: number, html: string, clear = false) => {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>${fonts}*{box-sizing:border-box}body{margin:0;width:${w}px;height:${h}px;overflow:hidden;position:relative}svg{display:block}</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(file, await page.screenshot({ omitBackground: clear }));
};

mkdirSync('docs/store', { recursive: true });
writeFileSync('public/icon.svg', iconArt(FULL, 512, { radius: 112 }) + '\n');
for (const px of [192, 512]) await shot(`public/icon-${px}.png`, px, px, iconArt(FULL, px, { radius: 112 }), true);
await shot('public/icon-180.png', 180, 180, iconArt(FULL, 180));
await shot('public/icon-maskable-512.png', 512, 512, iconArt(ADAPTIVE, 512));
await shot('docs/store/icon-512.png', 512, 512, iconArt(FULL, 512));

const words = (size: number, stroke: number) => `<style>.w{position:absolute;font:700 ${size}px/1 Atma;color:#fff7e2;-webkit-text-stroke:${stroke}px #1b1730;paint-order:stroke fill}.b{font-family:AtmaB}.logoart{position:absolute;inset:0;width:100%;height:100%}</style>`;
await shot('docs/store/feature-graphic.png', 1024, 500, `${words(170, 26)}${logoArt()}<div class="w" style="left:52px;top:44px">Ekul</div><div class="w" style="right:52px;bottom:112px">Okul</div><div class="w b" style="right:58px;bottom:44px;font-size:46px;-webkit-text-stroke-width:12px">এ কূল ও কূল</div>`);
await shot('docs/logo.png', 1040, 420, `${words(190, 28)}<div style="position:absolute;inset:0;border-radius:40px;overflow:hidden">${logoArt()}</div><div class="w" style="left:56px;top:34px">Ekul</div><div class="w" style="right:60px;bottom:40px">Okul</div>`, true);

const splash = (w: number, h: number) => {
  const s = Math.round(Math.min(w, h) * 0.34);
  return `<div style="position:absolute;inset:0;background:#17325c;display:grid;place-content:center">${iconArt(FULL, s, { radius: 112 })}</div>`;
};
const res = 'android/app/src/main/res';
if (existsSync(res)) {
  for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]] as const) {
    await shot(`${res}/mipmap-${d}/ic_launcher.png`, 48 * k, 48 * k, iconArt(FULL, 48 * k, { radius: 112 }), true);
    await shot(`${res}/mipmap-${d}/ic_launcher_round.png`, 48 * k, 48 * k, iconArt(ROUND, 48 * k, { radius: 256 }), true);
    await shot(`${res}/mipmap-${d}/ic_launcher_foreground.png`, 108 * k, 108 * k, iconArt(ADAPTIVE, 108 * k));
  }
  for (const dir of readdirSync(res).filter((d) => d.startsWith('drawable') && existsSync(`${res}/${d}/splash.png`))) {
    const old = readFileSync(`${res}/${dir}/splash.png`);
    const w = old.readUInt32BE(16);
    const h = old.readUInt32BE(20);
    await shot(`${res}/${dir}/splash.png`, w, h, splash(w, h));
  }
}
const ios = 'ios/App/App/Assets.xcassets';
if (existsSync(ios)) {
  await shot(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, 1024, iconArt(FULL, 1024));
  for (const n of ['', '-1', '-2']) await shot(`${ios}/Splash.imageset/splash-2732x2732${n}.png`, 2732, 2732, splash(1400, 1400).replace('inset:0', 'inset:0;width:2732px;height:2732px'));
}
await browser.close();
console.log('art written');
