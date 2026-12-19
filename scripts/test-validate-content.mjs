#!/usr/bin/env node
/**
 * Small fixture test for T14a-3c story-part checks in validate-content.mjs.
 * Loads starter-article-valid.json, applies each bad fixture override, and
 * asserts the validator reports the expected error for that new story part.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateArticleForTest } from './validate-content.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURES_DIR = path.join(ROOT, 'scripts', 'fixtures');
const BASE_PATH = path.join(FIXTURES_DIR, 'starter-article-valid.json');
const BAD_FIXTURES = [
  'bad-chunk-headings.json',
  'bad-size-it-up.json',
  'bad-weird-but-true.json',
  'bad-guess.json',
  'bad-quiz-questions.json',
];

const base = JSON.parse(fs.readFileSync(BASE_PATH, 'utf8'));
const context = {
  pack: 'starter',
  manifestById: new Map([['blue-whale', { category: 'animals' }]]),
  categories: new Set(['animals']),
  knownIds: new Set(['blue-whale', 'giant-squid', 'narwhal']),
  manifestTags: new Set(['ocean', 'giants', 'animal-talk']),
  attributionByArticle: new Map([['blue-whale', { article: 'blue-whale' }]]),
};

let failures = 0;

const baseErrors = validateArticleForTest(base, context);
if (baseErrors.length > 0) {
  console.error('valid fixture failed:');
  for (const message of baseErrors) console.error(`  - ${message}`);
  failures += 1;
}

for (const name of BAD_FIXTURES) {
  const fixture = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8'));
  const article = { ...base, ...(fixture.overrides ?? {}) };
  const errors = validateArticleForTest(article, context);
  const matched = errors.some((message) => message.includes(fixture.expected_error));
  if (!matched) {
    console.error(`${name}: expected an error containing "${fixture.expected_error}", got:`);
    for (const message of errors) console.error(`  - ${message}`);
    failures += 1;
  } else {
    console.log(`${name}: OK (caught ${errors.length} error(s))`);
  }
}

if (failures > 0) {
  process.exit(1);
}
console.log(`validate-content fixtures: ${BAD_FIXTURES.length} bad fixtures caught, valid fixture passes.`);
