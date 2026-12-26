import { defineConfig } from '@playwright/test';

/** Browser tests run against the built game, not the dev server. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4174/', viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'en-US', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {} } },
    // the engine of Safari: the closest free check, but not Safari itself
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: { command: 'npm run build:test && npx vite preview --port 4174 --outDir dist-test', url: 'http://localhost:4174/', reuseExistingServer: false, timeout: 60_000 },
});
