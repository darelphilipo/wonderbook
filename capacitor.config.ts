import type { CapacitorConfig } from '@capacitor/cli';

// WonderBook ships one relative-base bundle to both GitHub Pages and the
// Capacitor Android WebView. `androidScheme: 'https'` keeps the WebView on a
// secure origin (required for SQLite/FTS5 and Play Billing later).
const config: CapacitorConfig = {
  appId: 'com.darelphilipo.wonderbook',
  appName: 'WonderBook',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
