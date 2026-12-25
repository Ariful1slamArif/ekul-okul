/** Packs the whole game into one HTML file (single/ekul-okul.html). Handy for sharing or for hosts that take one file. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'vite';

process.env.VITE_SINGLE = '1';
const out = await build({
  configFile: false, mode: 'production', base: './', logLevel: 'warn', publicDir: false,
  build: { write: false, target: 'es2022', assetsInlineLimit: 10_000_000, cssCodeSplit: false, modulePreload: false, rollupOptions: { output: { codeSplitting: false } } },
  worker: { format: 'iife' },
});
const files = (Array.isArray(out) ? out[0]! : (out as { output: unknown })) as unknown as { output: { type: string; fileName: string; code?: string; source?: string | Uint8Array }[] };
let html = '';
let css = '';
let js = '';
for (const f of files.output) {
  if (f.fileName.endsWith('.html')) html = String(f.source);
  else if (f.fileName.endsWith('.css')) css += String(f.source);
  else if (f.type === 'chunk') js += f.code;
}
const icon = 'data:image/svg+xml;base64,' + readFileSync('public/icon.svg').toString('base64');
html = html
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace(/<link rel="(manifest|apple-touch-icon|stylesheet)"[^>]*>\s*/g, '')
  .replace(/href="[^"]*icon\.svg"/, () => `href="${icon}"`)
  .replace(/src="[^"]*icon\.svg"/, () => `src="${icon}"`)
  .replace('</title>', () => '</title>\n<meta name="claude:search" content="Ekul Okul, a turn-based river tactics puzzle game. Each year the river shows which bank the next flood will break; the player sets bamboo, plants grass, digs channels or moves tin-roof houses, then lets the flood come. Painted like a Bengali scroll. 30 levels, an endless mode and a daily river, in English and Bangla.">')
  .replace('</head>', () => `<style>${css}</style>\n</head>`)
  .replace('</body>', () => `<script type="module">${js.replaceAll('</script', '<\\/script')}</script>\n</body>`);
mkdirSync('single', { recursive: true });
writeFileSync('single/ekul-okul.html', html);
console.log('single/ekul-okul.html', (html.length / 1024).toFixed(0) + ' KB', 'css', css.length, 'js', js.length);
