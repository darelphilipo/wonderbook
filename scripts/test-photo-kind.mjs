#!/usr/bin/env node
/**
 * T-PHOTO3 unit checks:
 *   - shot kind detector covers the seven kinds
 *   - every existing attribution record has a valid shot kind
 *   - title-vs-alt checks catch a model title with a fossil alt and pass a
 *     model title with a model alt, including the validator error text
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHOTO_KINDS, detectPhotoKind } from './photo-kind.mjs';
import {
  checkPhotoAltMatchesTitle,
  validateArticleForTest,
} from './validate-content.mjs';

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

const detectorCases = [
  ['Bluewhale877', 'alive'],
  ['Giant squid model, Muséum de Toulouse 02.jpg', 'model'],
  ['Tyrannosaurus Rex Holotype.jpg', 'skeleton'],
  ['Amber2.jpg', 'fossil'],
  ['The Great Wall of China at Jinshanling-edit', 'place'],
  ['Armor and hand warmer display - DSC05626.jpg', 'object'],
  ['Saturn during Equinox', 'space'],
  [
    'Megalodon jaw, Tellus Science Museum.jpg',
    'fossil',
    'A Megalodon shark jaw fossil with rows of big teeth in a museum',
  ],
  [
    'Stegosaurus vernal 2.jpg',
    'skeleton',
    'A Stegosaurus skeleton with plates along its back',
  ],
];

for (const [title, expected, description = ''] of detectorCases) {
  const actual = detectPhotoKind(title, [], description);
  assert(
    actual === expected,
    `detectPhotoKind("${title}") -> ${expected} (got ${actual})`,
  );
}

const attribution = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, 'public', 'media', 'articles', 'attribution.json'),
    'utf8',
  ),
);
const missingShots = attribution.filter(
  (entry) => !PHOTO_KINDS.includes(entry.shot),
);
assert(
  missingShots.length === 0,
  `all ${attribution.length} attribution photos have a valid shot kind`,
);

const modelTitle = 'Tyrannosaurus rex model of the Natural History Museum.jpg';
const fossilAlt = 'A fossil skeleton standing in a museum';
const modelAlt = 'A life-size Tyrannosaurus rex model standing in a museum';

assert(
  checkPhotoAltMatchesTitle(modelTitle, fossilAlt).includes('model'),
  'model title with fossil alt fails the alt check',
);
assert(
  checkPhotoAltMatchesTitle(modelTitle, modelAlt).length === 0,
  'model title with model alt passes the alt check',
);
assert(
  checkPhotoAltMatchesTitle('Megalodon jaw fossil', 'Shark jaws in a museum').includes(
    'fossil',
  ),
  'fossil title with a plain alt fails the alt check',
);
assert(
  checkPhotoAltMatchesTitle(
    'Spinosaurus life restoration based on fossil reconstruction.png',
    'A drawing of a black and white Spinosaurus with a sail on its back',
  ).length === 0,
  'paleoart restoration title with a drawing alt passes the alt check',
);

const base = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, 'scripts', 'fixtures', 'starter-article-valid.json'),
    'utf8',
  ),
);
const context = {
  pack: 'starter',
  manifestById: new Map([
    ['blue-whale', { category: 'animals' }],
    ['giant-squid', { category: 'animals' }],
    ['narwhal', { category: 'animals' }],
    ['petra', { category: 'history' }],
  ]),
  categories: new Set(['animals']),
  knownIds: new Set(['blue-whale', 'giant-squid', 'narwhal', 'petra']),
  categoryById: new Map([
    ['blue-whale', 'animals'],
    ['giant-squid', 'animals'],
    ['narwhal', 'animals'],
    ['petra', 'history'],
  ]),
  manifestTags: new Set(['ocean', 'giants', 'animal-talk']),
  attributionByArticle: new Map([
    ['blue-whale', { article: 'blue-whale', title: modelTitle }],
  ]),
  fileExists: () => false,
};

const badErrors = validateArticleForTest(
  { ...base, photoAlt: fossilAlt },
  context,
);
const mismatch = badErrors.find((message) => message.includes('kind mismatch'));
assert(
  Boolean(mismatch) &&
    mismatch.includes('blue-whale') &&
    mismatch.includes(modelTitle) &&
    mismatch.includes(fossilAlt),
  'validator reports story id, file title and alt text on a mismatch',
);
const goodErrors = validateArticleForTest(
  { ...base, photoAlt: modelAlt },
  context,
);
assert(
  !goodErrors.some((message) => message.includes('kind mismatch')),
  'validator accepts a matching model alt',
);

if (failures > 0) {
  process.exit(1);
}
console.log('photo kind checks: OK');
