#!/usr/bin/env node
/**
 * Build small WebP card thumbnails for every bundled story photo (T-SCALE5).
 *
 * Cards, Picked for you and stamps show a 400x267 thumbnail (20 KB or less)
 * named `<id>-thumb.webp` beside the full 800x533 plate. The reader and photo
 * zoom keep the full plate. `pick-starter-photos.mjs` calls
 * `writeThumbForPhoto` whenever it saves a photo, so later photo and story
 * tasks never miss a thumbnail.
 *
 * Usage:
 *   node scripts/make-thumbs.mjs [--only <id-or-file>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARTICLES_DIR = path.join(ROOT, 'public', 'media', 'articles');

export const THUMB_WIDTH = 400;
export const THUMB_HEIGHT = 267;
export const THUMB_MAX_BYTES = 20 * 1024;
export const THUMB_QUALITIES = [78, 68, 58, 50, 42, 34, 28, 22, 16];

/** `<id>.webp` or `<id>-2.webp` -> `<id>-thumb.webp` or `<id>-2-thumb.webp`. */
export function thumbFileName(file) {
  return String(file).replace(/\.webp$/i, '-thumb.webp');
}

/** True for the small card thumbnails, never the full plates. */
export function isThumbFileName(file) {
  return /-thumb\.webp$/i.test(file);
}

/** Where the thumbnail for a full photo path lives. */
export function thumbPathFor(photoPath) {
  return path.join(
    path.dirname(photoPath),
    thumbFileName(path.basename(photoPath)),
  );
}

/**
 * Write a 400x267 WebP thumbnail for one full story photo, lowering quality
 * until it fits the 20 KB budget. Returns the byte size and chosen quality.
 */
export async function writeThumbForPhoto(photoPath, outPath = thumbPathFor(photoPath)) {
  let buffer = null;
  let quality = THUMB_QUALITIES[THUMB_QUALITIES.length - 1];
  for (const candidate of THUMB_QUALITIES) {
    quality = candidate;
    buffer = await sharp(photoPath)
      .resize(THUMB_WIDTH, THUMB_HEIGHT, { fit: 'cover', position: 'centre' })
      .webp({ quality: candidate, effort: 6 })
      .toBuffer();
    if (buffer.length <= THUMB_MAX_BYTES) break;
  }
  fs.writeFileSync(outPath, buffer);
  return {
    path: outPath,
    bytes: buffer.length,
    quality,
    ok: buffer.length <= THUMB_MAX_BYTES,
  };
}

/** All full photo files in the articles media folder, sorted by name. */
export function listStoryPhotoFiles(dir = ARTICLES_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((file) => /\.webp$/i.test(file) && !isThumbFileName(file))
    .sort();
}

async function main() {
  const onlyIndex = process.argv.indexOf('--only');
  const only = onlyIndex >= 0 ? process.argv[onlyIndex + 1] : null;
  const files = listStoryPhotoFiles().filter((file) => {
    if (!only) return true;
    const base = file.replace(/\.webp$/i, '');
    return base === only || file === only || `${base}.webp` === only;
  });
  if (files.length === 0) {
    console.error(only ? `No story photo found for "${only}"` : 'No story photos found');
    process.exit(1);
  }
  let overBudget = 0;
  let largest = 0;
  for (const file of files) {
    const photoPath = path.join(ARTICLES_DIR, file);
    const result = await writeThumbForPhoto(photoPath);
    largest = Math.max(largest, result.bytes);
    if (!result.ok) {
      overBudget += 1;
      console.error(
        `[thumb] ${thumbFileName(file)} is ${result.bytes} bytes (over ${THUMB_MAX_BYTES})`,
      );
    }
  }
  console.log(
    `Wrote ${files.length} thumbnail(s), largest ${largest} bytes` +
      (overBudget ? `, ${overBudget} over ${THUMB_MAX_BYTES} bytes` : ''),
  );
  if (overBudget > 0) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
