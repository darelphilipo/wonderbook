#!/usr/bin/env node
/**
 * WonderBook story file builder (T-SCALE2a).
 *
 * Reads each pack's `public/packs/<pack>/articles.json` (the single source
 * agents edit) and writes:
 *   - `public/packs/<pack>/index.json`: lightweight index entries, only the
 *     fields listed in INDEX_FIELDS (when present on the source article).
 *   - `public/packs/<pack>/stories/<id>.json`: one file per story with all
 *     remaining fields.
 *
 * Index entry + story file (merged with `{ ...entry, ...story }`) deep-equals
 * the original article from `articles.json`. Generated files are never edited
 * by hand; `npm run build` regenerates them before `vite build`.
 *
 * Usage: node scripts/build-story-files.mjs [--root <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Fields kept in index.json. Everything else goes to stories/<id>.json. */
export const INDEX_FIELDS = [
  'id',
  'category',
  'tier',
  'title',
  'hook',
  'photo',
  'photoAlt',
  'photoFocus',
  'tags',
  'related_ids',
  'search_words',
];

const SAFE_ID_RE = /^[a-z0-9][a-z0-9-]*$/;

function parseRoot() {
  const index = process.argv.indexOf('--root');
  if (index >= 0 && process.argv[index + 1]) {
    return path.resolve(process.argv[index + 1]);
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

/** Normalizes an articles.json payload (array or `{ articles: [...] }`). */
export function readPackArticles(payload) {
  const articles = Array.isArray(payload) ? payload : payload?.articles;
  if (!Array.isArray(articles)) {
    throw new Error('articles.json must be an array or { articles: [...] }');
  }
  return articles;
}

/**
 * Splits one article into its index entry and its story-file body.
 * Fields absent from the source are left out so merging the two halves
 * rebuilds the exact original article.
 */
export function splitStory(article) {
  if (!article || typeof article !== 'object' || Array.isArray(article)) {
    throw new Error('story article must be an object');
  }
  const indexFields = new Set(INDEX_FIELDS);
  const entry = {};
  const story = {};
  for (const key of Object.keys(article)) {
    if (indexFields.has(key)) entry[key] = article[key];
    else story[key] = article[key];
  }
  return { entry, story };
}

/** Rebuilds one story from its index entry and story-file body. */
export function mergeStory(entry, story) {
  return { ...entry, ...story };
}

/** True when an object has an own property (keeps missing fields missing). */
function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

/** Builds and writes the index and story files for one pack directory. */
export function buildPack(packDir) {
  const articlesPath = path.join(packDir, 'articles.json');
  if (!fs.existsSync(articlesPath)) return null;

  const payloadText = fs.readFileSync(articlesPath, 'utf8');
  let payload;
  try {
    payload = JSON.parse(payloadText);
  } catch (err) {
    throw new Error(`${articlesPath}: could not parse JSON: ${err.message}`);
  }
  const articles = readPackArticles(payload);
  const storiesDir = path.join(packDir, 'stories');
  fs.mkdirSync(storiesDir, { recursive: true });

  const seen = new Set();
  const entries = [];
  for (const article of articles) {
    const id = article?.id;
    if (typeof id !== 'string' || !SAFE_ID_RE.test(id)) {
      throw new Error(`${articlesPath}: story id ${JSON.stringify(id)} is missing or unsafe`);
    }
    if (seen.has(id)) {
      throw new Error(`${articlesPath}: duplicate story id "${id}"`);
    }
    seen.add(id);
    const { entry, story } = splitStory(article);
    if (!hasOwn(entry, 'id')) entry.id = id;
    entries.push(entry);
    fs.writeFileSync(
      path.join(storiesDir, `${id}.json`),
      `${JSON.stringify(story, null, 2)}\n`,
      'utf8',
    );
  }

  // Remove story files for ids no longer in the pack so stale files never ship.
  for (const name of fs.readdirSync(storiesDir)) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -'.json'.length);
    if (!seen.has(id)) fs.rmSync(path.join(storiesDir, name), { force: true });
  }

  const packMeta = {};
  if (!Array.isArray(payload)) {
    if (hasOwn(payload, 'pack')) packMeta.pack = payload.pack;
    if (hasOwn(payload, 'schema_version')) packMeta.schema_version = payload.schema_version;
  }
  if (!hasOwn(packMeta, 'pack')) packMeta.pack = path.basename(packDir);
  if (!hasOwn(packMeta, 'schema_version')) packMeta.schema_version = 1;

  const indexPayload = { ...packMeta, articles: entries };
  fs.writeFileSync(
    path.join(packDir, 'index.json'),
    `${JSON.stringify(indexPayload, null, 2)}\n`,
    'utf8',
  );
  return { pack: packMeta.pack, count: entries.length };
}

function main() {
  const root = parseRoot();
  const packsDir = path.join(root, 'public', 'packs');
  if (!fs.existsSync(packsDir)) {
    console.log('build-story-files: no public/packs directory yet.');
    return;
  }
  const packDirs = fs
    .readdirSync(packsDir, { withFileTypes: true })
    .filter((dirent) => dirent.isDirectory())
    .map((dirent) => path.join(packsDir, dirent.name))
    .filter((dir) => fs.existsSync(path.join(dir, 'articles.json')))
    .sort();
  if (packDirs.length === 0) {
    console.log('build-story-files: no pack articles.json found.');
    return;
  }
  for (const dir of packDirs) {
    const result = buildPack(dir);
    console.log(
      `build-story-files: ${result.pack} (${result.count} stories) -> index.json + stories/`,
    );
  }
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  try {
    main();
  } catch (err) {
    console.error(`build-story-files: ${err.message}`);
    process.exit(1);
  }
}
