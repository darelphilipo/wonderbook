import type { CapacitorConfig } from '@capacitor/cli';

// WonderBook ships one relative-base bundle to both GitHub Pages and the
// Capacitor Android WebView. `androidScheme: 'https'` keeps the WebView on a
// secure origin (required for SQLite/FTS5 and Play Billing later).
const config: CapacitorConfig = {
  appId: 'com.darelphilipo.wonderbook',
  appName: 'WonderBook',
  webDir: 'dist',
  // Same dark blue as the first screen (styles.xml), so no white flash shows
  // before the page is painted.
  backgroundColor: '#10203F',
  server: {
    androidScheme: 'https',
  },
};

export default config;
