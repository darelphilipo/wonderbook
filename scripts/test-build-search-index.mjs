#!/usr/bin/env node
/**
 * Fixture + output test for T-SCALE2b-2 scripts/build-search-index.mjs.
 *
 * Checks:
 *  - the script writes search-explorer.json and search-scholar.json for every
 *    Starter story (ids present, no duplicates),
 *  - the app's cached `loadStorySearch(level)` loads the files from fetch,
 *    retries after a failed load and caches the same promise after success,
 *  - 6 queries return the same ranked ids from the loaded files as from the
 *    in-memory MiniSearch index (Explorer and Scholar),
 *  - `checkPackSearchIndexes` fails on missing files and mismatched ids.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildStorySearch, loadStorySearch, searchStoryIds } from '../src/content/storySearch.ts';
import { mapStoryBody } from '../src/content/storyLoader.ts';
import { checkPackSearchIndexes } from './validate-content.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'build-search-index.mjs');
const ARTICLES_PATH = path.join(ROOT, 'public', 'packs', 'starter', 'articles.json');
const OPTIONS_PATH = path.join(ROOT, 'src', 'content', 'searchOptions.json');
const QUERIES = [
  'whale',
  'pengin',
  'dinosaur',
  'black hole',
  'mummy',
  'space',
];

let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`${name}: OK`);
  } catch (err) {
    console.error(`${name}: FAILED: ${err.message}`);
    failures += 1;
  }
}

const payload = JSON.parse(fs.readFileSync(ARTICLES_PATH, 'utf8'));
const rawArticles = Array.isArray(payload) ? payload : payload.articles;
const expectedCount = rawArticles.length;
assert.ok(expectedCount > 0, 'starter pack has no stories');
const articles = rawArticles.map((article) => ({
  id: article.id,
  category: article.category,
  title: article.title,
  hook: article.hook,
  ...(article.search_words ? { search_words: article.search_words } : {}),
  ...(article.tags ? { tags: article.tags } : {}),
  ...mapStoryBody(article),
}));
const inMemory = {
  explorer: buildStorySearch(articles, (article) => article.body),
  scholar: buildStorySearch(articles, (article) => article.scholarBody),
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wonderbook-search-index-'));
const packDir = path.join(dir, 'public', 'packs', 'starter');
fs.mkdirSync(packDir, { recursive: true });
fs.mkdirSync(path.join(dir, 'src', 'content'), { recursive: true });
fs.copyFileSync(ARTICLES_PATH, path.join(packDir, 'articles.json'));
fs.copyFileSync(OPTIONS_PATH, path.join(dir, 'src', 'content', 'searchOptions.json'));

const result = spawnSync(process.execPath, [SCRIPT, '--root', dir], { encoding: 'utf8' });
let filesWritten = false;

await check('script writes both search indexes for every Starter story', () => {
  assert.equal(result.status, 0, `script failed:\n${result.stdout}${result.stderr}`);
  const expectedIds = new Set(rawArticles.map((article) => article.id));
  for (const level of ['explorer', 'scholar']) {
    const filePath = path.join(packDir, `search-${level}.json`);
    assert.ok(fs.existsSync(filePath), `missing search-${level}.json`);
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const ids = Object.values(data.documentIds ?? {});
    assert.equal(ids.length, expectedCount);
    assert.equal(new Set(ids).size, expectedCount);
    for (const id of ids) assert.ok(expectedIds.has(id), `unknown id ${id}`);
  }
  filesWritten = true;
});

if (filesWritten) {
  const originalFetch = globalThis.fetch;
  let fetches = 0;
  let failExplorer = true;
  globalThis.fetch = async (url) => {
    fetches += 1;
    const match = String(url).match(/search-(explorer|scholar)\.json$/);
    if (!match) return new Response('missing', { status: 404 });
    if (failExplorer && match[1] === 'explorer') {
      return new Response('missing', { status: 404 });
    }
    const text = fs.readFileSync(path.join(packDir, `search-${match[1]}.json`), 'utf8');
    return new Response(text, { status: 200 });
  };

  try {
    await check('failed search load retries and then caches one promise per level', async () => {
      await assert.rejects(loadStorySearch('explorer'), /not found/);
      assert.equal(fetches, 1);
      failExplorer = false;
      const first = loadStorySearch('explorer');
      const second = loadStorySearch('explorer');
      assert.equal(first, second);
      await first;
      assert.equal(fetches, 2);
      const again = loadStorySearch('explorer');
      assert.equal(first, again);
      await loadStorySearch('scholar');
      assert.equal(fetches, 3);
    });

    await check('6 queries match in-memory ids for Explorer and Scholar', async () => {
      for (const level of ['explorer', 'scholar']) {
        const loaded = await loadStorySearch(level);
        for (const query of QUERIES) {
          const expected = searchStoryIds(inMemory[level], query);
          const actual = searchStoryIds(loaded, query);
          assert.deepEqual(actual, expected, `${level} query "${query}" differs`);
          assert.ok(expected.length > 0, `${level} query "${query}" found nothing`);
        }
      }
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  await check('validator check passes matching ids and fails missing or mismatched ids', () => {
    const ids = rawArticles.map((article) => article.id);
    assert.deepEqual(checkPackSearchIndexes(packDir, ids), []);

    const mismatch = checkPackSearchIndexes(packDir, [...ids.slice(1), 'extra-story']);
    assert.ok(mismatch.some((message) => message.includes('missing ids')));
    assert.ok(mismatch.some((message) => message.includes('unknown ids')));

    fs.rmSync(path.join(packDir, 'search-scholar.json'));
    const missing = checkPackSearchIndexes(packDir, ids);
    assert.ok(missing.some((message) => message.includes('search-scholar.json is missing')));
  });
}

if (failures > 0) {
  console.error(`build-search-index tests: ${failures} failure(s).`);
  process.exit(1);
}
console.log('build-search-index tests: all passed.');
