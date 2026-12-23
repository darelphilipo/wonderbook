#!/usr/bin/env node
/**
 * T-PHOTO4b unit checks:
 *   - category source lists files from Category:<topic> and one level of
 *     subcategories (at most 8), using saved sample data and no network
 *   - a missing category is not an error
 *   - NC licenses are rejected by the same rights gate
 *   - text search fallback runs only when fewer than 5 category files pass
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectCommonsCandidates,
  loadCategorySource,
  shouldSearchAfterCategory,
} from './pick-starter-photos.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLE = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, 'scripts', 'fixtures', 'photo-category-sample.json'),
    'utf8',
  ),
);

let failures = 0;
function assert(condition, message) {
  if (condition) console.log(`OK: ${message}`);
  else {
    console.error(`FAIL: ${message}`);
    failures += 1;
  }
}

function pageFor(sample) {
  const licenseHtml = `<span>${sample.license}</span>`;
  return {
    title: sample.title,
    imageinfo: [
      {
        url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(
          sample.title.replace(/^File:/, ''),
        )}`,
        thumburl: `https://upload.wikimedia.org/thumb/${encodeURIComponent(sample.title)}`,
        descriptionurl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(sample.title)}`,
        width: sample.width,
        height: sample.height,
        mime: 'image/jpeg',
        extmetadata: {
          LicenseShortName: { value: licenseHtml },
          LicenseUrl: { value: sample.license.includes('NC') ? '' : 'https://creativecommons.org/licenses/by-sa/4.0/' },
          Artist: { value: sample.author },
          ImageDescription: { value: sample.description },
          Categories: { value: 'Ankylosaurus' },
        },
      },
    ],
  };
}

let networkCalls = 0;
const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-photo-category-'));
const requestJson = async (url) => {
  networkCalls += 1;
  const parsed = new URL(url);
  const title = parsed.searchParams.get('gcmtitle');
  const type = parsed.searchParams.get('gcmtype');
  if (type === 'subcat') {
    const subcats = SAMPLE.subcats[title] || [];
    return subcats.length
      ? {
          query: {
            pages: subcats.map((name, index) => ({
              pageid: index + 1,
              ns: 14,
              title: name,
              categoryinfo: { size: 1 },
            })),
          },
        }
      : { batchcomplete: true };
  }
  const files = SAMPLE.files[title] || [];
  return files.length
    ? { query: { pages: files.map(pageFor) } }
    : { batchcomplete: true };
};

const article = {
  id: 'ankylosaurus',
  title: 'Ankylosaurus',
  en_wiki: 'Ankylosaurus',
  category: 'dinosaurs',
};
const deps = { requestJson, cacheDir };

const full = await loadCategorySource(article, {
  categoryName: 'Ankylosaurus',
  candidateOptions: { model: true },
  deps,
  refresh: true,
});
assert(full.subcategories.length === 8, 'at most 8 subcategories are used');
assert(
  full.categoriesChecked.length === 9,
  'main category plus 8 subcategories are listed',
);
assert(
  !full.categoriesChecked.includes('Category:Ankylosaurus models 9'),
  '9th subcategory is skipped',
);
assert(
  full.passing.length === 9,
  `category source passes ${full.passing.length} files (expected 9)`,
);
const badLicense = full.candidates.find((candidate) =>
  candidate.fileTitle.includes('bad license'),
);
assert(
  badLicense?.outcome === 'fail' &&
    /license not allowed/i.test(badLicense.reason),
  'NC license file is rejected by the rights gate',
);

const beforeCached = networkCalls;
const cached = await loadCategorySource(article, {
  categoryName: 'Ankylosaurus',
  candidateOptions: { model: true },
  deps,
  refresh: false,
});
assert(
  cached.passing.length === 9 && networkCalls === beforeCached,
  'category responses are served from cache',
);

const missing = await loadCategorySource(article, {
  categoryName: 'NoSuchDinoCategory',
  candidateOptions: { model: true },
  deps,
  refresh: true,
});
assert(
  missing.passing.length === 0 && missing.candidates.length === 0,
  'missing category returns no files without an error',
);

assert(shouldSearchAfterCategory(4) === true, '4 passing files falls back to search');
assert(shouldSearchAfterCategory(5) === false, '5 passing files skips text search');

let searchPagesCalls = 0;
const stegArticle = {
  id: 'stegosaurus',
  title: 'Stegosaurus',
  en_wiki: 'Stegosaurus',
  category: 'dinosaurs',
};
const searchStub = async () => {
  searchPagesCalls += 1;
  return [
    pageFor({
      title: 'File:Stegosaurus museum search fallback.jpg',
      author: 'Search Author',
      license: 'CC BY-SA 4.0',
      width: 1600,
      height: 1067,
      description: 'Stegosaurus museum model search fallback',
    }),
  ];
};
const fallback = await collectCommonsCandidates(stegArticle, {
  categoryName: 'Stegosaurus',
  candidateOptions: { model: true, sourceType: 'commons-category' },
  searchQueries: ['Stegosaurus model'],
  fetchSearchPages: searchStub,
  deps: { requestJson, cacheDir: fs.mkdtempSync(path.join(os.tmpdir(), 'wb-photo-cat2-')) },
});
assert(fallback.categoryPassing === 4, 'Stegosaurus category has 4 passing files');
assert(fallback.usedSearch === true, 'fewer than 5 passing files triggers text search');
assert(searchPagesCalls === 1, 'fallback search runs once');
assert(
  fallback.candidates.some((candidate) =>
    candidate.fileTitle.includes('search fallback'),
  ),
  'fallback search candidate is included',
);

let unexpectedSearch = 0;
const plenty = await collectCommonsCandidates(article, {
  categoryName: 'Ankylosaurus',
  candidateOptions: { model: true },
  searchQueries: ['Ankylosaurus model'],
  fetchSearchPages: async () => {
    unexpectedSearch += 1;
    return [];
  },
  deps: {
    requestJson,
    cacheDir: fs.mkdtempSync(path.join(os.tmpdir(), 'wb-photo-cat3-')),
  },
});
assert(plenty.usedSearch === false, '5 or more passing files skips text search');
assert(unexpectedSearch === 0, 'text search is never called when category is enough');

fs.rmSync(cacheDir, { recursive: true, force: true });

if (failures > 0) process.exit(1);
console.log('photo category checks: OK');
