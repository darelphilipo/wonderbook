#!/usr/bin/env node
/**
 * Small fixture test for T14a-3b scripts/check-grounding.mjs.
 * Builds temporary workspaces with plain content/sources/ or a fake
 * .content-cache source and public/packs/starter/articles.json, then asserts:
 *  - the grounded base fixture passes (cache and plain sources),
 *  - each bad fixture fails with its expected story/field/number-or-word,
 *  - a missing .content-cache/ prints the fetch command and exits 1.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'check-grounding.mjs');
const FIXTURES_DIR = path.join(ROOT, 'scripts', 'fixtures');
const BASE = JSON.parse(
  fs.readFileSync(path.join(FIXTURES_DIR, 'grounding-base.json'), 'utf8'),
);
const BAD_FIXTURES = [
  'bad-grounding-number.json',
  'bad-grounding-word.json',
  'bad-grounding-guess.json',
  'bad-grounding-quiz-answer.json',
  'bad-grounding-quiz-count.json',
];

function makeWorkspace({ withCache, withPlainSources = false }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wonderbook-grounding-'));
  const packDir = path.join(dir, 'public', 'packs', 'starter');
  fs.mkdirSync(packDir, { recursive: true });
  if (withPlainSources) {
    const plainDir = path.join(dir, 'content', 'sources');
    fs.mkdirSync(plainDir, { recursive: true });
    fs.writeFileSync(
      path.join(plainDir, `${BASE.article.id}.txt`),
      `## Simple\n\n## English\n${BASE.cacheText}\n`,
      'utf8',
    );
  }
  if (withCache) {
    const sourceDir = path.join(dir, '.content-cache', 'sources', 'en');
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.writeFileSync(
      path.join(sourceDir, `${BASE.article.id}.json`),
      `${JSON.stringify({
        id: BASE.article.id,
        wiki: 'en',
        text: BASE.cacheText,
        lead: '',
      }, null, 2)}\n`,
      'utf8',
    );
  }
  return { dir, articlesPath: path.join(packDir, 'articles.json') };
}

function runCheck(root) {
  const result = spawnSync(process.execPath, [SCRIPT, '--root', root], {
    encoding: 'utf8',
  });
  return {
    status: result.status,
    output: `${result.stdout ?? ''}${result.stderr ?? ''}`,
  };
}

let failures = 0;

// 1. Base fixture passes.
{
  const { dir, articlesPath } = makeWorkspace({ withCache: true });
  try {
    fs.writeFileSync(articlesPath, JSON.stringify({ articles: [BASE.article] }, null, 2), 'utf8');
    const { status, output } = runCheck(dir);
    if (status !== 0) {
      console.error(`grounding base fixture failed (exit ${status}):\n${output}`);
      failures += 1;
    } else {
      console.log('grounding base fixture: OK');
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// 1a. Every pack is checked, not only Starter: a wrong number in a new pack,
// or a new story with no saved source, fails the build.
{
  const { dir, articlesPath } = makeWorkspace({ withCache: false, withPlainSources: true });
  try {
    const bad = JSON.parse(
      fs.readFileSync(path.join(FIXTURES_DIR, 'bad-grounding-number.json'), 'utf8'),
    );
    const newPack = path.join(dir, 'public', 'packs', 'human-body-brain');
    fs.mkdirSync(newPack, { recursive: true });
    fs.writeFileSync(articlesPath, JSON.stringify({ articles: [BASE.article] }), 'utf8');
    const cases = [
      ['good story', BASE.article, 0],
      ['wrong number', { ...BASE.article, ...bad.overrides }, 1],
      ['no saved source', { ...BASE.article, id: 'no-source-here' }, 1],
    ];
    for (const [name, article, expected] of cases) {
      fs.writeFileSync(
        path.join(newPack, 'articles.json'),
        JSON.stringify({ articles: [article] }),
        'utf8',
      );
      const { status, output } = runCheck(dir);
      if (status !== expected) {
        console.error(`new pack, ${name}: expected exit ${expected}, got ${status}:\n${output}`);
        failures += 1;
      } else {
        console.log(`new pack, ${name}: OK`);
      }
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// 1b. Base fixture passes with plain content/sources/ only (no cache dir).
{
  const { dir, articlesPath } = makeWorkspace({ withCache: false, withPlainSources: true });
  try {
    fs.writeFileSync(articlesPath, JSON.stringify({ articles: [BASE.article] }, null, 2), 'utf8');
    const { status, output } = runCheck(dir);
    if (status !== 0) {
      console.error(`grounding plain-sources fixture failed (exit ${status}):\n${output}`);
      failures += 1;
    } else {
      console.log('grounding plain-sources fixture: OK');
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// 2. Each bad fixture is caught with its expected detail.
for (const name of BAD_FIXTURES) {
  const fixture = JSON.parse(
    fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8'),
  );
  const { dir, articlesPath } = makeWorkspace({ withCache: true });
  try {
    const article = { ...BASE.article, ...(fixture.overrides ?? {}) };
    fs.writeFileSync(articlesPath, JSON.stringify({ articles: [article] }, null, 2), 'utf8');
    const { status, output } = runCheck(dir);
    if (status === 0) {
      console.error(`${name}: expected failure, but check passed`);
      failures += 1;
    } else if (!output.includes(fixture.expected_error)) {
      console.error(
        `${name}: expected output to include "${fixture.expected_error}", got:\n${output}`,
      );
      failures += 1;
    } else {
      console.log(`${name}: OK (caught "${fixture.expected_error}")`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// 3. Missing .content-cache/ prints the fetch command and exits 1.
{
  const { dir, articlesPath } = makeWorkspace({ withCache: false });
  try {
    fs.writeFileSync(articlesPath, JSON.stringify({ articles: [BASE.article] }, null, 2), 'utf8');
    const { status, output } = runCheck(dir);
    const expected = 'Run node scripts/fetch-starter-sources.mjs first';
    if (status !== 1 || !output.includes(expected)) {
      console.error(`missing cache check failed (exit ${status}):\n${output}`);
      failures += 1;
    } else {
      console.log('missing cache message: OK');
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (failures > 0) process.exit(1);
console.log(
  `check-grounding fixtures: base passes, ${BAD_FIXTURES.length} bad fixtures caught, missing cache message works.`,
);
