import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.ariful1slamarif.ekulokul',
  appName: 'Ekul Okul',
  webDir: 'dist',
  // shown instead of a blank screen when the phone's WebView is too old (canvas roundRect needs 99)
  server: { errorPath: 'old-phone.html' },
  backgroundColor: '#17325c',
  android: { allowMixedContent: false, captureInput: false, webContentsDebuggingEnabled: false, minWebViewVersion: 99 },
  // light icons on the dark game
  plugins: { SystemBars: { style: 'DARK', initialViewportFitValueHint: 'cover' } },
  ios: { contentInset: 'never', scrollEnabled: false },
};

export default config;
