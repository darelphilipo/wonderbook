import fs from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Two big story files are only read while building: the app opens the small
 * file of each story, and the index is already inside the JavaScript. They are
 * left out of the built app.
 */
function leaveOutBuildFiles(): Plugin {
  return {
    name: 'leave-out-build-files',
    apply: 'build',
    closeBundle() {
      for (const file of ['articles.json', 'index.json']) {
        fs.rmSync(`dist/packs/starter/${file}`, { force: true });
      }
    },
  };
}

// Relative base keeps one bundle working on GitHub Pages (/wonderbook/) and
// inside the Capacitor Android WebView (file://).
export default defineConfig({
  base: './',
  plugins: [react(), leaveOutBuildFiles()],
  build: {
    target: 'es2022',
  },
});
