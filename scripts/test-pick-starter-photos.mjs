#!/usr/bin/env node
/**
 * T-PHOTO1c unit checks:
 *   - render / rendered / 3D model view / artist impression / illustration /
 *     diagram / CGI files are rejected by the photo gates
 *   - ordinary photo titles that contain "surrender" still pass
 *   - no existing attribution record in the app has a rejected title
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTRA_PICKS, inspectRejectReason } from './pick-starter-photos.mjs';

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

const article = { id: 'sample', category: 'space' };

function metaFor(fileTitle, extra = {}) {
  return {
    fileTitle,
    description: '',
    categories: [],
    restrictions: '',
    mime: 'image/jpeg',
    descriptionUrl: 'https://commons.wikimedia.org/wiki/File:Sample.jpg',
    ...extra,
  };
}

const rejectedCases = [
  ['Olympus Mons render.jpg', 'olympus mons render'],
  ['Mountain rendered in Maya.jpg', 'rendered'],
  ['Mars 3D model view.jpg', '3D model view'],
  ['Volcano artist impression.jpg', 'artist impression'],
  ['Ancient city illustration.jpg', 'illustration'],
  ['Artist\u2019s impression of a star.jpg', 'curly-apostrophe artist impression'],
  ['Cutaway diagram of a volcano.png', 'diagram'],
  ['Lunar base CGI.jpg', 'CGI'],
  [
    'Plain title.jpg',
    'categories include a render',
    { categories: ['Digital renders of Mars'] },
  ],
  [
    'Plain title.jpg',
    'description says CGI',
    { description: 'This picture is a CGI image of a planet' },
  ],
  [
    'Layers in a Scarp on Olympus Mons on Mars (43112638185).jpg',
    'Olympus Mons Autodesk Maya render',
    {
      description: 'Rendered using Autodesk Maya and Adobe Lightroom.',
      categories: ['Digital renders of Mars'],
    },
  ],
];

for (const [title, label, extra] of rejectedCases) {
  const reason = inspectRejectReason(metaFor(title, extra), article);
  assert(
    typeof reason === 'string' && /render|illustration|diagram/i.test(reason),
    `rejects ${label}: "${title}" (${reason || 'NOT REJECTED'})`,
  );
}

const allowedCases = [
  ['Surrender at Yorktown.jpg', 'surrender in a photo title'],
  ['Surrender of Lord Cornwallis.jpg', 'surrender subtitle'],
  ['Blue whale tail fluke.JPG', 'ordinary animal photo'],
];

const rockArtReason = inspectRejectReason(
  metaFor('SantaCruz-CuevaManos-P2210651b.jpg', {
    description: 'Hands at the Cuevas de las Manos cave paintings in Argentina.',
    categories: ['Rock paintings of hands', 'Cave paintings in Cueva de las Manos'],
    mime: 'image/jpeg',
  }),
  { id: 'left-or-right-handed', category: 'body' },
  { extra: true },
);
assert(
  rockArtReason === null,
  `allows a real photo of old painted hands in a cave as an extra: ${rockArtReason || 'pass'}`,
);

const plainPaintingReason = inspectRejectReason(
  metaFor('Cave painting drawing.jpg', {
    description: 'A modern illustration of cave paintings.',
    categories: ['Cave paintings'],
    mime: 'image/jpeg',
  }),
  { id: 'caves-and-stalactites', category: 'earth' },
  { extra: true },
);
assert(
  /illustration|drawing/i.test(plainPaintingReason || ''),
  'still rejects drawn cave paintings for other topics',
);

for (const [title, label] of allowedCases) {
  const reason = inspectRejectReason(metaFor(title), article);
  assert(
    reason === null || !/render|illustration|diagram/i.test(reason),
    `allows ${label}: "${title}" (${reason || 'pass'})`,
  );
}

// Check every extra already shipped in the app against the new rule.
const manifest = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'content', 'manifest.json'), 'utf8'),
);
const categoryById = new Map(
  manifest.starter_articles.map((item) => [item.id, item.category]),
);
const attribution = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, 'public', 'media', 'articles', 'attribution.json'),
    'utf8',
  ),
);
const plainTitle = (title) =>
  String(title || '')
    .replace(/^File:/i, '')
    .replace(/\.[a-z0-9]{3,4}$/i, '')
    .replaceAll('_', ' ')
    .trim()
    .toLowerCase();
const attributionFlagged = [];
for (const record of attribution) {
  if (!record?.article || !record?.file) continue;
  const stem = path.basename(record.file);
  if (stem === `${record.article}.webp`) continue;
  // Files named in EXTRA_PICKS were opened and picked by hand.
  const byHand = (EXTRA_PICKS[record.article] || []).some(
    (pick) => plainTitle(pick.fileTitle) === plainTitle(record.title),
  );
  if (byHand) continue;
  const reason = inspectRejectReason(
    metaFor(record.title || '', { description: '', categories: [] }),
    { id: '__existing_extra__', category: categoryById.get(record.article) || '' },
    { extra: true },
  );
  if (reason) attributionFlagged.push(`${record.file} (${reason})`);
}
assert(
  attributionFlagged.length === 0,
  `existing extras pass the render check${attributionFlagged.length ? `: ${attributionFlagged.join('; ')}` : ''}`,
);

if (failures > 0) {
  console.error(`${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('All pick-starter-photos checks passed');
}
