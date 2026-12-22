#!/usr/bin/env node
/**
 * Fixture + output test for T-SCALE2a scripts/build-story-files.mjs.
 *
 * Checks:
 *  - splitStory keeps only INDEX_FIELDS present in the source (missing fields
 *    stay missing, extra fields go to the story file),
 *  - index entry + story file deep-equals the original article,
 *  - running the script on the Starter pack writes one story file per story
 *    and every index entry + story file rebuilds its source article (deep equal),
 *  - stale story files are removed and bad ids fail.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  INDEX_FIELDS,
  buildPack,
  mergeStory,
  readPackArticles,
  splitStory,
} from './build-story-files.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'build-story-files.mjs');
const ARTICLES_PATH = path.join(ROOT, 'public', 'packs', 'starter', 'articles.json');

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`${name}: OK`);
  } catch (err) {
    console.error(`${name}: FAILED: ${err.message}`);
    failures += 1;
  }
}

// 1. Unit split: only index fields present in the source land in the index,
//    everything else (including a future unknown field) lands in the story file.
check('splitStory partitions fields and rebuilds the exact article', () => {
  const article = {
    id: 'test-story',
    category: 'animals',
    tier: 'iconic',
    title: 'Test Story',
    hook: 'A short hook.',
    photoAlt: 'A test photo',
    photoFocus: '50% 50%',
    body: 'Body text.',
    facts: ['Fact one.'],
    related_ids: ['other-story'],
    tags: ['test'],
    search_words: ['test'],
    future_field: { keep: true },
  };
  const { entry, story } = splitStory(article);
  assert.deepEqual(Object.keys(entry), [
    'id',
    'category',
    'tier',
    'title',
    'hook',
    'photoAlt',
    'photoFocus',
    'related_ids',
    'tags',
    'search_words',
  ]);
  assert.equal('photo' in entry, false);
  assert.equal('habitat' in entry, false);
  for (const key of Object.keys(entry)) {
    assert.ok(INDEX_FIELDS.includes(key), `index unexpectedly kept ${key}`);
  }
  assert.equal('body' in entry, false);
  assert.equal('facts' in entry, false);
  assert.equal('future_field' in story, true);
  assert.equal('id' in story, false);
  assert.deepStrictEqual(mergeStory(entry, story), article);
});

// 2. Integration on a temp copy of the real Starter pack.
check('starter pack writes one story file per story that rebuilds articles.json', () => {
  const payload = JSON.parse(fs.readFileSync(ARTICLES_PATH, 'utf8'));
  const articles = readPackArticles(payload);
  const expectedCount = articles.length;
  assert.ok(expectedCount > 0, 'starter pack has no stories');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wonderbook-story-files-'));
  const packDir = path.join(dir, 'public', 'packs', 'starter');
  fs.mkdirSync(packDir, { recursive: true });
  fs.copyFileSync(ARTICLES_PATH, path.join(packDir, 'articles.json'));
  // Stale generated file from an older run must be pruned.
  fs.mkdirSync(path.join(packDir, 'stories'), { recursive: true });
  fs.writeFileSync(path.join(packDir, 'stories', 'removed-story.json'), '{}\n', 'utf8');

  const result = spawnSync(process.execPath, [SCRIPT, '--root', dir], { encoding: 'utf8' });
  assert.equal(result.status, 0, `script failed:\n${result.stdout}${result.stderr}`);

  const storyFiles = fs
    .readdirSync(path.join(packDir, 'stories'))
    .filter((name) => name.endsWith('.json'))
    .sort();
  assert.equal(storyFiles.length, expectedCount);
  assert.equal(storyFiles.includes('removed-story.json'), false);

  const indexPayload = JSON.parse(fs.readFileSync(path.join(packDir, 'index.json'), 'utf8'));
  assert.equal(indexPayload.pack, payload.pack);
  assert.equal(indexPayload.schema_version, payload.schema_version);
  assert.equal(indexPayload.articles.length, expectedCount);

  const byId = new Map(articles.map((article) => [article.id, article]));
  for (const entry of indexPayload.articles) {
    assert.ok(byId.has(entry.id), `unexpected index id ${entry.id}`);
    for (const key of Object.keys(entry)) {
      assert.ok(INDEX_FIELDS.includes(key), `${entry.id}: index kept ${key}`);
    }
    assert.equal('body' in entry, false);
    assert.equal('facts' in entry, false);
    const storyPath = path.join(packDir, 'stories', `${entry.id}.json`);
    assert.ok(fs.existsSync(storyPath), `missing story file for ${entry.id}`);
    const story = JSON.parse(fs.readFileSync(storyPath, 'utf8'));
    assert.equal('id' in story, false);
    assert.deepStrictEqual(mergeStory(entry, story), byId.get(entry.id));
  }
});

// 3. Bad ids fail loudly instead of writing an unsafe or overwritten file.
check('duplicate and unsafe ids are rejected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wonderbook-story-files-bad-'));
  fs.writeFileSync(
    path.join(dir, 'articles.json'),
    JSON.stringify({ pack: 'bad', articles: [{ id: 'same', title: 'A' }, { id: 'same', title: 'B' }] }),
    'utf8',
  );
  assert.throws(() => buildPack(dir), /duplicate story id/);

  fs.writeFileSync(
    path.join(dir, 'articles.json'),
    JSON.stringify({ pack: 'bad', articles: [{ id: '../escape', title: 'A' }] }),
    'utf8',
  );
  assert.throws(() => buildPack(dir), /missing or unsafe/);
});

if (failures > 0) {
  console.error(`build-story-files tests: ${failures} failure(s).`);
  process.exit(1);
}
console.log('build-story-files tests: all passed.');
