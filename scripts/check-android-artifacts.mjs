#!/usr/bin/env node
/**
 * WonderBook — Android artifact budget + 16 KB ELF alignment check (T-QA1b).
 *
 * Inspects built `.apk` / `.aab` files (ZIP archives) without Gradle or an
 * Android SDK. Reads the ZIP central directory straight from disk so even a
 * 180 MB bundle is checked in milliseconds:
 *   1. Size budget: Starter `.apk` < 30 MB, full `.aab` < 180 MB.
 *   2. Every `.so` entry must be STORED (uncompressed) and start on a 16 KB
 *      (16384-byte) file boundary inside the archive.
 *   3. Every 64-bit `.so` ELF must declare `p_align >= 16384` on its PT_LOAD
 *      program headers (Android 15/16 16 KB page-size requirement).
 *
 * Usage:
 *   node scripts/check-android-artifacts.mjs [artifact ...]
 *   node scripts/check-android-artifacts.mjs --dir <folder>
 *   node scripts/check-android-artifacts.mjs --strict   # fail if none found
 *
 * With no artifacts on disk (e.g. web-only CI), it prints a skip notice and
 * exits 0 unless `--strict` is passed.
 */
import fs from 'node:fs';
import path from 'node:path';

const PAGE_16K = 16384;
const MB = 1024 * 1024;
const STARTER_APK_LIMIT = 30 * MB;
const FULL_AAB_LIMIT = 180 * MB;
const EOCD_SIG = 0x06054b50;
const ZIP64_LOCATOR_SIG = 0x07064b50;
const ZIP64_EOCD_SIG = 0x06064b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;
const PT_LOAD = 1;

function parseArgs(argv) {
  const opts = { dirs: [], files: [], strict: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--strict') opts.strict = true;
    else if (arg === '--dir') {
      opts.dirs.push(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      opts.files.push(arg);
    }
  }
  return opts;
}

/** Recursively collect files ending in one of `exts` under `dir`. */
function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  const stat = fs.statSync(dir);
  if (stat.isFile()) {
    if (exts.some((ext) => dir.toLowerCase().endsWith(ext))) out.push(dir);
    return out;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, exts, out);
    else if (exts.some((ext) => entry.name.toLowerCase().endsWith(ext))) out.push(abs);
  }
  return out;
}

function readAt(fd, position, length) {
  const buf = Buffer.alloc(length);
  const read = fs.readSync(fd, buf, 0, length, position);
  if (read < length) throw new Error(`short read at ${position} (wanted ${length}, got ${read})`);
  return buf;
}

function readUInt64(buf, offset) {
  return Number(buf.readBigUInt64LE(offset));
}

/** Locate the EOCD record and return central-directory info (Zip64-aware). */
function readCentralDirectoryInfo(fd, fileSize) {
  const tailLen = Math.min(fileSize, 65557);
  const tailStart = fileSize - tailLen;
  const tail = readAt(fd, tailStart, tailLen);
  let eocdRel = -1;
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (tail.readUInt32LE(i) === EOCD_SIG) {
      eocdRel = i;
      break;
    }
  }
  if (eocdRel < 0) throw new Error('not a ZIP archive (EOCD not found)');
  const eocdAbs = tailStart + eocdRel;
  let entries = tail.readUInt16LE(eocdRel + 10);
  let cdSize = tail.readUInt32LE(eocdRel + 12);
  let cdOffset = tail.readUInt32LE(eocdRel + 16);

  if (entries === 0xffff || cdOffset === 0xffffffff || cdSize === 0xffffffff) {
    if (eocdAbs < 20) throw new Error('Zip64 locator is missing');
    const loc = readAt(fd, eocdAbs - 20, 20);
    if (loc.readUInt32LE(0) !== ZIP64_LOCATOR_SIG) throw new Error('Zip64 locator is invalid');
    const z64Offset = readUInt64(loc, 8);
    const z64 = readAt(fd, z64Offset, 56);
    if (z64.readUInt32LE(0) !== ZIP64_EOCD_SIG) throw new Error('Zip64 EOCD is invalid');
    entries = readUInt64(z64, 32);
    cdSize = readUInt64(z64, 40);
    cdOffset = readUInt64(z64, 48);
  }
  return { entries, cdSize, cdOffset };
}

/** Read the central directory entries needed to check `.so` members. */
function listEntries(fd, fileSize) {
  const { entries, cdSize, cdOffset } = readCentralDirectoryInfo(fd, fileSize);
  if (cdOffset + cdSize > fileSize) throw new Error('ZIP central directory lies outside the file');
  const cd = readAt(fd, cdOffset, cdSize);
  const out = [];
  let p = 0;
  for (let i = 0; i < entries; i += 1) {
    if (p + 46 > cd.length) break;
    if (cd.readUInt32LE(p) !== CENTRAL_SIG) throw new Error('bad central directory signature');
    const compression = cd.readUInt16LE(p + 10);
    let compressedSize = cd.readUInt32LE(p + 20);
    let uncompressedSize = cd.readUInt32LE(p + 24);
    const nameLen = cd.readUInt16LE(p + 28);
    const extraLen = cd.readUInt16LE(p + 30);
    const commentLen = cd.readUInt16LE(p + 32);
    let localOffset = cd.readUInt32LE(p + 42);
    const name = cd.toString('utf8', p + 46, p + 46 + nameLen);

    // Zip64 extended information extra field (0x0001) when 32-bit fields overflow.
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) {
      let ep = p + 46 + nameLen;
      const eEnd = ep + extraLen;
      while (ep + 4 <= eEnd) {
        const id = cd.readUInt16LE(ep);
        const size = cd.readUInt16LE(ep + 2);
        if (id === 0x0001) {
          let q = ep + 4;
          if (uncompressedSize === 0xffffffff) {
            uncompressedSize = readUInt64(cd, q);
            q += 8;
          }
          if (compressedSize === 0xffffffff) {
            compressedSize = readUInt64(cd, q);
            q += 8;
          }
          if (localOffset === 0xffffffff) localOffset = readUInt64(cd, q);
          break;
        }
        ep += 4 + size;
      }
    }
    out.push({ name, compression, compressedSize, uncompressedSize, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** Data start offset for a member (skips local header + name + extra). */
function dataOffsetFor(fd, localOffset) {
  const header = readAt(fd, localOffset, 30);
  if (header.readUInt32LE(0) !== LOCAL_SIG) throw new Error(`bad local header at ${localOffset}`);
  const nameLen = header.readUInt16LE(26);
  const extraLen = header.readUInt16LE(28);
  return localOffset + 30 + nameLen + extraLen;
}

/**
 * Inspect an ELF64 header's PT_LOAD segments.
 * Returns `{ is64, minAlign }` or null when the bytes are not an ELF.
 */
function inspectElf(fd, offset) {
  const ident = readAt(fd, offset, 16);
  if (ident.readUInt32BE(0) !== 0x7f454c46) return null;
  const is64 = ident[4] === 2;
  if (!is64) return { is64: false, minAlign: null };
  const hdr = readAt(fd, offset, 64);
  const phoff = readUInt64(hdr, 32);
  const phentsize = hdr.readUInt16LE(54);
  const phnum = hdr.readUInt16LE(56);
  let minAlign = null;
  for (let i = 0; i < phnum; i += 1) {
    const ph = readAt(fd, offset + phoff + i * phentsize, Math.min(phentsize, 56));
    if (ph.length < 56) continue;
    if (ph.readUInt32LE(0) !== PT_LOAD) continue;
    const align = readUInt64(ph, 48);
    if (align > 0 && (minAlign === null || align < minAlign)) minAlign = align;
  }
  return { is64: true, minAlign };
}

function checkArtifact(file) {
  const problems = [];
  const notes = [];
  const size = fs.statSync(file).size;
  const isAab = file.toLowerCase().endsWith('.aab');
  const limit = isAab ? FULL_AAB_LIMIT : STARTER_APK_LIMIT;
  const limitLabel = isAab ? '180 MB full bundle' : '30 MB Starter';
  if (size > limit) {
    problems.push(`size ${(size / MB).toFixed(2)} MB exceeds ${limitLabel} budget`);
  } else {
    notes.push(`size ${(size / MB).toFixed(2)} MB within ${limitLabel} budget`);
  }

  const fd = fs.openSync(file, 'r');
  try {
    const entries = listEntries(fd, size);
    const soEntries = entries.filter((e) => e.name.toLowerCase().endsWith('.so'));
    if (soEntries.length === 0) {
      problems.push('no `.so` libraries found (unexpected for a Capacitor app)');
    }
    let checked = 0;
    let smallestAlign = Infinity;
    for (const entry of soEntries) {
      const label = entry.name;
      if (entry.compression !== 0) {
        problems.push(`${label}: compressed (must be STORED for 16 KB alignment)`);
        continue;
      }
      const dataOffset = dataOffsetFor(fd, entry.localOffset);
      if (dataOffset % PAGE_16K !== 0) {
        problems.push(`${label}: zip data offset ${dataOffset} is not 16 KB aligned`);
      }
      const elf = inspectElf(fd, dataOffset);
      if (!elf) {
        problems.push(`${label}: not an ELF file`);
        continue;
      }
      if (!elf.is64) {
        notes.push(`${label}: 32-bit ELF (not subject to 64-bit 16 KB rule)`);
        continue;
      }
      checked += 1;
      if (elf.minAlign !== null && elf.minAlign < PAGE_16K) {
        problems.push(`${label}: PT_LOAD p_align ${elf.minAlign} < ${PAGE_16K}`);
      } else if (elf.minAlign !== null) {
        smallestAlign = Math.min(smallestAlign, elf.minAlign);
      }
    }
    if (checked > 0) {
      const alignText = Number.isFinite(smallestAlign) ? `${smallestAlign} bytes` : 'not declared';
      notes.push(`${soEntries.length} .so file(s), ${checked} 64-bit ELF checked (min p_align ${alignText})`);
    }
  } finally {
    fs.closeSync(fd);
  }
  return { file, size, problems, notes };
}

// ------------------------------------------------------------------ main
let opts;
try {
  opts = parseArgs(process.argv.slice(2));
} catch (err) {
  console.error(err.message);
  process.exit(2);
}

const defaultDir = path.join('android', 'app', 'build', 'outputs');
const searchDirs = opts.dirs.length > 0 ? opts.dirs : opts.files.length > 0 ? [] : [defaultDir];
let artifacts = [...opts.files];
for (const dir of searchDirs) artifacts.push(...walk(dir, ['.apk', '.aab']));
artifacts = [...new Set(artifacts.map((f) => path.resolve(f)))].sort();

console.log('WonderBook — Android artifact check\n');
if (artifacts.length === 0) {
  const msg = `No .apk or .aab files found under ${searchDirs.join(', ') || '(no directory)'}.`;
  if (opts.strict) {
    console.error(`  \u2716 ${msg}`);
    console.error('\nArtifact check FAILED — build the APK/AAB first (or drop --strict).');
    process.exit(1);
  }
  console.log(`  \u00b0 SKIP: ${msg} Run after a Gradle build or pass explicit artifact paths.`);
  process.exit(0);
}

let totalProblems = 0;
for (const file of artifacts) {
  const rel = path.relative(process.cwd(), file) || file;
  let result;
  try {
    result = checkArtifact(file);
  } catch (err) {
    totalProblems += 1;
    console.log(`  \u2716 ${rel}: ${err.message}`);
    continue;
  }
  const ok = result.problems.length === 0;
  console.log(`  ${ok ? '\u2714' : '\u2716'} ${rel}`);
  for (const note of result.notes) console.log(`      \u00b7 ${note}`);
  for (const problem of result.problems) console.log(`      \u2716 ${problem}`);
  totalProblems += result.problems.length;
}

if (totalProblems > 0) {
  console.error(`\nArtifact check FAILED — ${totalProblems} problem(s) found.`);
  process.exit(1);
}
console.log(`\nArtifact check OK — ${artifacts.length} artifact(s) within budget and 16 KB aligned.`);
