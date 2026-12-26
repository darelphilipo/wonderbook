#!/usr/bin/env node
/**
 * Runs every `scripts/test-*.mjs` file, four at a time, as part of
 * `npm run build`. A new test file is picked up by its name alone. Prints one
 * line when all pass, or the full output of each one that failed.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TIME_LIMIT_MS = 60_000;

const waiting = fs
  .readdirSync(HERE)
  .filter((name) => /^test-.*\.mjs$/.test(name))
  .sort();
const total = waiting.length;
const failed = [];

function runOne(name) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(HERE, name)], {
      cwd: path.resolve(HERE, '..'),
      timeout: TIME_LIMIT_MS,
    });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('error', (error) => {
      failed.push({ name, output: String(error) });
      resolve();
    });
    child.on('close', (code, signal) => {
      if (code !== 0) {
        const why = signal ? `stopped after ${TIME_LIMIT_MS / 1000}s` : '';
        failed.push({ name, output: `${output}${why}` });
      }
      resolve();
    });
  });
}

async function worker() {
  while (waiting.length > 0) await runOne(waiting.shift());
}

await Promise.all([worker(), worker(), worker(), worker()]);

if (total === 0 || failed.length > 0) {
  for (const { name, output } of failed) {
    console.error(`\nFAILED: scripts/${name}\n${output.trim()}`);
  }
  console.error(`\nscript tests: ${failed.length} of ${total} files failed`);
  process.exit(1);
}
console.log(`script tests: all ${total} files passed.`);
