#!/usr/bin/env node
/**
 * T-PHOTO4a unit checks:
 *   - render choice fits wide animals/dinosaurs whole, crops moderate ones,
 *     and keeps round space objects on black
 *   - no photo outside space has flat parchment bars on both sides
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { photoNotesFor, renderModeFor } from './photo-render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let failures = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`OK: ${message}`);
  } else {
    console.error(`FAIL: ${message}`);
    failures += 1;
  }
}

const dino = { id: 'trex', category: 'dinosaurs' };
const animal = { id: 'cats', category: 'animals' };
const history = { id: 'viking-longships', category: 'history' };
const roundSpace = { id: 'sun', category: 'space' };

const cropChoice = renderModeFor(animal, { aspect: 1.5 });
assert(
  cropChoice.mode === 'cover',
  'ratio 1.5 animal photo crops (mode cover)',
);

const fitChoice = renderModeFor(dino, { aspect: 1.82 });
assert(
  fitChoice.mode === 'contain' && fitChoice.fill === 'auto',
  'ratio 1.82 dinosaur photo fits whole on auto background',
);

const wideChoice = renderModeFor(dino, { aspect: 3.11 });
assert(
  wideChoice.mode === 'contain' && wideChoice.fill === 'auto',
  'ratio 3.11 dinosaur photo fits whole on auto background',
);

const narrowChoice = renderModeFor(history, { aspect: 1.09 });
assert(
  narrowChoice.mode === 'contain' && narrowChoice.fill === 'auto',
  'narrow history photo fits whole on auto background',
);

const spaceChoice = renderModeFor(roundSpace, { aspect: 1.0 });
assert(
  spaceChoice.mode === 'contain' &&
    spaceChoice.background === '#000000' &&
    spaceChoice.fill === 'solid',
  'round space object stays on black',
);

const skinCloseUp = { id: 'skin', category: 'body' };
const skinChoice = renderModeFor(skinCloseUp, { aspect: 0.75 });
assert(
  skinChoice.mode === 'cover' && skinChoice.fill === 'solid',
  'portrait skin close-up crops so skin lines fill the frame',
);

const whiteChoice = photoNotesFor({
  mode: 'contain',
  background: '#FFFFFF',
  fill: 'solid',
});
assert(
  whiteChoice.includes('whole photo on white background'),
  'transparent cutouts on plain white say so in credits',
);

const manifest = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'content', 'manifest.json'), 'utf8'),
);
const categoryById = new Map(
  manifest.starter_articles.map((article) => [article.id, article.category]),
);
const attribution = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, 'public', 'media', 'articles', 'attribution.json'),
    'utf8',
  ),
);

// Old center-padded plates filled the side bars with #FFFDF7. Blurred or
// plain-color backgrounds must never leave flat parchment bars on both sides.
function nearParchment(r, g, b) {
  return (
    Math.abs(r - 255) <= 4 && Math.abs(g - 253) <= 4 && Math.abs(b - 247) <= 4
  );
}

for (const entry of attribution) {
  const category = categoryById.get(entry.article);
  if (category === 'space') continue;
  const filePath = path.join(ROOT, entry.file);
  if (!fs.existsSync(filePath)) continue;
  const { data, info } = await sharp(filePath)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const width = info.width;
  const height = info.height;
  const sideBand = 6;
  let leftParchment = 0;
  let rightParchment = 0;
  let samples = 0;
  for (let y = 0; y < height; y += Math.max(1, Math.floor(height / 60))) {
    for (let dx = 0; dx < sideBand; dx += 1) {
      const left = (y * width + dx) * 3;
      if (nearParchment(data[left], data[left + 1], data[left + 2])) {
        leftParchment += 1;
      }
      const rightX = width - 1 - dx;
      const right = (y * width + rightX) * 3;
      if (nearParchment(data[right], data[right + 1], data[right + 2])) {
        rightParchment += 1;
      }
      samples += 1;
    }
  }
  const flatLeft = leftParchment === samples;
  const flatRight = rightParchment === samples;
  assert(
    !(flatLeft && flatRight),
    `${path.basename(entry.file)} has no flat parchment bars on both sides`,
  );
}

if (failures > 0) process.exit(1);
console.log('photo render checks: OK');
