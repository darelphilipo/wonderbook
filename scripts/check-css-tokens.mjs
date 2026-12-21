#!/usr/bin/env node
/**
 * WonderBook CSS token gate (T-STYLE1c).
 *
 * Fails the build on raw values in `src/styles/*.css` outside `tokens.css`:
 *   - a `font-size` using rem, px or em
 *   - a hex color
 *   - a px `border-radius`
 *
 * A true one-off keeps a `token-ok: reason` comment on the same line.
 *
 * Usage: node scripts/check-css-tokens.mjs [--root <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAW_FONT_SIZE_RE = /font-size\s*:[^;{}]*\d+(?:\.\d+)?\s*(?:px|rem|em)\b/i;
const RAW_BORDER_RADIUS_PX_RE = /border-radius\s*:[^;{}]*\d+(?:\.\d+)?px\b/i;
const RAW_HEX_RE = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b/g;
const TOKEN_OK_RE = /\/\*\s*token-ok:\s*\S.*?\*\//;

function parseRoot() {
  const index = process.argv.indexOf('--root');
  if (index >= 0 && process.argv[index + 1]) {
    return path.resolve(process.argv[index + 1]);
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

/** Remove block comments but keep newlines so line numbers stay intact. */
function stripBlockComments(css) {
  let out = '';
  let inComment = false;
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    const next = css[i + 1];
    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i += 1;
      } else if (ch === '\n') {
        out += '\n';
      }
    } else if (ch === '/' && next === '*') {
      inComment = true;
      i += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

/** Test hook: returns one message per raw value in a CSS string. */
export function checkCssText(cssText, fileLabel = '<css>') {
  const originalLines = cssText.split(/\r?\n/);
  const codeLines = stripBlockComments(cssText).split(/\r?\n/);
  const violations = [];
  for (let i = 0; i < codeLines.length; i += 1) {
    const code = codeLines[i];
    if (!code.trim()) continue;
    if (TOKEN_OK_RE.test(originalLines[i] ?? '')) continue;

    const fontSize = code.match(RAW_FONT_SIZE_RE);
    if (fontSize) {
      violations.push(
        `${fileLabel}:${i + 1}: raw font-size "${fontSize[0].trim()}" ` +
          '(use a type token or /* token-ok: reason */)',
      );
    }

    const radius = code.match(RAW_BORDER_RADIUS_PX_RE);
    if (radius) {
      violations.push(
        `${fileLabel}:${i + 1}: raw px border-radius "${radius[0].trim()}" ` +
          '(use a radius token or /* token-ok: reason */)',
      );
    }

    for (const match of code.matchAll(RAW_HEX_RE)) {
      violations.push(
        `${fileLabel}:${i + 1}: raw hex color ${match[0]} ` +
          '(use a token or /* token-ok: reason */)',
      );
    }
  }
  return violations;
}

/** Checks every feature stylesheet under `src/styles` except tokens.css. */
export function checkStyles(root) {
  const stylesDir = path.join(root, 'src', 'styles');
  if (!fs.existsSync(stylesDir)) {
    return ['src/styles is missing'];
  }
  const files = fs
    .readdirSync(stylesDir)
    .filter((name) => name.endsWith('.css') && name !== 'tokens.css')
    .sort();
  const violations = [];
  for (const file of files) {
    const css = fs.readFileSync(path.join(stylesDir, file), 'utf8');
    violations.push(...checkCssText(css, `src/styles/${file}`));
  }
  return violations;
}

function main() {
  const root = parseRoot();
  const violations = checkStyles(root);
  if (violations.length > 0) {
    console.error(`check-css-tokens: ${violations.length} problem(s) found:`);
    for (const message of violations) console.error(`  - ${message}`);
    process.exit(1);
  }
  console.log('check-css-tokens: OK');
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) main();
