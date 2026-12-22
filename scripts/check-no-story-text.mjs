#!/usr/bin/env node
/**
 * WonderBook story-text bundle gate (T-SCALE2b-4).
 *
 * Story text ships as separate files under `public/packs/<pack>/stories/` and
 * is fetched when a kid opens a story. No built JS file may hold a known
 * sentence from the blue-whale body, so the main bundle stays small.
 *
 * Usage: node scripts/check-no-story-text.mjs [--root <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function parseRoot() {
  const index = process.argv.indexOf('--root');
  if (index >= 0 && process.argv[index + 1]) {
    return path.resolve(process.argv[index + 1]);
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

const root = parseRoot();
const storyPath = path.join(
  root,
  'public',
  'packs',
  'starter',
  'stories',
  'blue-whale.json',
);
const distDir = path.join(root, 'dist');

if (!fs.existsSync(storyPath)) {
  console.error(
    'check-no-story-text: missing public/packs/starter/stories/blue-whale.json',
  );
  process.exit(1);
}
if (!fs.existsSync(distDir)) {
  console.error('check-no-story-text: missing dist/ (run vite build first)');
  process.exit(1);
}

const story = JSON.parse(fs.readFileSync(storyPath, 'utf8'));
const body = typeof story.body === 'string' ? story.body : '';
const sentences = body
  .split(/(?<=[.!?])\s+/)
  .map((line) => line.trim())
  .filter((line) => line.length >= 30);

if (sentences.length === 0) {
  console.error(
    'check-no-story-text: blue-whale body has no sentences to check',
  );
  process.exit(1);
}

const jsFiles = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.js')) jsFiles.push(full);
  }
};
walk(distDir);

if (jsFiles.length === 0) {
  console.error('check-no-story-text: no built JS files found in dist/');
  process.exit(1);
}

const offenders = [];
for (const file of jsFiles) {
  const source = fs.readFileSync(file, 'utf8');
  for (const sentence of sentences) {
    if (source.includes(sentence)) {
      offenders.push(`${path.relative(root, file)}: contains "${sentence}"`);
    }
  }
}

if (offenders.length > 0) {
  console.error(
    'check-no-story-text: built JS must not bundle blue-whale story text:',
  );
  for (const offender of offenders) console.error(`  - ${offender}`);
  process.exit(1);
}

console.log(
  `check-no-story-text: ${jsFiles.length} built JS file(s) hold no blue-whale body text.`,
);
