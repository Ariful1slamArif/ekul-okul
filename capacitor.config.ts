import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.ariful1slamarif.ekulokul',
  appName: 'Ekul Okul',
  webDir: 'dist',
  backgroundColor: '#17325c',
  android: { allowMixedContent: false, captureInput: false, webContentsDebuggingEnabled: false },
  ios: { contentInset: 'never', scrollEnabled: false },
};

export default config;
