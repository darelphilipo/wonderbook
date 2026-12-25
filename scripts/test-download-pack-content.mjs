#!/usr/bin/env node
/** Tests download-pack-content.mjs with a fake Wikipedia. No real network. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.WONDERBOOK_FETCH_GAP_MS = '0';
const { isOnTopic, topicStems, withoutOwnWords } = await import('./saved-photos.mjs');
const { downloadPack, joinPages, slimPhotos } = await import(
  './download-pack-content.mjs'
);

const real = JSON.parse(
  fs.readFileSync(new URL('../content/expansion-topics.json', import.meta.url)),
).topics;
assert.equal(new Set(real.map((topic) => topic.id)).size, real.length);
for (const topic of real) {
  assert.match(topic.id, /^[a-z0-9-]+$/);
  assert.ok(topic.en_wiki.length && topic.simple_wiki.length && topic.media_query);
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-pack-'));
const topic = (id, en, simple = en) => ({
  id,
  en_wiki: [en],
  simple_wiki: [simple],
  media_query: `${id} photo`,
});
const topics = [
  ...Array.from({ length: 12 }, (_, n) => topic(`t${n}`, `Page ${n}`)),
  topic('gone', 'Missing page'),
  topic('list', 'Meanings'),
];
// Page 6 has two categories, and one of them does not exist.
topics[6].commons = ['Wrong name', 'Real'];
fs.mkdirSync(path.join(root, 'content'));
fs.writeFileSync(
  path.join(root, 'content', 'expansion-topics.json'),
  JSON.stringify({ topics }),
);

const photo = (title, license, extra = {}) => ({
  title,
  index: 1,
  imageinfo: [
    {
      url: 'https://x/a.jpg',
      thumburl: 'https://x/1920.jpg',
      width: 3000,
      height: 2000,
      mime: 'image/jpeg',
      extmetadata: { LicenseShortName: { value: license }, Artist: { value: '<a>Ann</a>' } },
      ...extra,
    },
  ],
});

let open = 0;
let calls = 0;
let failAt = 0;
let searches = 0;
let searchBusy = true;
globalThis.fetch = async (url) => {
  open += 1;
  calls += 1;
  assert.equal(open, 1, 'two requests overlapped');
  await new Promise((resolve) => setTimeout(resolve, 1));
  open -= 1;
  if (calls === failAt) return { ok: false, status: 404, headers: new Headers() };
  const params = url.searchParams;
  let pages;
  if (params.get('generator') === 'categorymembers') {
    pages =
      params.get('gcmtitle') === 'Category:Real'
        ? Array.from({ length: 9 }, (_, n) => photo(`File:Real ${n}.jpg`, 'CC0'))
        : undefined;
  } else if (params.get('generator') === 'search') {
    searches += 1;
    if (searchBusy) {
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({ error: { code: 'cirrussearch-too-busy-error', info: 'busy' } }),
      };
    }
    pages = [photo('File:Good.jpg', 'CC BY 4.0'), photo('File:Bad.jpg', 'CC BY-NC 4.0')];
  } else if (params.get('prop') === 'images') {
    // Page 5 has too few photos of its own, so it needs the search.
    pages = params.get('titles').split('|').map((title) => ({
      title,
      images:
        title === 'Page 5'
          ? [{ title: 'File:Only.jpg' }]
          : Array.from({ length: 60 }, (_, n) => ({ title: `File:${title} ${n}.jpg` })).concat({
              title: 'File:Icon.svg',
            }),
    }));
  } else if (params.get('prop') === 'imageinfo') {
    const titles = params.get('titles').split('|');
    assert.ok(titles.length <= 50 && !titles.includes('File:Icon.svg'));
    pages = titles.map((title) =>
      title.endsWith(' 1.jpg') ? { title, missing: true } : photo(title, 'CC BY 4.0'),
    );
  } else {
    const titles = params.get('titles').split('|');
    assert.ok(titles.length <= 10);
    pages = titles.map((title) => {
      if (title === 'Missing page') return { title, missing: true };
      if (title === 'Meanings') return { title, pageprops: { disambiguation: '' }, revisions: [] };
      // A long answer can arrive without its text; it must be asked for again.
      if (title === 'Page 3' && titles.length > 1) return { title, pageid: 3 };
      const content = `'''${title}''' is real. ${'Some words here. '.repeat(120)}\n== History ==\nOld times.`;
      return { title, pageid: 1, revisions: [{ slots: { main: { content } } }] };
    });
  }
  return {
    ok: true,
    status: 200,
    headers: new Headers(),
    json: async () => ({ query: { pages } }),
  };
};

const quiet = { root, log: () => {} };
const file = (...parts) => path.join(root, 'content', ...parts);

// A lost connection keeps what was saved, and the next run carries on.
failAt = 6;
await assert.rejects(downloadPack(quiet));
const kept = fs.readdirSync(file('sources')).length;
assert.ok(kept >= 10, `kept ${kept}`);
failAt = 0;
// A busy search costs only the topics that need it, and is asked just once.
const busy = await downloadPack(quiet);
assert.equal(busy.ready, 12);
assert.ok(busy.problems.some((line) => line.includes('Category:Wrong name')));
assert.equal(searches, 1);
assert.ok(busy.problems.some((line) => line.startsWith('t5: only 0 fitting photos')));
searchBusy = false;
const result = await downloadPack(quiet);
assert.equal(result.ready, 12);
assert.ok(result.problems.some((line) => line.includes('Missing page')));
assert.ok(result.problems.some((line) => line.includes('list of meanings')));
assert.ok(!fs.existsSync(file('sources', 'gone.txt')));

const text = fs.readFileSync(file('sources', 't3.txt'), 'utf8');
assert.match(text, /^## Simple\nPage 3 is real\.[\s\S]*\n\n## English\nPage 3 is real\./);
const list = JSON.parse(fs.readFileSync(file('photo-lists', 't3.json'), 'utf8'));
assert.equal(list.searches['t3 photo'].length, 59);
const mixed = JSON.parse(fs.readFileSync(file('photo-lists', 't5.json'), 'utf8'));
assert.deepEqual(
  mixed.searches['t5 photo'].map((page) => page.title),
  ['File:Only.jpg', 'File:Good.jpg'],
);
assert.equal(
  list.searches['t3 photo'][0].imageinfo[0].extmetadata.Artist.value,
  'Ann',
);
assert.ok(!fs.readdirSync(file('sources')).some((name) => name.endsWith('.part')));

// Finished topics are never asked for again.
const before = calls;
await downloadPack(quiet);
const six = JSON.parse(fs.readFileSync(file('photo-lists', 't6.json'), 'utf8'));
assert.equal(six.searches['t6 photo'][0].title, 'File:Real 0.jpg');
assert.equal(six.searches['t6 photo'].filter((page) => page.fits).length, 9);
assert.ok(calls - before <= 8, `asked ${calls - before} times`);

// Every page gets a fair share, and short pages leave their room to long ones.
const joined = joinPages(['short', 'a '.repeat(5000), 'b '.repeat(5000)], 4000);
assert.ok(Buffer.byteLength(joined) <= 4000 && Buffer.byteLength(joined) > 3500);
assert.ok(joined.startsWith('short') && joined.includes('a a') && joined.includes('b b'));
assert.equal(slimPhotos([photo('File:S.jpg', 'CC0', { width: 500 })]).length, 0);

fs.rmSync(root, { recursive: true, force: true });
// Only photos that name the topic count, and own words are per topic.
const named = (title) => ({ title, imageinfo: [{ extmetadata: {} }] });
const digestion = topicStems({
  title: 'How Food Is Digested',
  en_wiki: ['Human digestive system'],
  media_query: 'digestive system anatomical model',
});
assert.ok(isOnTopic(named('File:Digestion in the stomach.jpg'), digestion));
assert.ok(!isOnTopic(named('File:Catalina Macaw.jpg'), digestion));
assert.ok(!isOnTopic(named('File:Human food model.jpg'), digestion));
assert.ok(!/blood/i.test(withoutOwnWords('Red blood cells, bleeding', 'blood')));
assert.match(withoutOwnWords('Red blood cells, bleeding', 'blood'), /bleeding/);
assert.match(withoutOwnWords('blood', 'cheetah'), /blood/);
assert.equal(withoutOwnWords('blood', 'constructor'), 'blood');

console.log('download-pack-content tests: all passed.');
