#!/usr/bin/env node
/**
 * WonderBook search index builder (T-SCALE2b-2).
 *
 * Reads each pack's `public/packs/<pack>/articles.json` and writes two
 * prebuilt MiniSearch indexes:
 *   - `search-explorer.json` (indexes the Explorer text)
 *   - `search-scholar.json` (indexes the Scholar text)
 *
 * Options come from `src/content/searchOptions.json`, shared with
 * `src/content/storySearch.ts` so the build and the app always agree.
 * Generated files are never edited by hand; `npm run build` regenerates them
 * before `vite build`.
 *
 * Usage: node scripts/build-search-index.mjs [--root <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import MiniSearch from 'minisearch';

export const SEARCH_LEVELS = ['explorer', 'scholar'];

const SAFE_ID_RE = /^[a-z0-9][a-z0-9-]*$/;

function parseRoot() {
  const index = process.argv.indexOf('--root');
  if (index >= 0 && process.argv[index + 1]) {
    return path.resolve(process.argv[index + 1]);
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

/** Reads the shared MiniSearch options from `src/content/searchOptions.json`. */
export function readSearchOptions(root) {
  const optionsPath = path.join(root, 'src', 'content', 'searchOptions.json');
  const text = fs.readFileSync(optionsPath, 'utf8');
  let options;
  try {
    options = JSON.parse(text);
  } catch (err) {
    throw new Error(`${optionsPath}: could not parse JSON: ${err.message}`);
  }
  return {
    idField: options.idField,
    fields: options.fields,
    storeFields: options.storeFields,
    fuzzyFields: options.fuzzyFields ?? [],
    boost: options.boost,
    prefixMinLength: options.prefixMinLength,
    fuzzyMinLength: options.fuzzyMinLength,
    fuzzyRatio: options.fuzzyRatio,
    combineWith: options.combineWith,
  };
}

/** MiniSearch constructor options extracted from the shared config. */
export function indexOptionsFrom(options) {
  return {
    idField: options.idField,
    fields: options.fields,
    storeFields: options.storeFields,
  };
}

/**
 * T-FIX46: query tree matching `storySearchQuery` in storySearch.ts. Each
 * typed word is an OR of exact/prefix on every field and exact/prefix plus
 * one-letter typo on `fuzzyFields` only; words are joined with AND.
 */
export function buildSearchQuery(query, options) {
  const words = query.split(/[\n\r\p{Z}\p{P}]+/u).filter(Boolean);
  if (words.length === 0) return null;
  const fuzzyFields = options.fuzzyFields ?? [];
  const exactFields = options.fields.filter(
    (field) => !fuzzyFields.includes(field),
  );
  const prefix = (term) => term.length >= options.prefixMinLength;
  const fuzzy = (term) =>
    term.length >= options.fuzzyMinLength ? options.fuzzyRatio : false;
  return {
    combineWith: options.combineWith,
    queries: words.map((word) => ({
      combineWith: 'OR',
      queries: [
        { fields: [...fuzzyFields], queries: [word], prefix, fuzzy },
        { fields: [...exactFields], queries: [word], prefix, fuzzy: false },
      ],
    })),
  };
}

/** Search options passed with the nested query from the shared config. */
export function queryOptionsFrom(options) {
  return { boost: options.boost };
}

/** Normalizes `word_to_know` (one entry or a list) into glossary text. */
function glossaryText(word) {
  const entries = Array.isArray(word) ? word : word ? [word] : [];
  return entries
    .map((entry) => `${entry?.word ?? ''} ${entry?.meaning ?? ''}`.trim())
    .join(' ');
}

/** One story as MiniSearch sees it, matching `searchDoc` in storySearch.ts. */
export function searchDoc(article, level) {
  return {
    id: article.id,
    title: article.title ?? '',
    search_words: (article.search_words ?? []).join(' '),
    tags: (article.tags ?? []).join(' '),
    hook: article.hook ?? '',
    facts: (article.facts ?? []).join(' '),
    glossary: glossaryText(article.word_to_know),
    body: (level === 'scholar' ? article.scholarBody : article.body) ?? '',
  };
}

/** Builds one reading level's MiniSearch index from raw pack articles. */
export function buildSearchIndex(articles, level, options) {
  const index = new MiniSearch(indexOptionsFrom(options));
  index.addAll(articles.map((article) => searchDoc(article, level)));
  return index;
}

/** Ranked ids for one query with the shared search options. */
export function searchIds(index, query, options) {
  const needle = query.trim();
  if (!needle) return [];
  const searchQuery = buildSearchQuery(needle, options);
  if (!searchQuery) return [];
  const results = index.search(searchQuery, queryOptionsFrom(options));
  return results.map((result) => String(result.id));
}

/** Normalizes an articles.json payload (array or `{ articles: [...] }`). */
function readPackArticles(payload) {
  const articles = Array.isArray(payload) ? payload : payload?.articles;
  if (!Array.isArray(articles)) {
    throw new Error('articles.json must be an array or { articles: [...] }');
  }
  return articles;
}

/** Builds and writes both search index files for one pack directory. */
export function buildPackSearch(packDir, options) {
  const articlesPath = path.join(packDir, 'articles.json');
  if (!fs.existsSync(articlesPath)) return null;

  let payload;
  try {
    payload = JSON.parse(fs.readFileSync(articlesPath, 'utf8'));
  } catch (err) {
    throw new Error(`${articlesPath}: could not parse JSON: ${err.message}`);
  }
  const articles = readPackArticles(payload);
  const seen = new Set();
  for (const article of articles) {
    const id = article?.id;
    if (typeof id !== 'string' || !SAFE_ID_RE.test(id)) {
      throw new Error(
        `${articlesPath}: story id ${JSON.stringify(id)} is missing or unsafe`,
      );
    }
    if (seen.has(id)) {
      throw new Error(`${articlesPath}: duplicate story id "${id}"`);
    }
    seen.add(id);
  }

  for (const level of SEARCH_LEVELS) {
    const index = buildSearchIndex(articles, level, options);
    fs.writeFileSync(
      path.join(packDir, `search-${level}.json`),
      `${JSON.stringify(index)}\n`,
      'utf8',
    );
  }
  return { pack: path.basename(packDir), count: seen.size };
}

function main() {
  const root = parseRoot();
  const packsDir = path.join(root, 'public', 'packs');
  if (!fs.existsSync(packsDir)) {
    console.log('build-search-index: no public/packs directory yet.');
    return;
  }
  const packDirs = fs
    .readdirSync(packsDir, { withFileTypes: true })
    .filter((dirent) => dirent.isDirectory())
    .map((dirent) => path.join(packsDir, dirent.name))
    .filter((dir) => fs.existsSync(path.join(dir, 'articles.json')))
    .sort();
  if (packDirs.length === 0) {
    console.log('build-search-index: no pack articles.json found.');
    return;
  }
  const options = readSearchOptions(root);
  for (const dir of packDirs) {
    const result = buildPackSearch(dir, options);
    console.log(
      `build-search-index: ${result.pack} (${result.count} stories) -> search-explorer.json + search-scholar.json`,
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
    console.error(`build-search-index: ${err.message}`);
    process.exit(1);
  }
}
