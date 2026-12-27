#!/usr/bin/env node
/**
 * Says which browser tests a change touches, so a run fixes them itself and
 * the full check every 5 runs finds nothing new. Run it after editing screens
 * or styles, before you finish:
 *   node scripts/affected-tests.mjs
 * It compares the unsaved work with the last commit and prints
 *   1. tests that look for a class or data name that is gone now (fix these),
 *   2. the tests that look at the changed parts, as ready commands.
 * It ends with an error while the first list is not empty.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = /data-[a-z0-9]+(?:-[a-z0-9]+)*|\b[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:__|--)[a-z0-9]+(?:-[a-z0-9]+)*/g;
const TESTS_PER_COMMAND = 10;
const MOST_TESTS = 40;

/**
 * Class names and data names in a piece of code. Plain classes such as
 * `.topbar` keep their dot, so the word `content` alone never counts.
 */
export function namesIn(text) {
  // Tokens such as var(--gap) are not class names.
  const code = text.replace(/var\([^)]*\)|(^|[\s;{])--[a-z0-9-]+/g, ' ');
  const names = new Set(code.match(NAME) ?? []);
  const inMarkup = [...code.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)].flatMap((hit) =>
    (hit[1] ?? hit[2]).split(/\s+/).map((name) => `.${name}`),
  );
  const inStyles = /[{,]\s*$/.test(code) && /^\s*[.:#a-z[]/.test(code) ? code.match(/\.[a-z][a-z0-9-]*(?![a-z0-9_-])/g) ?? [] : [];
  for (const name of [...inMarkup, ...inStyles]) {
    if (/^\.[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)) names.add(name);
  }
  return names;
}

/** Names on lines that were taken out and on lines that were put in. */
export function changedNames(diff) {
  const removed = new Set();
  const touched = new Set();
  for (const line of diff.split('\n')) {
    if (/^(\+\+\+|---)/.test(line)) continue;
    // `@@ -1 +1 @@ .card__title {` names the style rule around the change.
    const text = line.startsWith('@@') ? line.replace(/^@@.*?@@/, '') : /^[+-]/.test(line) ? line.slice(1) : '';
    for (const name of namesIn(text)) {
      touched.add(name);
      if (line.startsWith('-')) removed.add(name);
    }
  }
  return { removed, touched };
}

/** The selector of the style rule that holds line `at` (counted from 1). */
export function ruleAbove(source, at) {
  const lines = source.split('\n');
  let end = Math.min(at, lines.length) - 1;
  while (end >= 0 && !lines[end].trimEnd().endsWith('{')) {
    if (end < at - 1 && lines[end].trim() === '}') return '';
    end -= 1;
  }
  let start = end;
  while (start > 0 && lines[start - 1].trimEnd().endsWith(',')) start -= 1;
  return end < 0 ? '' : lines.slice(start, end + 1).join(' ');
}

/** Every test in a spec file with its first line and its text. */
export function testsIn(source) {
  const lines = source.split('\n');
  const starts = [];
  lines.forEach((line, index) => {
    if (/^\s*test\(\s*$/.test(line) || /^\s*test\(\s*['"`]/.test(line)) starts.push(index);
  });
  return starts.map((start, at) => {
    const text = lines.slice(start, starts[at + 1] ?? lines.length).join('\n');
    const title = text.match(/test\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`([^`]*)`)/);
    const name = (title?.[1] ?? title?.[2] ?? title?.[3] ?? '').replace(/\\(['"])/g, '$1');
    return { line: start + 1, name, text };
  });
}

/** The fixed part of a title, safe to use after -g. */
export function searchWords(name) {
  const fixed = name.split('${').map((part) => part.replace(/^[^}]*\}/, '')).sort((a, b) => b.length - a.length)[0];
  return fixed.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/["`]/g, '.');
}

const has = (text, name) =>
  new RegExp(`${name.startsWith('.') ? '\\' : '(?<![a-z0-9_-])'}${name}(?![a-z0-9_-])`).test(text);

function readAll(folder, wanted) {
  return fs
    .readdirSync(folder, { recursive: true })
    .map((name) => path.join(folder, String(name)))
    .filter((file) => wanted.test(file))
    .map((file) => ({ file, text: fs.readFileSync(file, 'utf8') }));
}

function main() {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 26 });
  const fresh = git('ls-files', '--others', '--exclude-standard', 'src').split('\n').filter(Boolean);
  let file = '';
  const diff = git('diff', '-U0', 'HEAD', '--', 'src')
    .split('\n')
    .map((line) => {
      if (line.startsWith('+++ ')) file = line.slice(6);
      const at = line.match(/^@@ -\S+ \+(\d+)/);
      if (!at || !file.endsWith('.css') || !fs.existsSync(file)) return line;
      return `@@ @@ ${ruleAbove(fs.readFileSync(file, 'utf8'), Number(at[1]))}`;
    })
    .join('\n');
  const { removed, touched } = changedNames(diff);
  for (const added of fresh.filter((name) => /\.(tsx?|css)$/.test(name))) {
    for (const name of namesIn(fs.readFileSync(added, 'utf8'))) touched.add(name);
  }
  const source = readAll('src', /\.(tsx?|css)$/).map(({ text }) => text).join('\n');
  const gone = [...removed].filter((name) => !has(source, name.replace(/^\./, '')));
  const specs = readAll('e2e', /\.ts$/);

  const stale = [];
  for (const { file, text } of specs) {
    text.split('\n').forEach((line, index) => {
      for (const name of gone) if (has(line, name)) stale.push(`${file}:${index + 1}  ${name}`);
    });
  }
  if (stale.length > 0) {
    console.log(`Fix first. ${stale.length} test lines look for something that is gone:`);
    for (const line of stale) console.log(`  ${line}`);
  } else {
    console.log('No test looks for something that is gone.');
  }

  const found = [];
  for (const { file, text } of specs) {
    if (!file.endsWith('.spec.ts')) continue;
    for (const test of testsIn(text)) {
      const hits = [...touched].filter((name) => has(test.text, name)).length;
      if (hits > 0 && test.name) found.push({ file, name: test.name, hits });
    }
  }
  found.sort((a, b) => b.hits - a.hits);
  const picked = found.slice(0, MOST_TESTS);
  console.log(`\n${found.length} tests look at the parts that changed.`);
  if (found.length > picked.length) console.log(`Run these ${picked.length} first, they look at the most changed parts:`);
  for (let at = 0; at < picked.length; at += TESTS_PER_COMMAND) {
    const part = picked.slice(at, at + TESTS_PER_COMMAND);
    const files = [...new Set(part.map(({ file }) => file))].join(' ');
    const words = [...new Set(part.map(({ name }) => searchWords(name)))].join('|');
    console.log(`npx playwright test ${files} --trace off -g "${words}"`);
  }
  if (diff.includes('+++ b/src/styles/tokens.css')) {
    console.log('\nShared tokens changed, so also run:');
    console.log('npx playwright test e2e/themes.spec.ts --trace off -g "real-pixel contrast"');
    console.log('npx playwright test e2e/design-rules.spec.ts --trace off -g "Extra large"');
  }
  if (stale.length > 0) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
