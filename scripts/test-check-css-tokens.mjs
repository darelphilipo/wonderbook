#!/usr/bin/env node
/**
 * Fixture test for T-STYLE1c check-css-tokens.mjs:
 *   - fails on a sample CSS file with raw font-size, hex color and px radius
 *   - ignores tokens.css and accepts a line with a token-ok reason comment
 *   - passes on the real repository CSS
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = fileURLToPath(import.meta.url).replace(/test-check-css-tokens\.mjs$/, 'check-css-tokens.mjs');

let failures = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`OK: ${message}`);
  } else {
    console.error(`FAIL: ${message}`);
    failures += 1;
  }
}

function makeTempRoot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-css-tokens-'));
  const stylesDir = path.join(dir, 'src', 'styles');
  fs.mkdirSync(stylesDir, { recursive: true });
  return { dir, stylesDir };
}

// 1. Sample with raw values fails.
{
  const { dir, stylesDir } = makeTempRoot();
  try {
    fs.writeFileSync(
      path.join(stylesDir, 'tokens.css'),
      '.tokens { font-size: 18px; color: #123456; border-radius: 8px; }\n',
    );
    fs.writeFileSync(
      path.join(stylesDir, 'sample.css'),
      [
        '.a { font-size: 18px; }',
        '.b { color: #123456; }',
        '.c { border-radius: 8px; }',
      ].join('\n') + '\n',
    );
    const result = spawnSync(process.execPath, [SCRIPT, '--root', dir], {
      encoding: 'utf8',
    });
    assert(result.status === 1, 'sample CSS with raw values exits 1');
    assert(
      result.stderr.includes('raw font-size'),
      'report names the raw font-size',
    );
    assert(result.stderr.includes('raw hex color'), 'report names the raw hex color');
    assert(
      result.stderr.includes('raw px border-radius'),
      'report names the raw px border-radius',
    );
    assert(
      (result.stderr.match(/sample\.css:/g) ?? []).length === 3,
      'tokens.css is skipped and sample.css reports exactly 3 problems',
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// 2. token-ok with a reason is accepted.
{
  const { dir, stylesDir } = makeTempRoot();
  try {
    fs.writeFileSync(
      path.join(stylesDir, 'sample.css'),
      '.a { background: #1c1512; /* token-ok: photo lightbox dark */ }\n',
    );
    const result = spawnSync(process.execPath, [SCRIPT, '--root', dir], {
      encoding: 'utf8',
    });
    assert(result.status === 0, 'token-ok line with a reason passes');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// 3. Main repository CSS passes.
{
  const result = spawnSync(process.execPath, [SCRIPT], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert(result.status === 0, 'main repository CSS passes');
}

if (failures > 0) {
  console.error(`test-check-css-tokens: ${failures} failure(s)`);
  process.exit(1);
}
console.log('test-check-css-tokens: OK');
