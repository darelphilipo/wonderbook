#!/usr/bin/env node
/** Tests download-more-photos.mjs with fake NASA and Openverse answers. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.WONDERBOOK_FETCH_GAP_MS = '0';
const { downloadMore, nasaPhotos, openversePhotos } = await import(
  './download-more-photos.mjs'
);

const flickr = (extra = {}) => ({
  id: '0123456789ab',
  title: 'My ice / pop: "red"',
  url: 'https://live.staticflickr.com/1/a_b.jpg',
  foreign_landing_url: 'https://www.flickr.com/photos/ann/1',
  creator: 'Ann',
  license: 'by',
  license_version: '2.0',
  license_url: 'https://creativecommons.org/licenses/by/2.0/',
  source: 'flickr',
  width: 1024,
  height: 683,
  filetype: 'jpg',
  mature: false,
  tags: [{ name: 'summer' }],
  ...extra,
});
const [good] = openversePhotos([flickr()]);
assert.equal(good.title, 'File:My ice pop red (Flickr 01234567)');
assert.equal(good.imageinfo[0].extmetadata.LicenseShortName.value, 'CC BY 2.0');
assert.equal(good.imageinfo[0].descriptionurl, 'https://www.flickr.com/photos/ann/1');
for (const bad of [
  { license: 'by-nc' },
  { license: 'by-nd' },
  { license: 'pdm' },
  { license_version: null },
  { creator: null },
  { mature: true },
  { width: 500 },
  { filetype: 'svg' },
]) {
  assert.equal(openversePhotos([flickr(bad)]).length, 0, JSON.stringify(bad));
}

const nasa = (id, data = {}, width = 1200) => ({
  data: [{ nasa_id: id, title: `Volcano ${id}`, description: '<b>Hot</b> lava', ...data }],
  links: [
    { href: `http://images-assets.nasa.gov/${id}~small.jpg`, width: 640, height: 480 },
    { href: `http://images-assets.nasa.gov/${id}~medium.jpg`, width, height: 800 },
    { href: `http://images-assets.nasa.gov/${id}~orig.jpg` },
  ],
});
const [lava] = nasaPhotos([nasa('a b')]);
assert.equal(lava.imageinfo[0].url, 'https://images-assets.nasa.gov/a%20b~medium.jpg');
assert.equal(lava.imageinfo[0].extmetadata.ImageDescription.value, 'Hot lava');
assert.equal(nasaPhotos([nasa('c', { description: 'Copyright Ann' })]).length, 0);
assert.equal(nasaPhotos([nasa('d', {}, 700)]).length, 0);
assert.equal(nasaPhotos([nasa('e', { secondary_creator: 'Rocket Lab' })]).length, 0);
const [credited] = nasaPhotos([nasa('f', { photographer: 'NASA/Ann Lee' })]);
assert.equal(credited.imageinfo[0].extmetadata.Artist.value, 'NASA/Ann Lee');
assert.equal(nasaPhotos([1, 2, 3].map((n) => nasa(`${n}`, { title: 'Launch' }))).length, 2);

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-more-'));
const lists = path.join(root, 'content', 'photo-lists');
fs.mkdirSync(lists, { recursive: true });
const topic = (id, extra) => ({ id, title: id, en_wiki: [id], media_query: id, ...extra });
const topics = [
  topic('volcanoes', { nasa: 'volcano' }),
  topic('popsicle', { openverse: 'popsicles' }),
  topic('earmuffs', { openverse: 'earmuffs' }),
  topic('blood', {}),
];
fs.writeFileSync(path.join(root, 'content', 'expansion-topics.json'), JSON.stringify({ topics }));
for (const { id } of topics) {
  fs.writeFileSync(
    path.join(lists, `${id}.json`),
    JSON.stringify({ id, searches: { [id]: [{ title: 'File:Old.jpg' }] } }),
  );
}
let calls = 0;
let openverseLeft = 1;
globalThis.fetch = async (url) => {
  calls += 1;
  const reply = (status, body, headers = {}) => ({
    ok: status === 200,
    status,
    headers: new Headers(headers),
    json: async () => body,
  });
  if (url.host === 'images-api.nasa.gov') {
    return reply(200, {
      collection: { items: [nasa('v1'), nasa('v2', { title: 'A cat', description: '' })] },
    });
  }
  if (openverseLeft === 0) return reply(429, {}, { 'retry-after': '26002' });
  openverseLeft -= 1;
  return reply(200, { results: [flickr()] });
};
const said = [];
const run = { root, log: (line) => said.push(line) };
const pages = (id) => JSON.parse(fs.readFileSync(path.join(lists, `${id}.json`), 'utf8')).searches[id];

// The day limit stops Openverse kindly and keeps what it already found.
assert.deepEqual(await downloadMore(run), { nasa: 0, openverse: 1 });
assert.ok(said.some((line) => line.includes('try again in 8 hours')));
assert.equal(pages('volcanoes').length, 2, 'the cat photo does not fit');
assert.equal(pages('popsicle').length, 2);
assert.equal(pages('earmuffs').length, 1);
assert.equal(pages('blood').length, 1);

// The next day only the missing topic is asked for.
openverseLeft = 5;
calls = 0;
assert.deepEqual(await downloadMore(run), { nasa: 0, openverse: 0 });
assert.equal(calls, 1);
assert.equal(pages('popsicle').length, 2);
assert.equal(pages('earmuffs').length, 2);

fs.rmSync(root, { recursive: true, force: true });
console.log('download-more-photos tests: all passed.');
