#!/usr/bin/env node
/** Tests how extra photos are chosen from a saved list. No network. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { savedExtraChoices } from './pick-starter-photos.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-extra-'));
fs.mkdirSync(path.join(root, 'content', 'photo-lists'), { recursive: true });
const photo = (title, extra = {}, license = 'CC BY 2.0') => ({
  title: `File:${title}`,
  imageinfo: [
    {
      url: 'https://x/a.jpg',
      descriptionurl: 'https://x/a',
      width: 1600,
      height: 1000,
      mime: 'image/jpeg',
      extmetadata: { LicenseShortName: { value: license }, Artist: { value: 'Ann' } },
      ...extra,
    },
  ],
});
const article = { id: 'geysers', title: 'Geysers', en_wiki: ['Geyser'], media_query: 'geyser' };
const pages = [
  photo('Main geyser.jpg'),
  photo('Castle Geyser eruption 1 (Flickr aaaa)'),
  photo('Castle Geyser eruption 2 (Flickr bbbb)'),
  photo('Geyser pool from above.jpg'),
  photo('Geyser for non profit use.jpg', {}, 'CC BY-NC 2.0'),
  photo('Tall geyser.jpg', { width: 1000, height: 1600 }),
  photo('A parrot.jpg'),
];
fs.writeFileSync(
  path.join(root, 'content', 'photo-lists', 'geysers.json'),
  JSON.stringify({ id: 'geysers', searches: { geyser: pages } }),
);
const names = savedExtraChoices(article, {
  root,
  canUse: (one) => one.outcome === 'pass' && !/Main/.test(one.fileTitle),
}).map((one) => one.fileTitle);
assert.equal(names.length, 2, names.join());
assert.ok(names.some((name) => name.includes('Castle')));
assert.ok(names.some((name) => name.includes('pool from above')));
assert.deepEqual(
  savedExtraChoices({ ...article, id: 'none' }, { root, canUse: () => true }),
  [],
  'a story with no saved list has no saved extras',
);
fs.rmSync(root, { recursive: true, force: true });
console.log('saved extras tests: all passed.');
