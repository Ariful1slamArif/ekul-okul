import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

/** Writes the offline worker with the exact list of built files, so the whole game is cached on first visit. */
function offline(): Plugin {
  return {
    name: 'offline-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const extra = ['./', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
      const id = createHash('sha256').update(files.sort().join()).digest('hex').slice(0, 10);
      const src = readFileSync('src/sw.js', 'utf8')
        .replace("'__ID__'", JSON.stringify(id))
        .replace("['__FILES__']", JSON.stringify([...extra, ...files.filter((f) => f !== 'index.html')]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [offline()],
  build: { target: 'es2022', outDir: 'dist', assetsInlineLimit: 2048, modulePreload: { polyfill: false } },
  worker: { format: 'iife' },
  test: { include: ['tests/*.test.ts'] },
} as Parameters<typeof defineConfig>[0]);
