import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base keeps one bundle working on GitHub Pages (/wonderbook/) and
// inside the Capacitor Android WebView (file://).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
  },
});
