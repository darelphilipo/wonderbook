#!/usr/bin/env node
/**
 * T-CU1: the built app must stay under 150 MB on disk so offline bundles stay
 * practical to download and install. Fails `npm run build` when `dist/` grows
 * past the limit.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_DIST_BYTES = 150 * 1024 * 1024;

/** Sum every regular file under a directory (bytes). */
export function distSizeBytes(dir) {
  let total = 0;
  const pending = [dir];
  while (pending.length > 0) {
    const current = pending.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) pending.push(full);
      else if (entry.isFile()) total += fs.statSync(full).size;
    }
  }
  return total;
}

/** Measure `dist/` and compare against the 150 MB limit. */
export function checkDistSize(
  dir,
  limitBytes = MAX_DIST_BYTES,
) {
  if (!fs.existsSync(dir)) {
    return {
      ok: false,
      bytes: 0,
      limitBytes,
      message: `check-dist-size: ${dir} is missing. Run the build first.`,
    };
  }
  const bytes = distSizeBytes(dir);
  const mb = (bytes / (1024 * 1024)).toFixed(2);
  const limitMb = (limitBytes / (1024 * 1024)).toFixed(2);
  if (bytes > limitBytes) {
    return {
      ok: false,
      bytes,
      limitBytes,
      message: `check-dist-size: dist is ${mb} MB, over the ${limitMb} MB limit.`,
    };
  }
  return {
    ok: true,
    bytes,
    limitBytes,
    message: `check-dist-size: dist is ${mb} MB (limit ${limitMb} MB).`,
  };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const root = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
  );
  const dir = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(root, 'dist');
  const result = checkDistSize(dir);
  if (!result.ok) {
    console.error(result.message);
    process.exit(1);
  }
  console.log(result.message);
}
