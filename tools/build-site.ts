/** Puts the landing page and the game together in _site, ready for GitHub Pages: the page at /, the game at /play/. */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { logoArt } from '../src/ui/logo.ts';

rmSync('_site', { recursive: true, force: true });
mkdirSync('_site/img', { recursive: true });
cpSync('dist', '_site/play', { recursive: true });
cpSync('site/privacy.html', '_site/privacy.html');
writeFileSync('_site/index.html', readFileSync('site/index.html', 'utf8').replace('<!--logo-->', () => logoArt()));
cpSync('public/icon.svg', '_site/icon.svg');
cpSync('docs/store/feature-graphic.png', '_site/img/share.png');
cpSync('docs/media/demo.mp4', '_site/img/demo.mp4');
for (const n of ['1-menu', '2-plan', '4-lakes', '6-endless', '8-bangla']) cpSync(`docs/screenshots/${n}.png`, `_site/img/${n}.png`);
for (const f of ['atma-latin-700-normal', 'atma-bengali-700-normal']) cpSync(`node_modules/@fontsource/atma/files/${f}.woff2`, `_site/img/${f}.woff2`);
for (const f of ['hind-siliguri-latin-400-normal', 'hind-siliguri-latin-600-normal']) cpSync(`node_modules/@fontsource/hind-siliguri/files/${f}.woff2`, `_site/img/${f}.woff2`);
writeFileSync('_site/.nojekyll', '');
console.log('_site is ready');
