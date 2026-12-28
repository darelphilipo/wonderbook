#!/usr/bin/env node
/**
 * T-NEW7b: every shelf names a real bundled story on that same shelf whose
 * photo fills its RingPhoto, so a missing or wrong-shelf story fails the build.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHELVES } from '../src/content/shelves.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = JSON.parse(
  fs.readFileSync(path.join(root, 'public/packs/starter/index.json'), 'utf8'),
);
const articles = Array.isArray(pack.articles) ? pack.articles : [];
const byId = new Map(articles.map((article) => [article.id, article]));

let failures = 0;
for (const shelf of SHELVES) {
  if (!shelf.photoStory) {
    console.error(`shelf "${shelf.id}": missing photoStory`);
    failures += 1;
    continue;
  }
  const story = byId.get(shelf.photoStory);
  if (!story) {
    console.error(
      `shelf "${shelf.id}": photoStory "${shelf.photoStory}" is not a real story`,
    );
    failures += 1;
  } else if (story.category !== shelf.id) {
    console.error(
      `shelf "${shelf.id}": photoStory "${shelf.photoStory}" belongs to "${story.category}"`,
    );
    failures += 1;
  }
}

if (failures > 0) process.exit(1);
console.log(
  `shelves: ${SHELVES.length} shelves each have a real photo story on their own shelf.`,
);
