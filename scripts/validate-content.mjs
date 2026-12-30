#!/usr/bin/env node
/**
 * WonderBook content QA gate (T14a-3).
 *
 * Enforces CONTENT_RULES.md at build time:
 *   1. Manifest structure: unique slugs, valid categories, 3-6 tags from the
 *      shared `tags` list (each used tag appears on at least 3 articles), valid
 *      `related_ids`, and existing plates + attribution for the 12 Starter
 *      photos that ship today.
 *   2. Attribution allowlist: only Public Domain, CC0, CC BY and CC BY-SA,
 *      never NC / ND / fair use / GFDL / copyrighted / AI-generated media.
 *      Every bundled photo needs author, license, source and a real file.
 *   3. Pack articles (`public/packs/<pack>/articles.json`, when present):
 *      required Kid Mode fields, zero em dashes, no links or raw HTML,
 *      section 2 readability bounds (word counts + Flesch-Kincaid grade),
 *      valid quiz/at_a_glance/word_to_know shapes, valid `related_ids`
 *      (including at least one story on another shelf), `tags` and
 *      `search_words`, the 4 story parts (`chunk_headings` + 3 paragraphs,
 *      `size_it_up`, `weird_but_true`; `guess` is optional) required for starter pack
 *      stories, and a kid-safety word scan across every kid text field.
 *   4. `src/i18n/en.json`: zero em dashes in Kid Mode UI copy.
 *   5. Quiz answer spots (T-FIX29): one story never puts every right answer in
 *      the same slot, a pack of 10+ stories never puts more than half of the
 *      quiz or `guess` answers in one slot, a `guess` question never repeats a
 *      quiz question, and a quiz answer with a number needs number choices.
 *   6. Metric units only: no mph, miles, feet, foot, ft, pounds or lb.
 *   7. US spelling & word check (T-CONTENT2b-2): every lowercase kid-text
 *      word must be known to `dictionary-en` (plurals and 's match their base)
 *      or listed in content/words-ok.txt; science terms in
 *      content/words-scholar.txt are allowed only in scholarBody, and title /
 *      word_to_know terms count as taught.
 *
 * Usage: node scripts/validate-content.mjs [--root <dir>]
 * Wired into `npm run build` as a hard gate (exit code 1 on any failure).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { syllable } from 'syllable';
import nspell from 'nspell';
import dictionaryEn from 'dictionary-en';
import {
  THUMB_MAX_BYTES,
  isThumbFileName,
  thumbFileName,
} from './make-thumbs.mjs';
import {
  PHOTO_KINDS,
  altMentionsPhotoKind,
  altSaysArtwork,
  isBodyStory,
  isPaleoartTitle,
  medicalDrawing,
  titlePhotoKindHints,
} from './photo-kind.mjs';

function parseRoot() {
  const index = process.argv.indexOf('--root');
  if (index >= 0 && process.argv[index + 1]) {
    return path.resolve(process.argv[index + 1]);
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

const ROOT = parseRoot();
const MANIFEST_PATH = path.join(ROOT, 'content', 'manifest.json');
const SHIPPED_IDS_PATH = path.join(ROOT, 'content', 'shipped-ids.json');
const RECORDS_PATH = path.join(ROOT, 'src', 'content', 'records.json');
const ARTICLES_MEDIA_DIR = path.join(ROOT, 'public', 'media', 'articles');
const ATTRIBUTION_PATH = path.join(ARTICLES_MEDIA_DIR, 'attribution.json');
const SOUNDS_MEDIA_DIR = path.join(ROOT, 'public', 'media', 'sounds');
const SOUNDS_DATA_PATH = path.join(SOUNDS_MEDIA_DIR, 'sounds.json');
const SOUNDS_ATTRIBUTION_PATH = path.join(SOUNDS_MEDIA_DIR, 'attribution.json');
const PACKS_DIR = path.join(ROOT, 'public', 'packs');
const I18N_PATH = path.join(ROOT, 'src', 'i18n', 'en.json');
const WORDS_OK_PATH = path.join(ROOT, 'content', 'words-ok.txt');
const WORDS_SCHOLAR_PATH = path.join(ROOT, 'content', 'words-scholar.txt');

const REPEAT_TODO_PATH = path.join(ROOT, 'content', 'repeat-todo.txt');

const errors = [];
const stats = {
  manifestEntries: 0,
  attributionEntries: 0,
  soundsEntries: 0,
  soundsAttributionEntries: 0,
  packArticles: 0,
  packsFound: 0,
};

function error(scope, message) {
  errors.push(`[${scope}] ${message}`);
}

// ------------------------------------------- US spelling & word check
const spell = nspell(dictionaryEn);
const spellCache = new Map();
const WORD_TOKEN_RE = /(?<![A-Za-z0-9])[A-Za-z]+(?:['\u2019][A-Za-z]+)*(?![A-Za-z0-9])/g;

function readWordList(filePath, scope) {
  const words = new Set();
  if (!fs.existsSync(filePath)) {
    error(scope, `missing ${path.relative(ROOT, filePath)}`);
    return words;
  }
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    if (!/^[a-z]+$/.test(trimmed)) {
      error(scope, `line ${index + 1} must be one lowercase word, got "${trimmed}"`);
      return;
    }
    words.add(trimmed);
  });
  return words;
}

const WORDS_OK = readWordList(WORDS_OK_PATH, 'words-ok');
const WORDS_SCHOLAR = readWordList(WORDS_SCHOLAR_PATH, 'words-scholar');

/** Base words to try: the word, its possessive, and common plural forms. */
function wordBases(word) {
  const normalized = word.toLowerCase().replace(/\u2019/g, "'");
  const bases = new Set([normalized]);
  if (normalized.endsWith("'s")) bases.add(normalized.slice(0, -2));
  for (const base of [...bases]) {
    if (base.endsWith('s')) {
      bases.add(base.slice(0, -1));
      if (base.endsWith('es')) bases.add(base.slice(0, -2));
      if (base.endsWith('ies')) bases.add(`${base.slice(0, -3)}y`);
    }
    if (base.endsWith('ves')) {
      bases.add(`${base.slice(0, -3)}f`);
      bases.add(`${base.slice(0, -3)}fe`);
    }
  }
  bases.delete('');
  return [...bases];
}

function isSpellKnown(candidate) {
  if (!spellCache.has(candidate)) {
    spellCache.set(candidate, spell.correct(candidate));
  }
  return spellCache.get(candidate);
}

function addAllowedWordBases(set, text) {
  if (typeof text !== 'string') return;
  for (const raw of text.match(WORD_TOKEN_RE) ?? []) {
    for (const base of wordBases(raw)) set.add(base);
  }
}

function collectTaughtBases(article) {
  const taught = new Set();
  addAllowedWordBases(taught, article.title);
  const glossaryRaw = article.word_to_know ?? article.glossary;
  const glossary = Array.isArray(glossaryRaw)
    ? glossaryRaw
    : glossaryRaw && typeof glossaryRaw === 'object'
      ? [glossaryRaw]
      : [];
  for (const item of glossary) {
    const term =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object'
          ? item.word ?? item.term
          : null;
    addAllowedWordBases(taught, term);
  }
  return taught;
}

function readJson(filePath, scope) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    error(scope, `could not parse ${path.relative(ROOT, filePath)}: ${err.message}`);
    return null;
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

// --------------------------------------------------------------- License gate
const LICENSE_REJECT_WORDS = /^(nc|nd)$/;
const LICENSE_REJECT_PHRASES = [
  'n c',
  'noncommercial',
  'non commercial',
  'noderivs',
  'no derivatives',
  'fair use',
  'gfdl',
  'copyrighted',
  'all rights reserved',
  'ai generated',
  'aigenerated',
  'midjourney',
  'dall e',
  'dalle',
  'stable diffusion',
  'synthetic',
];

function isRejectedLicense(canonical) {
  if (LICENSE_REJECT_PHRASES.some((phrase) => canonical.includes(phrase))) {
    return true;
  }
  return canonical.split(' ').some((word) => LICENSE_REJECT_WORDS.test(word));
}

const AI_MEDIA_TERMS = /(ai[- ]?generated|midjourney|dall[- ]?e|stable diffusion|synthetic)/i;

/**
 * Accept only Public Domain (incl. PD-USGov-*), CC0, CC BY and CC BY-SA
 * (including ported versions such as `CC BY-SA 3.0 de`). Everything else fails.
 */
export function isAllowedLicense(license) {
  if (!isNonEmptyString(license)) return false;
  const canonical = license
    .toLowerCase()
    .replace(/[-_/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!canonical) return false;

  if (isRejectedLicense(canonical)) return false;

  if (/^(public domain|pd)(\s|$)/.test(canonical)) return true;
  if (/^cc0(\s|$)/.test(canonical)) return true;
  // `CC BY`, `CC BY 4.0`, `CC BY-SA 4.0`, `CC BY-SA 3.0 de`, `CC BY 2.0 fr`.
  if (/^cc by( sa)?(\s\d+(\.\d+)?)?(\s[a-z]{2}(\s[a-z]{2})?)?$/.test(canonical)) {
    return true;
  }
  return false;
}

function checkAttributionEntry(entry, index, knownArticleIds, usedPhotos) {
  const scope = `attribution[${index}]`;
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    error(scope, 'entry must be an object');
    return;
  }
  if (!isNonEmptyString(entry.file)) error(scope, 'missing file path');
  if (!isNonEmptyString(entry.article)) error(scope, 'missing article id');
  if (!isNonEmptyString(entry.title)) error(scope, 'missing original title');
  if (!isNonEmptyString(entry.author)) error(scope, 'missing author');
  if (!isNonEmptyString(entry.license)) error(scope, 'missing license');
  if (!isNonEmptyString(entry.source)) error(scope, 'missing source');
  if (isNonEmptyString(entry.author) && EM_DASH_RE.test(entry.author)) {
    error(scope, 'author contains an em dash (U+2014)');
  }

  if (isNonEmptyString(entry.article) && !knownArticleIds.has(entry.article)) {
    error(scope, `unknown article id "${entry.article}"`);
  }
  if (isNonEmptyString(entry.license) && !isAllowedLicense(entry.license)) {
    error(scope, `license "${entry.license}" is not allowlisted (CC0 / PD / CC BY / CC BY-SA only)`);
  }
  if (!isNonEmptyString(entry.shot) || !PHOTO_KINDS.includes(entry.shot)) {
    error(scope, `shot must be one of ${PHOTO_KINDS.join(', ')}`);
  }

  const textForAi = [entry.title, entry.author, entry.source, entry.notes]
    .filter((value) => typeof value === 'string')
    .join(' ');
  if (AI_MEDIA_TERMS.test(textForAi)) {
    error(scope, 'AI-generated or synthetic media is not allowed');
  }

  if (isNonEmptyString(entry.file)) {
    const abs = path.join(ROOT, entry.file);
    if (!abs.startsWith(ARTICLES_MEDIA_DIR + path.sep)) {
      error(scope, `file "${entry.file}" must live in public/media/articles/`);
    } else if (!fs.existsSync(abs)) {
      error(scope, `missing photo file "${entry.file}"`);
    }
    if (!/\.webp$/i.test(entry.file)) {
      error(scope, `photo "${entry.file}" must be a .webp plate`);
    }
    if (isNonEmptyString(entry.article)) {
      const key = `${entry.article}::${path.basename(entry.file)}`;
      usedPhotos.add(key);
    }
  }
}

// ------------------------------------------------------------ Sound Lab gate
const SOUND_AUDIO_MAX_BYTES = 90 * 1024;
const SOUND_AUDIO_OGG_MAGIC = Buffer.from('OggS');
const SOUND_AUDIO_OPUS_MAGIC = Buffer.from('OpusHead');

function normalizeMediaPath(value) {
  return value.replace(/\\/g, '/').replace(/^\.?\//, '');
}

function checkSoundAttributionEntry(entry, index) {
  const scope = `sounds-attribution[${index}]`;
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    error(scope, 'entry must be an object');
    return;
  }
  if (!isNonEmptyString(entry.id)) error(scope, 'missing id');
  if (!isNonEmptyString(entry.kind) || !['audio', 'photo'].includes(entry.kind)) {
    error(scope, 'kind must be "audio" or "photo"');
  }
  if (!isNonEmptyString(entry.file)) error(scope, 'missing file path');
  if (!isNonEmptyString(entry.title)) error(scope, 'missing original title');
  if (!isNonEmptyString(entry.author)) error(scope, 'missing author');
  if (!isNonEmptyString(entry.license)) error(scope, 'missing license');
  if (!isNonEmptyString(entry.source)) error(scope, 'missing source');
  if (!isNonEmptyString(entry.sourceUrl)) error(scope, 'missing source URL');

  if (
    isNonEmptyString(entry.author) &&
    EM_DASH_RE.test(entry.author)
  ) {
    error(scope, 'author contains an em dash (U+2014)');
  }
  if (isNonEmptyString(entry.title) && EM_DASH_RE.test(entry.title)) {
    error(scope, 'title contains an em dash (U+2014)');
  }
  if (isNonEmptyString(entry.license) && !isAllowedLicense(entry.license)) {
    error(
      scope,
      `license "${entry.license}" is not allowlisted (CC0 / PD / CC BY / CC BY-SA only)`,
    );
  }
  if (isNonEmptyString(entry.sourceUrl) && !/^https?:\/\//i.test(entry.sourceUrl)) {
    error(scope, 'sourceUrl must start with http:// or https://');
  }
  if (entry.shot !== undefined && !PHOTO_KINDS.includes(entry.shot)) {
    error(scope, `shot must be one of ${PHOTO_KINDS.join(', ')}`);
  }
  const textForAi = [entry.title, entry.author, entry.source, entry.notes]
    .filter((value) => typeof value === 'string')
    .join(' ');
  if (AI_MEDIA_TERMS.test(textForAi)) {
    error(scope, 'AI-generated or synthetic media is not allowed');
  }

  if (!isNonEmptyString(entry.file)) return;
  const rel = normalizeMediaPath(entry.file);
  const abs = path.resolve(ROOT, rel);
  if (!rel.startsWith('public/media/sounds/') || !abs.startsWith(SOUNDS_MEDIA_DIR + path.sep)) {
    error(scope, `file "${entry.file}" must live in public/media/sounds/`);
    return;
  }
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    error(scope, `missing media file "${entry.file}"`);
  }
  if (entry.kind === 'audio' && !/\.ogg$/i.test(rel)) {
    error(scope, `audio "${entry.file}" must be a .ogg Opus file`);
  }
  if (entry.kind === 'photo' && !/\.webp$/i.test(rel)) {
    error(scope, `photo "${entry.file}" must be a .webp plate`);
  }
}

function checkSoundCredit(scope, credit) {
  if (!credit || typeof credit !== 'object' || Array.isArray(credit)) {
    error(scope, 'missing credit');
    return;
  }
  for (const field of ['title', 'author', 'license', 'source', 'sourceUrl']) {
    if (!isNonEmptyString(credit[field])) error(scope, `credit is missing ${field}`);
  }
  if (isNonEmptyString(credit.license) && !isAllowedLicense(credit.license)) {
    error(
      scope,
      `credit license "${credit.license}" is not allowlisted (CC0 / PD / CC BY / CC BY-SA only)`,
    );
  }
  if (isNonEmptyString(credit.sourceUrl) && !/^https?:\/\//i.test(credit.sourceUrl)) {
    error(scope, 'credit sourceUrl must start with http:// or https://');
  }
  const textForAi = [credit.title, credit.author, credit.source]
    .filter((value) => typeof value === 'string')
    .join(' ');
  if (AI_MEDIA_TERMS.test(textForAi)) {
    error(scope, 'credit names AI-generated or synthetic media');
  }
}

const SOUND_SHELVES = ['body', 'earth', 'machines'];

function validateSoundLibrary(articleAttributionByFile, knownStoryIds) {
  const soundsData = readJson(SOUNDS_DATA_PATH, 'sounds');
  const soundAttribution = readJson(SOUNDS_ATTRIBUTION_PATH, 'sounds-attribution');
  const soundAttributionByFile = new Map();
  const soundAttributionFiles = new Set();

  if (!Array.isArray(soundAttribution)) {
    error('sounds-attribution', 'public/media/sounds/attribution.json must be an array');
  } else {
    stats.soundsAttributionEntries = soundAttribution.length;
    soundAttribution.forEach((entry, index) => {
      checkSoundAttributionEntry(entry, index);
      if (!entry || !isNonEmptyString(entry.file)) return;
      const rel = normalizeMediaPath(entry.file);
      if (soundAttributionFiles.has(rel)) {
        error(`sounds-attribution[${index}]`, `duplicate file "${entry.file}"`);
      } else {
        soundAttributionFiles.add(rel);
        soundAttributionByFile.set(rel, entry);
      }
    });
  }

  if (!soundsData || typeof soundsData !== 'object' || Array.isArray(soundsData)) {
    error('sounds', 'public/media/sounds/sounds.json must be an object');
    return;
  }
  if (!Array.isArray(soundsData.sounds)) {
    error('sounds', 'public/media/sounds/sounds.json must have a sounds array');
    return;
  }
  stats.soundsEntries = soundsData.sounds.length;
  if (soundsData.sounds.length === 0) {
    error('sounds', 'sounds array is empty');
  }

  const seenIds = new Set();
  const alikeChecks = [];
  soundsData.sounds.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      error(`sounds[${index}]`, 'entry must be an object');
      return;
    }
    const label = isNonEmptyString(entry.id) ? entry.id : String(index);
    const scope = `sounds:${label}`;

    if (!isNonEmptyString(entry.id) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id)) {
      error(scope, 'id must be a lowercase slug');
    } else if (seenIds.has(entry.id)) {
      error(scope, `duplicate id "${entry.id}"`);
    } else {
      seenIds.add(entry.id);
    }
    // T-SOUND2a: each sound has one home and one name, either the old
    // animal/habitat pair or the new name/shelf pair.
    const hasAnimal = entry.animal !== undefined;
    const hasName = entry.name !== undefined;
    if (hasAnimal && hasName) {
      error(scope, 'must use animal or name, not both');
    } else if (!hasAnimal && !hasName) {
      error(scope, 'must have either animal or name');
    }
    const nameField = hasName ? 'name' : 'animal';
    if ((hasAnimal || hasName) && !isNonEmptyString(entry[nameField])) {
      error(scope, `missing ${nameField}`);
    }

    const hasHabitat = entry.habitat !== undefined;
    const hasShelf = entry.shelf !== undefined;
    if (hasHabitat && hasShelf) {
      error(scope, 'must use habitat or shelf, not both');
    } else if (!hasHabitat && !hasShelf) {
      error(scope, 'must have either habitat or shelf');
    }
    if (hasHabitat && !isNonEmptyString(entry.habitat)) {
      error(scope, 'missing habitat');
    }
    if (
      hasShelf &&
      (!isNonEmptyString(entry.shelf) || !SOUND_SHELVES.includes(entry.shelf))
    ) {
      error(
        scope,
        `shelf must be one of ${SOUND_SHELVES.join(', ')}`,
      );
    }

    for (const field of [
      'photo',
      'photoAlt',
      'audio',
      'fact',
      'factSource',
    ]) {
      if (!isNonEmptyString(entry[field])) error(scope, `missing ${field}`);
    }
    for (const field of ['animal', 'name', 'habitat', 'photoAlt', 'fact']) {
      if (!isNonEmptyString(entry[field])) continue;
      if (EM_DASH_RE.test(entry[field])) {
        error(scope, `${field} contains an em dash (U+2014)`);
      }
      if (/https?:\/\/|<\/?[a-z][^>]*>/i.test(entry[field])) {
        error(scope, `${field} must not contain links or HTML`);
      }
    }

    if (entry.story !== undefined) {
      if (
        !isNonEmptyString(entry.story) ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.story)
      ) {
        error(scope, 'story must be a lowercase story id');
      } else if (!knownStoryIds.has(entry.story)) {
        error(scope, `story id "${entry.story}" does not exist`);
      }
    }

    if (entry.photoFocus !== undefined) {
      const match =
        typeof entry.photoFocus === 'string'
          ? /^(\d{1,3})% (\d{1,3})%$/.exec(entry.photoFocus)
          : null;
      if (
        !match ||
        Number(match[1]) > 100 ||
        Number(match[2]) > 100
      ) {
        error(scope, 'photoFocus must look like "50% 50%"');
      }
    }

    if (entry.alike !== undefined) {
      alikeChecks.push({ scope, alike: entry.alike });
    }
    if (
      isNonEmptyString(entry.factSource) &&
      !/^https?:\/\//i.test(entry.factSource)
    ) {
      error(scope, 'factSource must start with http:// or https://');
    }
    if (
      entry.durationSec !== undefined &&
      (typeof entry.durationSec !== 'number' ||
        !Number.isFinite(entry.durationSec) ||
        entry.durationSec <= 0)
    ) {
      error(scope, 'durationSec must be a positive number');
    }

    checkSoundCredit(scope, entry.credit);

    // Audio file + its attribution record.
    let audioRecord = null;
    if (isNonEmptyString(entry.audio)) {
      const rel = normalizeMediaPath(entry.audio);
      const abs = path.resolve(ROOT, 'public', rel);
      if (
        !rel.startsWith('media/sounds/') ||
        rel.includes('..') ||
        !abs.startsWith(SOUNDS_MEDIA_DIR + path.sep)
      ) {
        error(scope, `audio "${entry.audio}" must live in public/media/sounds/`);
      } else if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
        error(scope, `missing audio file "${entry.audio}"`);
      } else {
        if (!/\.ogg$/i.test(rel)) {
          error(scope, `audio "${entry.audio}" must be a .ogg Opus file`);
        }
        const audioBytes = fs.statSync(abs).size;
        if (audioBytes >= SOUND_AUDIO_MAX_BYTES) {
          error(
            scope,
            `audio "${entry.audio}" is ${audioBytes} bytes (must be under 90 KB)`,
          );
        }
        const head = fs.readFileSync(abs).subarray(0, 256);
        if (
          !head.includes(SOUND_AUDIO_OGG_MAGIC) ||
          !head.includes(SOUND_AUDIO_OPUS_MAGIC)
        ) {
          error(scope, `audio "${entry.audio}" must be Ogg Opus`);
        }
      }
      const repoAudio = `public/${rel}`;
      audioRecord = soundAttributionByFile.get(repoAudio) ?? null;
      if (!audioRecord) {
        error(scope, `missing attribution record for audio "${entry.audio}"`);
      }
    }
    if (
      entry.credit &&
      typeof entry.credit === 'object' &&
      !Array.isArray(entry.credit) &&
      audioRecord
    ) {
      for (const field of ['title', 'author', 'license', 'source', 'sourceUrl']) {
        if (
          isNonEmptyString(entry.credit[field]) &&
          isNonEmptyString(audioRecord[field]) &&
          entry.credit[field].trim() !== audioRecord[field].trim()
        ) {
          error(scope, `credit ${field} does not match attribution record for audio`);
        }
      }
    }

    // Photo file + an attribution record in either credit list.
    if (isNonEmptyString(entry.photo)) {
      const rel = normalizeMediaPath(entry.photo);
      const abs = path.resolve(ROOT, 'public', rel);
      const allowedPhotoDir =
        rel.startsWith('media/sounds/') || rel.startsWith('media/articles/');
      if (
        !allowedPhotoDir ||
        rel.includes('..') ||
        !abs.startsWith(path.join(ROOT, 'public', 'media') + path.sep)
      ) {
        error(
          scope,
          `photo "${entry.photo}" must live in public/media/sounds/ or public/media/articles/`,
        );
      } else {
        if (!/\.webp$/i.test(rel)) {
          error(scope, `photo "${entry.photo}" must be a .webp plate`);
        }
        if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
          error(scope, `missing photo file "${entry.photo}"`);
        } else {
          const soundPhotoRecord = soundAttributionByFile.get(`public/${rel}`);
          const articlePhotoRecord =
            articleAttributionByFile.get(path.basename(rel)) ?? null;
          const photoRecord = soundPhotoRecord ?? articlePhotoRecord;
          if (!photoRecord) {
            error(scope, `missing attribution record for photo "${entry.photo}"`);
          } else if (
            !isNonEmptyString(photoRecord.license) ||
            !isAllowedLicense(photoRecord.license)
          ) {
            error(
              scope,
              `photo "${entry.photo}" attribution license is not allowlisted`,
            );
          }
        }
      }
    }
  });

  // Every alike id must name another sound in this library.
  for (const { scope, alike } of alikeChecks) {
    if (!Array.isArray(alike)) {
      error(scope, 'alike must be an array of sound ids');
      continue;
    }
    for (const ref of alike) {
      if (!isNonEmptyString(ref)) {
        error(scope, 'alike must contain sound ids');
        continue;
      }
      if (!seenIds.has(ref)) {
        error(scope, `alike references unknown sound id "${ref}"`);
      }
    }
  }

  // Every bundled audio/photo file in the folder must be credited.
  if (fs.existsSync(SOUNDS_MEDIA_DIR)) {
    for (const file of fs.readdirSync(SOUNDS_MEDIA_DIR)) {
      if (!/\.(ogg|webp)$/i.test(file)) continue;
      const repoFile = `public/media/sounds/${file}`;
      if (!soundAttributionByFile.has(repoFile)) {
        error('sounds-attribution', `media file "${repoFile}" has no attribution record`);
      }
    }
  }
}

// ------------------------------------------------------------- Text scan helpers

/**
 * T-PHOTO3: compare a photo alt text with its Commons file title. A title that
 * says model/replica/reconstruction/statue/sculpture, skeleton/bones/skull or
 * fossil must have alt text that says the same kind of thing.
 */
export function checkPhotoAltMatchesTitle(title, alt) {
  if (!isNonEmptyString(title)) return [];
  const altText = isNonEmptyString(alt) ? alt : '';
  const paleoart = isPaleoartTitle(title) && altSaysArtwork(altText);
  return titlePhotoKindHints(title).filter((kind) => {
    if (paleoart && (kind === 'model' || kind === 'fossil')) return false;
    return !altMentionsPhotoKind(altText, kind);
  });
}

/**
 * Medical drawings are allowed only as one extra picture in a My Body story,
 * and the alt and caption must say it is a drawing. Returns what is wrong.
 */
export function checkMedicalDrawing(credit, { body, main = false, alt = '', caption = '' }) {
  const kind = medicalDrawing(`${credit?.title ?? ''} ${credit?.author ?? ''}`);
  if (kind === 'textbook') return ['is a textbook figure with labels'];
  if (!kind && credit?.shot !== 'drawing') return [];
  const wrong = [];
  if (credit.shot !== 'drawing') wrong.push('is a medical drawing, so shot must be "drawing"');
  if (!body) wrong.push('is a medical drawing, which only My Body stories may use');
  if (main) wrong.push('is a drawing, and the main photo must be a real photo');
  if (!main && !altSaysArtwork(alt)) wrong.push('is a drawing, so its alt must say "drawing"');
  if (!main && !altSaysArtwork(caption)) {
    wrong.push('is a drawing, so its caption must say "drawing"');
  }
  return wrong;
}

function validatePhotoAltKind(scope, articleId, field, title, alt) {
  const missingKinds = checkPhotoAltMatchesTitle(title, alt);
  if (missingKinds.length === 0) return;
  const altText = isNonEmptyString(alt) ? alt : '';
  error(
    scope,
    `${field} kind mismatch for story "${articleId}": title "${title}" says ${missingKinds.join('/')} but alt "${altText}" does not say the same kind of thing`,
  );
}

const KID_SAFETY_WORDS = [
  'death',
  'deaths',
  'dead',
  'died',
  'dies',
  'die',
  'dying',
  'deadly',
  'corpse',
  'corpses',
  'blood',
  'bloody',
  'bleed',
  'bleeds',
  'bleeding',
  'kill',
  'kills',
  'killed',
  'killing',
  'murder',
  'murdered',
  'massacre',
  'genocide',
  'slaughter',
  'war',
  'wars',
  'warfare',
  'battle',
  'battles',
  'violence',
  'violent',
  'torture',
  'tortured',
  'wound',
  'wounds',
  'wounded',
  'victim',
  'victims',
  'casualty',
  'casualties',
  'suicide',
  'gore',
  'gory',
  'cancer',
  'drug',
  'drugs',
  'alcohol',
  'drunk',
  'smoking',
  'cigarette',
  'rape',
  'abuse',
  'abused',
];

const KID_SAFETY_RE = new RegExp(`\\b(${KID_SAFETY_WORDS.join('|')})\\b`, 'i');
const EM_DASH_RE = /\u2014/;
const CURLY_QUOTE_RE = /[\u2018\u2019\u201C\u201D]/;
// T-CU0: new pack stories need a Why/How question hook and, for Kids Around
// the World and new History stories, an "If you were a kid in ..." part.
const NEW_PACK_HOOK_RE = /^(why|how)\b/i;
const KID_LIFE_HEADING_RE = /^if you were a kid in\s+\S/i;
const KID_LIFE_HEADING_LABEL = 'If you were a kid in <place>';
const KID_LIFE_PACKS = new Set(['world-wonders-countries']);
// The four newer shelves. Their stories live in the Starter file, because that
// is the one the app loads, so the shelf decides which extra rules apply.
const NEW_SHELVES = new Set(['body', 'earth', 'machines', 'world']);
// T-POLISH24: split body sentences on . ! ? before a capital or digit, so a
// decimal like 6.5 and a name like T. rex never end a sentence.
const STORY_SENTENCE_SPLIT_RE = /(?<=[.!?]["']?)\s+(?=["']?[A-Z0-9])/;
const STORY_WORD_RE = /\d[\d,]*(?:\.\d+)?|[A-Za-z0-9]+(?:['-][A-Za-z0-9]+)*/g;
const EASY_NUMBER_UNIT_RE =
  /(?:^|[^\d.,])(?:[\d][\d.,]*|million|billion)\s*(km\/h|sq\s+km|km|cm|mm|kg|m|g)(?![\w/²³])/i;
const EASY_UNIT_NAMES = {
  'km/h': 'kilometers per hour',
  km: 'kilometers',
  'sq km': 'square kilometers',
  cm: 'centimeters',
  mm: 'millimeters',
  kg: 'kilograms',
  m: 'meters',
  g: 'grams',
};
// Right quiz answers that cannot be reworded or are place names (T-POLISH24).
const QUIZ_ANSWER_LENGTH_EXCEPTIONS = new Set([
  'platypus[0]',
  'wright-flyer[0]',
  'tyrannosaurus-rex[2]',
  'amber-fossils[0]',
]);
const LINK_PATTERNS = [
  { re: /https?:\/\//i, label: 'URL' },
  { re: /\bwww\./i, label: 'URL' },
  { re: /\[[^\]]+\]\([^)]+\)/, label: 'Markdown link' },
  { re: /<[a-z!/][^>]*>/i, label: 'raw HTML' },
];

/** Plain body words that are fine in My Body stories only, never a scary use. */
const BODY_WORDS_RE = /\bblood\b(?! (?:everywhere|spill|spilled|loss))|\bdead(?= (?:skin|hair|cells?)\b)/gi;

/** The first unsafe word in kid text, or null. My Body stories may say blood. */
export function findUnsafeWord(value, { body = false } = {}) {
  const text = body ? value.replace(BODY_WORDS_RE, ' ') : value;
  return text.match(KID_SAFETY_RE)?.[1] ?? null;
}

function scanKidText(scope, field, value, options) {
  if (typeof value !== 'string') return;
  if (EM_DASH_RE.test(value)) {
    error(scope, `${field} contains an em dash (U+2014)`);
  }
  for (const { re, label } of LINK_PATTERNS) {
    if (re.test(value)) {
      error(scope, `${field} contains a ${label}; Kid Mode text must have no links`);
    }
  }
  const unsafe = findUnsafeWord(value, options);
  if (unsafe) {
    error(scope, `${field} contains kid-safety flagged word "${unsafe}"`);
  }
}

// --------------------------------------------------------- Readability helpers
function countWords(text) {
  return (text.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []).length;
}

function countSentences(text) {
  const parts = text
    .split(/[.!?]+(?=\s|$)/)
    .map((part) => part.trim())
    .filter((part) => /[A-Za-z0-9]/.test(part));
  return Math.max(1, parts.length);
}

function countSyllables(word) {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 1;
  return Math.max(1, syllable(clean));
}

/** Flesch-Kincaid Grade Level. */
export function fleschKincaidGrade(text) {
  const words = countWords(text);
  if (words === 0) return 0;
  const sentences = countSentences(text);
  const syllables = (text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) ?? []).reduce(
    (sum, word) => sum + countSyllables(word),
    0,
  );
  return 0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59;
}

function checkWordRange(scope, field, text, min, max) {
  const words = countWords(text);
  if (words < min || words > max) {
    error(scope, `${field} has ${words} words (expected ${min}-${max})`);
  }
}

function checkGradeRange(scope, field, text, min, max) {
  const grade = fleschKincaidGrade(text);
  if (grade < min || grade > max) {
    error(
      scope,
      `${field} readability is grade ${grade.toFixed(2)} (expected ${min.toFixed(1)}-${max.toFixed(1)})`,
    );
  }
}

function splitParagraphs(text) {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function checkSingleSentence(scope, field, text) {
  const sentences = text
    .split(/[.!?]+(?=\s|$)/)
    .map((part) => part.trim())
    .filter((part) => /[A-Za-z0-9]/.test(part));
  if (sentences.length !== 1) {
    error(scope, `${field} must be 1 sentence (found ${sentences.length})`);
  }
}

/** T-POLISH24: split body text into sentences without breaking decimals or T. rex. */
export function splitStorySentences(text) {
  if (typeof text !== 'string') return [];
  return text
    .replace(/\s+/g, ' ')
    .split(STORY_SENTENCE_SPLIT_RE)
    .map((part) => part.trim())
    .filter((part) => /[A-Za-z0-9]/.test(part));
}

/** T-POLISH24: count words in one sentence, keeping 1,500,000 and 6.5 as one word. */
export function countStoryWords(sentence) {
  if (typeof sentence !== 'string') return 0;
  return (sentence.match(STORY_WORD_RE) ?? []).length;
}

/** T-POLISH24: find a short unit after a number in easy Kid Mode text. */
export function findEasyNumberUnit(text) {
  if (typeof text !== 'string') return null;
  const match = text.match(EASY_NUMBER_UNIT_RE);
  if (!match) return null;
  const unit = match[1].replace(/\s+/g, ' ');
  return { unit, text: match[0].trim() };
}

function checkCopyRules(scope, article, body) {
  if (isNonEmptyString(body)) {
    for (const sentence of splitStorySentences(body)) {
      const words = countStoryWords(sentence);
      if (words > 18) {
        error(
          scope,
          `body sentence has ${words} words (max 18); split it: "${sentence.slice(0, 60)}"`,
        );
      }
    }
  }

  const allText = [];
  addText(allText, 'article', article);
  for (const [field, value] of allText) {
    const match = value.match(CURLY_QUOTE_RE);
    if (match) {
      error(scope, `${field} contains a curly quote "${match[0]}"; use straight quotes`);
    }
  }

  const easyText = [];
  addText(easyText, 'hook', article.hook ?? '');
  addText(easyText, 'body', body ?? '');
  addText(easyText, 'facts', article.facts ?? []);
  addText(easyText, 'size_it_up', article.size_it_up ?? '');
  addText(easyText, 'weird_but_true', article.weird_but_true ?? '');
  addText(easyText, 'mystery', article.mystery ?? '');
  addText(easyText, 'quiz', article.quiz ?? []);
  addText(easyText, 'guess', article.guess ?? {});
  for (const [field, value] of easyText) {
    const found = findEasyNumberUnit(value);
    if (found) {
      error(
        scope,
        `${field} has "${found.text}" after a number; spell it out (${EASY_UNIT_NAMES[found.unit]})`,
      );
    }
  }
}

function validateQuizAnswerLengths(scope, article) {
  const questions = quizQuestionList(article.quiz);
  questions.forEach((question, index) => {
    const slot = choiceIndex(question?.choices, question?.answer);
    if (slot === null) return;
    const answer =
      typeof question.choices[slot] === 'string' ? question.choices[slot].trim() : '';
    const wrong = question.choices
      .filter((_, i) => i !== slot)
      .map((choice) => (typeof choice === 'string' ? choice.trim() : ''));
    if (!answer || wrong.length === 0) return;
    const longestWrong = Math.max(...wrong.map((choice) => choice.length));
    if (answer.length >= 1.5 * longestWrong && answer.length - longestWrong >= 8) {
      if (QUIZ_ANSWER_LENGTH_EXCEPTIONS.has(`${article.id ?? ''}[${index}]`)) return;
      error(
        scope,
        `quiz[${index}] right answer "${answer}" is ${answer.length} letters and much longer than the longest wrong choice (${longestWrong}); make choices about the same length`,
      );
    }
  });
}

// ------------------------------------------------------------ Article checking
function addText(entries, field, value) {
  if (typeof value === 'string') {
    entries.push([field, value]);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => addText(entries, `${field}[${index}]`, item));
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      addText(entries, `${field}.${key}`, item);
    }
  }
}

function normalizeAtAGlance(raw) {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([label, value]) => ({ label, value }));
  }
  return null;
}

const SMALL_WORDS = new Set(
  'a an the is are was were it its of to in on at by for and or but that this they their them there has have had can be do does did about with from as so very more most than what which why how when where who many much up you your story say says'.split(' '),
);

function mainWords(text) {
  return (String(text).toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((word) => !SMALL_WORDS.has(word))
    .map((word) => word.replace(/s$/, ''));
}

/** True when the "why" line only says the question and its answer again. */
export function whyOnlyRepeats(question) {
  const why = question.because ?? question.explanation ?? '';
  const known = new Set(
    mainWords(`${question.prompt} ${question.choices?.[question.answer] ?? ''}`),
  );
  return new Set(mainWords(why).filter((word) => !known.has(word))).size < 2;
}

/** True when a fact says nearly the same as one sentence of the story. */
export function factOnlyRepeats(fact, body) {
  const words = [...new Set(mainWords(fact))];
  return splitStorySentences(body).some((sentence) => {
    const known = new Set(mainWords(sentence));
    return words.filter((word) => known.has(word)).length >= words.length * 0.75;
  });
}

/** Older stories whose facts or "why" lines still repeat, one id a line. */
const REPEAT_TODO = new Set(
  fs.existsSync(REPEAT_TODO_PATH)
    ? fs.readFileSync(REPEAT_TODO_PATH, 'utf8').split(/\r?\n/).filter(Boolean)
    : [],
);

function validateRepeats(scope, article) {
  if (REPEAT_TODO.has(article.id)) return;
  (Array.isArray(article.facts) ? article.facts : []).forEach((fact, index) => {
    if (!isNonEmptyString(fact) || !factOnlyRepeats(fact, article.body ?? '')) return;
    error(
      `${scope} facts[${index}]`,
      'fact only says a story sentence again; use something new from the saved source',
    );
  });
  quizQuestionList(article.quiz).forEach((question, index) => {
    if (!question || !whyOnlyRepeats(question)) return;
    error(
      `${scope} quiz[${index}]`,
      'because only says the answer again; add something new from the story, such as why it is so',
    );
  });
}

function validateQuiz(scope, quiz) {
  const questions = Array.isArray(quiz)
    ? quiz
    : quiz && typeof quiz === 'object' && Array.isArray(quiz.questions)
      ? quiz.questions
      : null;
  if (!questions) {
    error(scope, 'quiz must be an array of questions (or { questions: [...] })');
    return;
  }
  if (questions.length < 2 || questions.length > 3) {
    error(scope, `quiz has ${questions.length} questions (expected 2-3)`);
  }
  questions.forEach((question, index) => {
    const qScope = `${scope} quiz[${index}]`;
    if (!question || typeof question !== 'object') {
      error(qScope, 'question must be an object');
      return;
    }
    if (!isNonEmptyString(question.prompt)) error(qScope, 'missing prompt');
    if (!Array.isArray(question.choices) || question.choices.length !== 3) {
      error(qScope, 'needs exactly 3 choices');
    } else {
      const choices = question.choices.map((choice) =>
        typeof choice === 'string' ? choice.trim() : '',
      );
      if (choices.some((choice) => !choice)) error(qScope, 'choices must be non-empty strings');
      if (new Set(choices).size !== choices.length) error(qScope, 'choices must be unique');
      if (
        !Number.isInteger(question.answer) ||
        question.answer < 0 ||
        question.answer >= question.choices.length
      ) {
        error(qScope, 'answer must be a valid choice index (0-2)');
      }
    }
    const why = question.because ?? question.explanation;
    if (!isNonEmptyString(why)) error(qScope, 'missing because/explanation sentence');
  });
}

function validateGuess(scope, guess, body) {
  if (!guess || typeof guess !== 'object' || Array.isArray(guess)) {
    error(scope, 'guess must be an object { question, choices, answer }');
    return;
  }
  if (!isNonEmptyString(guess.question)) {
    error(scope, 'guess missing question');
  }
  let choices = null;
  if (!Array.isArray(guess.choices) || guess.choices.length !== 3) {
    error(scope, 'guess needs exactly 3 choices');
  } else {
    choices = guess.choices.map((choice) => (typeof choice === 'string' ? choice.trim() : ''));
    if (choices.some((choice) => !choice)) {
      error(scope, 'guess choices must be non-empty strings');
    }
    if (new Set(choices).size !== choices.length) {
      error(scope, 'guess choices must be unique');
    }
  }

  let answerText = null;
  if (typeof guess.answer === 'string') {
    answerText = guess.answer.trim();
    if (!answerText) {
      error(scope, 'guess missing answer');
    } else if (choices && !choices.includes(answerText)) {
      error(scope, 'guess answer must match one of the choices');
    }
  } else if (Number.isInteger(guess.answer)) {
    if (!choices || guess.answer < 0 || guess.answer >= choices.length) {
      error(scope, 'guess answer must be a valid choice index (0-2)');
    } else {
      answerText = choices[guess.answer];
    }
  } else {
    error(scope, 'guess missing answer');
  }

  if (answerText && isNonEmptyString(body)) {
    const needle = answerText.toLowerCase().replace(/[.!?]+$/g, '');
    if (needle && !body.toLowerCase().includes(needle)) {
      error(scope, `guess answer "${answerText}" does not appear in body`);
    }
  }
}

// ------------------------------------- Answer spots & metric-only unit checks
const IMPERIAL_UNIT_WORDS = 'mph|miles?|feet|foot|ft|pounds?|lbs?';
const IMPERIAL_NUMBER_UNIT_RE = new RegExp(
  `\\b\\d[\\d,.]*[\\s-]*(?:${IMPERIAL_UNIT_WORDS})\\b`,
  'i',
);
const IMPERIAL_UNIT_ADJECTIVE_RE = new RegExp(
  `\\b(?:${IMPERIAL_UNIT_WORDS})\\s+(?:tall|long|wide|deep|high|away|across|thick|heavy|per)\\b`,
  'i',
);
const IMPERIAL_MPH_RE = /\bmph\b/i;
const IMPERIAL_WORD_NUMBER_RE =
  /\b(?:a|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred|thousand)\s+(?:miles?|pounds?|lbs?)\b/i;

/** Returns the imperial unit usage found in `text`, or null when it is clean. */
export function findImperialUnit(text) {
  if (typeof text !== 'string') return null;
  for (const re of [
    IMPERIAL_NUMBER_UNIT_RE,
    IMPERIAL_UNIT_ADJECTIVE_RE,
    IMPERIAL_WORD_NUMBER_RE,
    IMPERIAL_MPH_RE,
  ]) {
    const match = text.match(re);
    if (match) return match[0].trim();
  }
  return null;
}

// ------------------------------------------- Number comma checks (T-FIX31)
const NUMBER_UNIT_WORDS =
  'km\\/h|kilometers?|kilograms?|millimeters?|meters?|km|kg|mm|sq|square|m|g';
const NUMBER_BEFORE_UNIT_RE = new RegExp(`^\\s*(?:${NUMBER_UNIT_WORDS})\\b`, 'i');
// A run of digits and commas that ends on a digit, so "1,500," keeps its number.
const DIGIT_RUN_RE = /\d(?:[\d,]*\d)?/g;
const GROUPED_NUMBER_RE = /^\d{1,3}(?:,\d{3})+$/;

/**
 * Returns the number that needs commas, or null. A number of 5 or more digits
 * always needs commas; a 4 digit number needs them only right before a unit,
 * so years like 1969 and 2061 stay as they are.
 */
export function findMissingNumberComma(text) {
  if (typeof text !== 'string') return null;
  DIGIT_RUN_RE.lastIndex = 0;
  let match;
  while ((match = DIGIT_RUN_RE.exec(text)) !== null) {
    const raw = match[0];
    const digits = raw.replace(/,/g, '');
    if (!/^\d+$/.test(digits)) continue;
    const grouped = GROUPED_NUMBER_RE.test(raw);
    if (digits.length >= 5) {
      if (!grouped) {
        return {
          raw,
          message: `has the number "${raw}" with no commas; write it like 100,000`,
        };
      }
      continue;
    }
    if (digits.length === 4 && !grouped) {
      const rest = text.slice(match.index + raw.length);
      if (NUMBER_BEFORE_UNIT_RE.test(rest)) {
        return {
          raw,
          message: `has the number "${raw}" before a unit with no comma; write it like 4,800 km`,
        };
      }
    }
  }
  return null;
}

function quizQuestionList(quiz) {
  if (Array.isArray(quiz)) return quiz;
  if (quiz && typeof quiz === 'object' && Array.isArray(quiz.questions)) return quiz.questions;
  return [];
}

/** Slot of a right answer: an index, or the place of a string answer in choices. */
function choiceIndex(choices, answer) {
  if (!Array.isArray(choices)) return null;
  if (Number.isInteger(answer) && answer >= 0 && answer < choices.length) return answer;
  if (typeof answer === 'string') {
    const wanted = answer.trim().toLowerCase();
    const index = choices.findIndex(
      (choice) => typeof choice === 'string' && choice.trim().toLowerCase() === wanted,
    );
    return index >= 0 ? index : null;
  }
  return null;
}

function normalizeQuestion(text) {
  return typeof text === 'string'
    ? text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
    : '';
}

function validateAnswerSpots(scope, article) {
  const questions = quizQuestionList(article.quiz);
  const slots = questions
    .map((question) => choiceIndex(question?.choices, question?.answer))
    .filter((slot) => Number.isInteger(slot));
  if (slots.length >= 2 && new Set(slots).size === 1) {
    error(
      scope,
      `quiz answers all sit in slot ${slots[0]} (${slots.join(', ')}); spread them over 2 or more slots`,
    );
  }

  questions.forEach((question, index) => {
    const answerSlot = choiceIndex(question?.choices, question?.answer);
    if (answerSlot === null) return;
    const answer = question.choices[answerSlot];
    const wrong = question.choices.filter((_, i) => i !== answerSlot);
    if (
      typeof answer === 'string' &&
      /\d/.test(answer) &&
      !wrong.some((choice) => /\d/.test(String(choice)))
    ) {
      error(
        scope,
        `quiz[${index}] answer "${answer}" has a number but none of the wrong choices do; make the wrong choices the same kind of thing`,
      );
    }
  });

  const guessQuestion = normalizeQuestion(article.guess?.question);
  if (guessQuestion) {
    questions.forEach((question, index) => {
      if (normalizeQuestion(question?.prompt) === guessQuestion) {
        error(scope, `guess question repeats quiz[${index}]; ask a different question`);
      }
    });
  }
}

/**
 * Pack-wide answer spread (T-FIX29): once a pack has 10 or more stories, more
 * than half of the quiz or `guess` right answers may not share one slot.
 */
export function checkAnswerSpread(articles, scope = 'pack') {
  const messages = [];
  if (!Array.isArray(articles) || articles.length < 10) return messages;

  const quizSlots = new Map();
  const guessSlots = new Map();
  let quizTotal = 0;
  let guessTotal = 0;

  for (const article of articles) {
    for (const question of quizQuestionList(article?.quiz)) {
      const slot = choiceIndex(question?.choices, question?.answer);
      if (slot === null) continue;
      quizTotal += 1;
      quizSlots.set(slot, (quizSlots.get(slot) ?? 0) + 1);
    }
    const slot = choiceIndex(article?.guess?.choices, article?.guess?.answer);
    if (slot !== null) {
      guessTotal += 1;
      guessSlots.set(slot, (guessSlots.get(slot) ?? 0) + 1);
    }
  }

  const flag = (counts, total, label) => {
    for (const [slot, count] of counts) {
      if (count * 2 > total) {
        messages.push(
          `[${scope}] ${count} of ${total} ${label} answers sit in slot ${slot}; spread them over all 3 slots`,
        );
      }
    }
  };
  flag(quizSlots, quizTotal, 'quiz');
  flag(guessSlots, guessTotal, 'guess');
  return messages;
}

/**
 * Shipped story ids never change (T-SCALE1): saved kid progress is keyed by
 * story id, so an old id that disappears from the packs or a new pack id that
 * was never appended to content/shipped-ids.json fails the build.
 */
export function checkShippedIds(shippedIds, packIds, scope = 'shipped-ids') {
  const messages = [];
  if (!Array.isArray(shippedIds) || shippedIds.length === 0) {
    messages.push(`[${scope}] content/shipped-ids.json must have a non-empty ids array`);
    return messages;
  }
  const shipped = new Set();
  for (const id of shippedIds) {
    if (!isNonEmptyString(id)) {
      messages.push(`[${scope}] every shipped id must be a non-empty string`);
      continue;
    }
    if (shipped.has(id)) {
      messages.push(`[${scope}] duplicate shipped id "${id}"`);
      continue;
    }
    shipped.add(id);
  }
  const pack = new Set();
  for (const id of Array.isArray(packIds) ? packIds : []) {
    if (isNonEmptyString(id)) pack.add(id);
  }
  for (const id of shipped) {
    if (!pack.has(id)) {
      messages.push(
        `[${scope}] shipped id "${id}" is missing from the packs; never rename or remove a shipped id`,
      );
    }
  }
  for (const id of pack) {
    if (!shipped.has(id)) {
      messages.push(
        `[${scope}] pack story id "${id}" is not in content/shipped-ids.json; append new ids and never edit old ones`,
      );
    }
  }
  return messages;
}

const TOP10_MIN_LISTS = 5;
const TOP10_MAX_LISTS = 9;
const TOP10_RECORDS_PER_LIST = 10;

/**
 * Top 10 records gate (T8a, T-TOP2): 5 to 9 lists of 10, no story twice in one
 * list, amounts go from biggest to smallest, every story exists, every `from`
 * proof text is found in that story's JSON or its source text, and no em
 * dashes. Exported so scripts/test-validate-content.mjs can try broken copies.
 */
export function checkTop10Data(data, options = {}) {
  const messages = [];
  const scope = 'records';
  const known =
    options.knownStoryIds instanceof Set
      ? options.knownStoryIds
      : new Set(options.knownStoryIds ?? []);
  const storyTextFor =
    typeof options.storyTextFor === 'function' ? options.storyTextFor : () => '';
  const storyJsonFor =
    typeof options.storyJsonFor === 'function' ? options.storyJsonFor : () => '';

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    messages.push(`[${scope}] src/content/records.json must be an object with a lists array`);
    return messages;
  }
  if (!Array.isArray(data.lists)) {
    messages.push(`[${scope}] missing lists array`);
    return messages;
  }
  if (
    data.lists.length < TOP10_MIN_LISTS ||
    data.lists.length > TOP10_MAX_LISTS
  ) {
    messages.push(
      `[${scope}] expected ${TOP10_MIN_LISTS} to ${TOP10_MAX_LISTS} lists, found ${data.lists.length}`,
    );
  }

  const seenListIds = new Set();
  data.lists.forEach((list, listIndex) => {
    if (!list || typeof list !== 'object' || Array.isArray(list)) {
      messages.push(`[${scope}] list ${listIndex + 1} must be an object`);
      return;
    }
    const label = isNonEmptyString(list.id) ? list.id : String(listIndex + 1);
    const listScope = `${scope}:${label}`;
    if (!isNonEmptyString(list.id) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(list.id)) {
      messages.push(`[${listScope}] id must be a lowercase slug`);
    } else if (seenListIds.has(list.id)) {
      messages.push(`[${listScope}] duplicate list id "${list.id}"`);
    } else {
      seenListIds.add(list.id);
    }
    if (!isNonEmptyString(list.title)) {
      messages.push(`[${listScope}] missing title`);
    } else if (EM_DASH_RE.test(list.title)) {
      messages.push(`[${listScope}] title contains an em dash (U+2014)`);
    }
    if (!Array.isArray(list.records)) {
      messages.push(`[${listScope}] records must be an array`);
      return;
    }
    if (list.records.length !== TOP10_RECORDS_PER_LIST) {
      messages.push(
        `[${listScope}] expected ${TOP10_RECORDS_PER_LIST} records, found ${list.records.length}`,
      );
    }

    const seenStories = new Set();
    let previousAmount = null;
    list.records.forEach((record, recordIndex) => {
      const rank = recordIndex + 1;
      const recordScope = `${listScope}#${rank}`;
      if (!record || typeof record !== 'object' || Array.isArray(record)) {
        messages.push(`[${recordScope}] record must be an object`);
        return;
      }
      const { story, what, value, amount, from, photo } = record;
      if (photo !== undefined) {
        const files = [`${photo}.webp`, `${photo}-thumb.webp`];
        if (!isNonEmptyString(photo) || !photo.startsWith(`${story}-`)) {
          messages.push(`[${recordScope}] photo must be a photo of story "${story}"`);
        } else if (
          files.some(
            (file) =>
              !fs.existsSync(path.join(ROOT, 'public/media/articles', file)),
          )
        ) {
          messages.push(`[${recordScope}] photo "${photo}" does not exist`);
        }
      }
      if (!isNonEmptyString(story) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(story)) {
        messages.push(`[${recordScope}] story must be a story id`);
      } else {
        if (!known.has(story)) {
          messages.push(`[${recordScope}] story "${story}" does not exist`);
        }
        if (seenStories.has(story)) {
          messages.push(`[${recordScope}] story "${story}" appears twice in this list`);
        }
        seenStories.add(story);
      }

      for (const [field, text] of [
        ['what', what],
        ['value', value],
        ['from', from],
      ]) {
        if (!isNonEmptyString(text)) {
          messages.push(`[${recordScope}] missing ${field}`);
          continue;
        }
        if (EM_DASH_RE.test(text)) {
          messages.push(`[${recordScope}] ${field} contains an em dash (U+2014)`);
        }
      }

      if (typeof amount !== 'number' || !Number.isFinite(amount)) {
        messages.push(`[${recordScope}] amount must be a number`);
      } else {
        if (previousAmount !== null && amount >= previousAmount) {
          messages.push(
            `[${recordScope}] amount goes from biggest to smallest (rank ${rank - 1} is ${previousAmount}, rank ${rank} is ${amount})`,
          );
        }
        previousAmount = amount;
      }

      if (isNonEmptyString(story) && isNonEmptyString(from)) {
        const storyJson = storyJsonFor(story);
        const sourceText = storyTextFor(story);
        if (!isNonEmptyString(storyJson) && !isNonEmptyString(sourceText)) {
          if (known.has(story)) {
            messages.push(
              `[${recordScope}] could not read story "${story}" JSON or content/sources/${story}.txt for the from proof`,
            );
          }
        } else if (
          !storyJson.includes(from) &&
          !sourceText.includes(from)
        ) {
          messages.push(
            `[${recordScope}] from text "${from}" was not found in story "${story}" JSON or content/sources/${story}.txt`,
          );
        }
      }
    });
  });
  return messages;
}

function checkStoryWords(scope, article, body, glance, taught) {
  const explorerText = [];
  addText(explorerText, 'hook', article.hook ?? '');
  addText(explorerText, 'body', body ?? '');
  addText(explorerText, 'chunk_headings', article.chunk_headings ?? []);
  addText(explorerText, 'facts', article.facts ?? []);
  addText(explorerText, 'at_a_glance', glance ?? []);
  addText(explorerText, 'quiz', article.quiz ?? []);
  addText(explorerText, 'guess', article.guess ?? {});
  addText(explorerText, 'size_it_up', article.size_it_up ?? '');
  addText(explorerText, 'weird_but_true', article.weird_but_true ?? '');
  addText(explorerText, 'mystery', article.mystery ?? '');

  for (const [field, text] of explorerText) {
    const seen = new Set();
    for (const rawToken of text.match(WORD_TOKEN_RE) ?? []) {
      if (/^[A-Z]/.test(rawToken)) continue;
      const word = rawToken.toLowerCase().replace(/\u2019/g, "'");
      if (seen.has(word)) continue;
      seen.add(word);
      const bases = wordBases(word);
      if (bases.some(isSpellKnown)) continue;
      if (bases.some((base) => taught.has(base))) continue;
      if (bases.some((base) => WORDS_OK.has(base))) continue;
      if (bases.some((base) => WORDS_SCHOLAR.has(base))) {
        error(
          scope,
          `${field} uses "${word}", which is in content/words-scholar.txt and only allowed in scholarBody`,
        );
        continue;
      }
      error(
        scope,
        `${field} uses the unknown word "${word}"; use US spelling, add a real word to content/words-ok.txt, or teach it in the title or word_to_know`,
      );
    }
  }

  const scholarSeen = new Set();
  for (const rawToken of (article.scholarBody ?? '').match(WORD_TOKEN_RE) ?? []) {
    if (/^[A-Z]/.test(rawToken)) continue;
    const word = rawToken.toLowerCase().replace(/\u2019/g, "'");
    if (scholarSeen.has(word)) continue;
    scholarSeen.add(word);
    const bases = wordBases(word);
    if (bases.some(isSpellKnown)) continue;
    if (bases.some((base) => taught.has(base))) continue;
    if (bases.some((base) => WORDS_OK.has(base) || WORDS_SCHOLAR.has(base))) continue;
    error(
      scope,
      `scholarBody uses the unknown word "${word}"; use US spelling, add it to content/words-ok.txt, or add a science term to content/words-scholar.txt`,
    );
  }
}

function validateMorePhotos(scope, article, context) {
  const raw = article.more_photos;
  if (raw === undefined) return;
  if (!Array.isArray(raw)) {
    error(scope, 'more_photos must be an array of 0 to 2 photos');
    return;
  }
  if (raw.length > 2) {
    error(scope, `more_photos has ${raw.length} items (max 2)`);
  }
  const mainFile = isNonEmptyString(article.photo)
    ? article.photo
    : `${article.id}.webp`;
  const seen = new Set();
  let drawings = 0;
  raw.forEach((item, i) => {
    const field = `more_photos[${i}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      error(scope, `${field} must be { file, alt, caption }`);
      return;
    }
    const expectedFile = `${article.id}-${i + 2}.webp`;
    if (!isNonEmptyString(item.file)) {
      error(scope, `${field} missing file`);
    } else {
      const file = item.file;
      if (file !== expectedFile) {
        error(scope, `${field} file must be "${expectedFile}"`);
      }
      if (seen.has(file)) {
        error(scope, `${field} reuses file "${file}"`);
      }
      seen.add(file);
      if (file === mainFile) {
        error(scope, `${field} reuses the main photo file "${file}"`);
      }
      const exists =
        context.fileExists ??
        ((name) => fs.existsSync(path.join(ARTICLES_MEDIA_DIR, name)));
      if (!exists(file)) {
        error(scope, `${field} missing photo file "public/media/articles/${file}"`);
      }
      const attribution =
        context.attributionByFile?.get(file) ??
        context.attributionByFile?.get(path.basename(file));
      if (!attribution) {
        error(
          scope,
          `${field} missing attribution record in public/media/articles/attribution.json`,
        );
      } else {
        if (
          !isNonEmptyString(attribution.author) ||
          !isNonEmptyString(attribution.license) ||
          !isAllowedLicense(attribution.license)
        ) {
          error(
            scope,
            `${field} attribution record needs an author and an allowlisted license`,
          );
        }
        if (
          isNonEmptyString(attribution.article) &&
          attribution.article !== article.id
        ) {
          error(
            scope,
            `${field} attribution record points to article "${attribution.article}"`,
          );
        }
        if (attribution.shot === 'drawing' && (drawings += 1) > 1) {
          error(scope, `${field} is a second drawing (max 1 per story)`);
        }
        for (const wrong of checkMedicalDrawing(attribution, {
          body: isBodyStory(article, context.pack),
          alt: item.alt,
          caption: item.caption,
        })) {
          error(scope, `${field} ${wrong}`);
        }
        if (isNonEmptyString(attribution.title)) {
          validatePhotoAltKind(
            scope,
            article.id,
            `${field}.alt`,
            attribution.title,
            item.alt,
          );
        }
      }
    }
    if (!isNonEmptyString(item.alt)) {
      error(scope, `${field}.alt must be a non-empty string`);
    } else {
      checkWordRange(scope, `${field}.alt`, item.alt, 5, 20);
    }
    if (!isNonEmptyString(item.caption)) {
      error(scope, `${field}.caption must be a non-empty string`);
    } else {
      checkWordRange(scope, `${field}.caption`, item.caption, 3, 12);
    }
  });
}

function validateArticle(article, index, context) {
  const baseScope = `pack:${context.pack}`;
  if (!article || typeof article !== 'object' || Array.isArray(article)) {
    error(baseScope, `article[${index}] must be an object`);
    return;
  }
  const id = isNonEmptyString(article.id) ? article.id : `article[${index}]`;
  const scope = `${baseScope}:${id}`;

  if (!isNonEmptyString(article.id) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.id)) {
    error(scope, 'id must be a lowercase slug');
  }
  const manifestEntry = context.manifestById.get(article.id);
  if (!manifestEntry) {
    error(scope, 'article id is not listed in content/manifest.json');
  }

  if (!isNonEmptyString(article.title)) error(scope, 'missing title');
  if (!isNonEmptyString(article.hook)) error(scope, 'missing hook');

  const body =
    typeof article.body === 'string'
      ? article.body
      : typeof article.explorerBody === 'string'
        ? article.explorerBody
        : null;
  if (!isNonEmptyString(body)) {
    error(scope, 'missing Explorer body (`body` or `explorerBody`)');
  }
  if (!isNonEmptyString(article.scholarBody)) {
    error(scope, 'missing scholarBody');
  }
  const isStarterPack = context.pack === 'starter';
  const isNewPack = !isStarterPack || NEW_SHELVES.has(article.category);

  if (!isNonEmptyString(article.category)) {
    error(scope, 'missing category');
  } else {
    if (!context.categories.has(article.category)) {
      error(scope, `category "${article.category}" is not in manifest categories`);
    }
    if (manifestEntry && manifestEntry.category !== article.category) {
      error(scope, `category "${article.category}" does not match manifest "${manifestEntry.category}"`);
    }
  }

  // Facts: exactly 3 kid-simple facts.
  if (!Array.isArray(article.facts) || article.facts.length !== 3) {
    error(scope, 'facts must be an array of 3 facts');
  } else {
    article.facts.forEach((fact, i) => {
      if (!isNonEmptyString(fact)) error(scope, `facts[${i}] must be a non-empty string`);
    });
  }

  // at_a_glance: 3-4 key/value pairs.
  const glance = normalizeAtAGlance(article.at_a_glance);
  if (!glance) {
    error(scope, 'missing at_a_glance (3-4 key/value pairs)');
  } else {
    if (glance.length < 3 || glance.length > 4) {
      error(scope, `at_a_glance has ${glance.length} pairs (expected 3-4)`);
    }
    glance.forEach((pair, i) => {
      if (!pair || typeof pair !== 'object') {
        error(scope, `at_a_glance[${i}] must be { label, value }`);
        return;
      }
      if (!isNonEmptyString(pair.label)) error(scope, `at_a_glance[${i}] missing label`);
      if (!isNonEmptyString(pair.value)) error(scope, `at_a_glance[${i}] missing value`);
    });
  }

  // word_to_know: 1 to 3 terms, each a term + one-sentence definition (also accepts glossary).
  const glossaryRaw = article.word_to_know ?? article.glossary;
  const glossary = Array.isArray(glossaryRaw)
    ? glossaryRaw
    : glossaryRaw && typeof glossaryRaw === 'object'
      ? [glossaryRaw]
      : null;
  if (!glossary || glossary.length < 1 || glossary.length > 3) {
    error(scope, 'word_to_know must define 1 to 3 terms');
  } else {
    glossary.forEach((item, i) => {
      const term = item && (item.word ?? item.term);
      const meaning = item && (item.meaning ?? item.definition);
      if (!isNonEmptyString(term)) error(scope, `word_to_know[${i}] missing word/term`);
      if (!isNonEmptyString(meaning)) error(scope, `word_to_know[${i}] missing meaning/definition`);
    });
  }

  validateMorePhotos(scope, article, context);

  // New shelves leave it out when the sources name no open question.
  if (!isNonEmptyString(article.mystery) && !NEW_SHELVES.has(article.category)) {
    error(scope, 'missing mystery');
  }

  validateQuiz(scope, article.quiz);
  if (isStarterPack) validateRepeats(scope, article);
  checkCopyRules(scope, article, body);
  validateQuizAnswerLengths(scope, article);
  if (isStarterPack) validateAnswerSpots(scope, article);

  // New Story parts (T14a-3c): required for public/packs/starter/articles.json.
  const hasChunkHeadings = article.chunk_headings !== undefined;
  if (isStarterPack && !hasChunkHeadings) {
    error(scope, 'missing chunk_headings (starter stories need exactly 3 headings)');
  }
  if (hasChunkHeadings) {
    const headings = article.chunk_headings;
    if (!Array.isArray(headings) || headings.length !== 3) {
      error(scope, 'chunk_headings must be an array of exactly 3 headings');
    } else {
      headings.forEach((heading, i) => {
        if (!isNonEmptyString(heading)) {
          error(scope, `chunk_headings[${i}] must be a non-empty string`);
        } else {
          const words = countWords(heading);
          const isKidLifeHeading = KID_LIFE_HEADING_RE.test(heading.trim());
          if (!isKidLifeHeading && (words < 2 || words > 4)) {
            error(scope, `chunk_headings[${i}] has ${words} words (expected 2-4)`);
          }
        }
      });
    }
  }
  if (
    isNewPack &&
    (KID_LIFE_PACKS.has(context.pack) || ['history', 'world'].includes(article.category))
  ) {
    const headings = Array.isArray(article.chunk_headings) ? article.chunk_headings : [];
    const hasKidLifePart = headings.some(
      (heading) => typeof heading === 'string' && KID_LIFE_HEADING_RE.test(heading.trim()),
    );
    if (!hasKidLifePart) {
      error(scope, `missing "${KID_LIFE_HEADING_LABEL}" chunk_heading part`);
    }
  }
  const needsChunkParagraphs = isStarterPack || hasChunkHeadings;
  if (needsChunkParagraphs) {
    if (isNonEmptyString(body)) {
      const paragraphs = splitParagraphs(body);
      if (paragraphs.length !== 3) {
        error(scope, `body must have 3 paragraphs separated by blank lines (found ${paragraphs.length})`);
      }
    }
    if (isNonEmptyString(article.scholarBody)) {
      const scholarParagraphs = splitParagraphs(article.scholarBody);
      if (scholarParagraphs.length !== 3) {
        error(
          scope,
          `scholarBody must have 3 paragraphs separated by blank lines (found ${scholarParagraphs.length})`,
        );
      }
    }
  }

  if (article.size_it_up !== undefined) {
    if (!isNonEmptyString(article.size_it_up)) {
      error(scope, 'size_it_up must be a non-empty string');
    } else {
      checkSingleSentence(scope, 'size_it_up', article.size_it_up);
      checkWordRange(scope, 'size_it_up', article.size_it_up, 8, 20);
    }
  } else if (isStarterPack) {
    error(scope, 'missing size_it_up');
  }

  if (article.weird_but_true !== undefined) {
    if (!isNonEmptyString(article.weird_but_true)) {
      error(scope, 'weird_but_true must be a non-empty string');
    } else {
      checkSingleSentence(scope, 'weird_but_true', article.weird_but_true);
      checkWordRange(scope, 'weird_but_true', article.weird_but_true, 10, 25);
    }
  } else if (isStarterPack) {
    error(scope, 'missing weird_but_true');
  }

  if (article.guess !== undefined) {
    validateGuess(scope, article.guess, body);
  }

  // related_ids: every id exists in the manifest or loaded packs, never self,
  // and at least one link crosses to another shelf (T-CONTENT3).
  const related = article.related_ids ?? article.related;
  if (!Array.isArray(related) || related.length === 0) {
    error(scope, 'related_ids must be a non-empty array');
  } else {
    const seen = new Set();
    const articleCategory = isNonEmptyString(article.category) ? article.category : null;
    let hasCrossShelf = false;
    related.forEach((relatedId) => {
      if (!isNonEmptyString(relatedId)) {
        error(scope, 'related_ids must contain non-empty strings');
        return;
      }
      if (seen.has(relatedId)) error(scope, `related_ids has duplicate "${relatedId}"`);
      seen.add(relatedId);
      if (relatedId === article.id) error(scope, 'related_ids must not point to itself');
      if (!context.knownIds.has(relatedId)) {
        error(scope, `related_ids references unknown id "${relatedId}"`);
        return;
      }
      const relatedCategory = context.categoryById?.get(relatedId);
      if (articleCategory && relatedCategory && relatedCategory !== articleCategory) {
        hasCrossShelf = true;
      }
    });
    if (articleCategory && !hasCrossShelf) {
      error(
        scope,
        `related_ids needs at least one story on another shelf (not only "${articleCategory}")`,
      );
    }
  }

  // tags: 3-6 unique tags from the shared manifest tag list.
  if (!Array.isArray(article.tags) || article.tags.length < 3 || article.tags.length > 6) {
    error(scope, 'tags must contain 3-6 tags');
  } else if (new Set(article.tags).size !== article.tags.length) {
    error(scope, 'tags must be unique');
  } else {
    article.tags.forEach((tag) => {
      if (!isNonEmptyString(tag)) {
        error(scope, 'tags must be non-empty strings');
      } else if (!context.manifestTags.has(tag)) {
        error(scope, `tag "${tag}" is not in the manifest shared tag list`);
      }
    });
  }

  // search_words: 4-8 unique lowercase words a kid might type (T-SEARCH1a).
  const searchWords = article.search_words;
  if (!Array.isArray(searchWords) || searchWords.length < 4 || searchWords.length > 8) {
    error(scope, 'search_words must contain 4 to 8 words');
  } else {
    if (new Set(searchWords).size !== searchWords.length) {
      error(scope, 'search_words must be unique');
    }
    searchWords.forEach((word) => {
      if (!isNonEmptyString(word)) {
        error(scope, 'search_words must be non-empty strings');
        return;
      }
      if (word !== word.toLowerCase()) {
        error(scope, `search_words "${word}" must be lowercase`);
      }
      if (/\d/.test(word)) {
        error(scope, `search_words "${word}" must not contain digits`);
      }
      if (word.includes('\u2014')) {
        error(scope, `search_words "${word}" contains an em dash (U+2014)`);
      }
    });
  }

  // Section 2 word-count and readability bounds.
  if (isNonEmptyString(article.hook)) {
    checkWordRange(scope, 'hook', article.hook, 6, 14);
    if (isNewPack) {
      const hook = article.hook.trim();
      if (!NEW_PACK_HOOK_RE.test(hook)) {
        error(scope, 'hook must start with Why or How for new pack stories');
      }
      if (!hook.endsWith('?')) {
        error(scope, 'hook must be a question ending with ? for new pack stories');
      }
    }
  }
  if (isNonEmptyString(body)) {
    checkWordRange(scope, 'body', body, 110, 160);
    checkGradeRange(scope, 'body', body, 2.0, 4.5);
  }
  if (isNonEmptyString(article.scholarBody)) {
    checkWordRange(scope, 'scholarBody', article.scholarBody, 200, 320);
    checkGradeRange(scope, 'scholarBody', article.scholarBody, 5.0, 7.5);
  }
  if (isNonEmptyString(article.mystery)) {
    checkWordRange(scope, 'mystery', article.mystery, 20, 40);
  }

  // Zero em dashes, no links, kid-safety scan on every kid text field.
  const kidText = [];
  addText(kidText, 'title', article.title);
  addText(kidText, 'hook', article.hook);
  addText(kidText, 'body', body ?? '');
  addText(kidText, 'scholarBody', article.scholarBody ?? '');
  addText(kidText, 'facts', article.facts ?? []);
  addText(
    kidText,
    'at_a_glance',
    (glance ?? []).map((pair) => pair && typeof pair === 'object'
      ? [pair.label, pair.value]
      : pair),
  );
  addText(kidText, 'word_to_know', glossary ?? []);
  addText(kidText, 'mystery', article.mystery ?? '');
  addText(kidText, 'quiz', article.quiz ?? []);
  addText(kidText, 'chunk_headings', article.chunk_headings ?? []);
  addText(kidText, 'size_it_up', article.size_it_up ?? '');
  addText(kidText, 'weird_but_true', article.weird_but_true ?? '');
  addText(kidText, 'guess', article.guess ?? {});
  addText(kidText, 'photoAlt', article.photoAlt ?? '');
  addText(kidText, 'more_photos', article.more_photos ?? []);
  for (const [field, value] of kidText) {
    scanKidText(scope, field, value, { body: article.category === 'body' });
    const numberIssue = findMissingNumberComma(value);
    if (numberIssue) {
      error(scope, `${field} ${numberIssue.message}`);
    }
    const unit = findImperialUnit(value);
    if (unit) {
      error(
        scope,
        `${field} uses the imperial unit "${unit}"; use metric units only (meters, km/h, kg, degrees C)`,
      );
    }
  }

  // US spelling and dictionary/word-list check (T-CONTENT2b-2).
  checkStoryWords(scope, article, body, glance, collectTaughtBases(article));

  // Every pack article needs a real bundled plate + attribution record.
  const photoFile = isNonEmptyString(article.photo)
    ? article.photo
    : `${article.id}.webp`;
  const photoAbs = path.join(ARTICLES_MEDIA_DIR, photoFile);
  if (!fs.existsSync(photoAbs)) {
    error(scope, `missing bundled photo "public/media/articles/${photoFile}"`);
  }
  // T-SCALE5: every story photo needs a small card thumbnail (<= 20 KB).
  const thumbFile = thumbFileName(photoFile);
  const thumbAbs = path.join(ARTICLES_MEDIA_DIR, thumbFile);
  if (!fs.existsSync(thumbAbs)) {
    error(scope, `missing thumbnail "public/media/articles/${thumbFile}"`);
  } else {
    const thumbBytes = fs.statSync(thumbAbs).size;
    if (thumbBytes > THUMB_MAX_BYTES) {
      error(
        scope,
        `thumbnail "public/media/articles/${thumbFile}" is ${thumbBytes} bytes (max ${THUMB_MAX_BYTES} bytes)`,
      );
    }
  }
  if (!context.attributionByArticle.has(article.id)) {
    error(scope, 'missing attribution record in public/media/articles/attribution.json');
  }
  const mainAttribution =
    context.attributionByFile?.get(path.basename(photoFile)) ??
    context.attributionByArticle?.get(article.id);
  for (const wrong of checkMedicalDrawing(mainAttribution, {
    body: isBodyStory(article, context.pack),
    main: true,
  })) {
    error(scope, `main photo ${wrong}`);
  }
  if (isNonEmptyString(mainAttribution?.title)) {
    validatePhotoAltKind(
      scope,
      article.id,
      'photoAlt',
      mainAttribution.title,
      article.photoAlt,
    );
  }
}

// ------------------------------------------------------------------- Main
function main() {
  // 1. Manifest
  const manifest = readJson(MANIFEST_PATH, 'manifest');
  const manifestById = new Map();
  const manifestTags = new Set();
  const manifestTagCounts = new Map();
  const knownIds = new Set();
  const categories = new Set();
  let sharedTagList = null;

  if (!manifest || typeof manifest !== 'object') {
    error('manifest', 'content/manifest.json is missing or invalid');
  } else {
    if (!Array.isArray(manifest.categories) || manifest.categories.length === 0) {
      error('manifest', 'missing categories array');
    } else {
      manifest.categories.forEach((category) => categories.add(category));
    }
    if (manifest.tags !== undefined) {
      if (!Array.isArray(manifest.tags) || manifest.tags.length === 0) {
        error('manifest', 'tags must be a non-empty array when present');
      } else {
        sharedTagList = manifest.tags;
        for (const tag of manifest.tags) {
          if (typeof tag !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag)) {
            error('manifest', `tag "${String(tag)}" must be a lowercase hyphenated slug`);
          } else if (manifestTags.has(tag)) {
            error('manifest', `duplicate shared tag "${tag}"`);
          } else {
            manifestTags.add(tag);
          }
        }
      }
    }
    if (!Array.isArray(manifest.starter_articles) || manifest.starter_articles.length === 0) {
      error('manifest', 'missing starter_articles array');
    } else {
      stats.manifestEntries = manifest.starter_articles.length;
      for (const entry of manifest.starter_articles) {
        if (!entry || typeof entry !== 'object') {
          error('manifest', 'starter_articles contains a non-object entry');
          continue;
        }
        const scope = `manifest:${entry.id ?? '?'}`;
        if (!isNonEmptyString(entry.id) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id)) {
          error(scope, 'id must be a lowercase slug');
        } else if (manifestById.has(entry.id)) {
          error(scope, `duplicate id "${entry.id}"`);
        } else {
          manifestById.set(entry.id, entry);
          knownIds.add(entry.id);
        }
        if (!isNonEmptyString(entry.title)) {
          error(scope, 'missing title');
        } else if (EM_DASH_RE.test(entry.title)) {
          error(scope, 'title contains an em dash (U+2014)');
        }
        if (!categories.has(entry.category)) {
          error(scope, `category "${entry.category}" is not in manifest categories`);
        }
        if (!Array.isArray(entry.tags) || entry.tags.length < 3 || entry.tags.length > 6) {
          error(scope, 'tags must contain 3-6 tags');
        } else {
          for (const tag of entry.tags) {
            if (!isNonEmptyString(tag)) {
              error(scope, 'tag must be a non-empty string');
              continue;
            }
            if (sharedTagList !== null && !manifestTags.has(tag)) {
              error(scope, `tag "${tag}" is not in the manifest shared tag list`);
            } else if (sharedTagList === null) {
              manifestTags.add(tag);
            }
            manifestTagCounts.set(tag, (manifestTagCounts.get(tag) ?? 0) + 1);
          }
          if (new Set(entry.tags).size !== entry.tags.length) {
            error(scope, 'tags must be unique');
          }
        }
      }

      // related_ids after all manifest ids are known.
      for (const entry of manifest.starter_articles) {
        if (!entry || !isNonEmptyString(entry.id)) continue;
        const scope = `manifest:${entry.id}`;
        if (!Array.isArray(entry.related_ids) || entry.related_ids.length === 0) {
          error(scope, 'related_ids must be a non-empty array');
          continue;
        }
        const seen = new Set();
        let hasCrossShelf = false;
        for (const relatedId of entry.related_ids) {
          if (!isNonEmptyString(relatedId)) {
            error(scope, 'related_ids must contain non-empty strings');
            continue;
          }
          if (seen.has(relatedId)) error(scope, `related_ids has duplicate "${relatedId}"`);
          seen.add(relatedId);
          if (relatedId === entry.id) error(scope, 'related_ids must not point to itself');
          if (!knownIds.has(relatedId)) {
            error(scope, `related_ids references unknown id "${relatedId}"`);
            continue;
          }
          const relatedCategory = manifestById.get(relatedId)?.category;
          if (
            isNonEmptyString(entry.category) &&
            relatedCategory &&
            relatedCategory !== entry.category
          ) {
            hasCrossShelf = true;
          }
        }
        if (isNonEmptyString(entry.category) && !hasCrossShelf) {
          error(
            scope,
            `related_ids needs at least one story on another shelf (not only "${entry.category}")`,
          );
        }
      }

      // tag_rule: every tag used by a story appears on at least 3 articles.
      for (const [tag, count] of manifestTagCounts) {
        if (count < 3) {
          error('manifest', `tag "${tag}" is used by ${count} articles (minimum 3)`);
        }
      }
    }

    if (manifest.planned_expansion_packs !== undefined) {
      if (!Array.isArray(manifest.planned_expansion_packs)) {
        error('manifest', 'planned_expansion_packs must be an array');
      } else {
        const packIds = new Set();
        for (const pack of manifest.planned_expansion_packs) {
          const scope = `manifest:pack:${pack?.pack_id ?? '?'}`;
          if (!pack || typeof pack !== 'object') {
            error('manifest', 'planned_expansion_packs contains a non-object entry');
            continue;
          }
          if (!isNonEmptyString(pack.pack_id) || packIds.has(pack.pack_id)) {
            error(scope, 'pack_id must be a unique non-empty string');
          } else {
            packIds.add(pack.pack_id);
          }
          if (!isNonEmptyString(pack.title)) error(scope, 'missing title');
          if (!Number.isInteger(pack.target_count) || pack.target_count <= 0) {
            error(scope, 'target_count must be a positive integer');
          }
          if (!Array.isArray(pack.sample_topics) || pack.sample_topics.length === 0) {
            error(scope, 'sample_topics must be a non-empty array');
          }
        }
      }
    }
  }

  // 2. Read any pack article files first so their ids count as known for
  // attribution records; their full field checks run after attribution loads.
  const packFiles = [];
  if (fs.existsSync(PACKS_DIR)) {
    for (const name of fs.readdirSync(PACKS_DIR).sort()) {
      const dir = path.join(PACKS_DIR, name);
      if (!fs.statSync(dir).isDirectory()) continue;
      const file = path.join(dir, 'articles.json');
      if (fs.existsSync(file)) packFiles.push({ pack: name, file });
    }
  } else {
    console.log('validate-content: no public/packs/ yet, skipping pack article checks (T14a-4).');
  }

  const loadedPacks = [];
  for (const { pack, file } of packFiles) {
    const data = readJson(file, `pack:${pack}`);
    if (!data) continue;
    const articles = Array.isArray(data)
      ? data
      : Array.isArray(data.articles)
        ? data.articles
        : null;
    if (!articles) {
      error(`pack:${pack}`, 'articles.json must be an array or { articles: [...] }');
      continue;
    }
    loadedPacks.push({ pack, articles });
    for (const article of articles) {
      if (article && isNonEmptyString(article.id)) knownIds.add(article.id);
    }
  }

  /**
   * T-SCALE2b-2: check a pack's prebuilt search indexes exist and index exactly
   * the same story ids as its index.json.
   */
  const searchProblems = [];
  for (const { pack } of loadedPacks) {
    const packDir = path.join(PACKS_DIR, pack);
    const indexPath = path.join(packDir, 'index.json');
    if (!fs.existsSync(indexPath)) {
      searchProblems.push(`[pack:${pack}] index.json is missing; run scripts/build-story-files.mjs`);
      continue;
    }
    let indexData;
    try {
      indexData = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    } catch (err) {
      searchProblems.push(`[pack:${pack}] index.json is not valid JSON: ${err.message}`);
      continue;
    }
    const entries = Array.isArray(indexData) ? indexData : indexData?.articles;
    if (!Array.isArray(entries)) {
      searchProblems.push(`[pack:${pack}] index.json has no articles list`);
      continue;
    }
    const ids = entries
      .map((entry) => entry?.id)
      .filter((id) => isNonEmptyString(id));
    for (const message of checkPackSearchIndexes(packDir, ids)) {
      searchProblems.push(`[search:${pack}] ${message}`);
    }
  }
  errors.push(...searchProblems);

  // 2b. Shipped story ids never change (T-SCALE1).
  const shippedData = readJson(SHIPPED_IDS_PATH, 'shipped-ids');
  if (!shippedData) {
    error('shipped-ids', 'content/shipped-ids.json is missing or invalid');
  } else {
    const shippedIds = Array.isArray(shippedData) ? shippedData : shippedData.ids;
    const packIds = [];
    for (const { articles } of loadedPacks) {
      for (const article of articles) {
        if (article && isNonEmptyString(article.id)) packIds.push(article.id);
      }
    }
    errors.push(...checkShippedIds(shippedIds, packIds, 'shipped-ids'));
  }

  // 2c. Top 10 records (T8a): data proof check before any tab ships.
  if (!fs.existsSync(RECORDS_PATH)) {
    error('records', 'src/content/records.json is missing');
  } else {
    const recordsData = readJson(RECORDS_PATH, 'records');
    const storyJsonCache = new Map();
    const storySourceCache = new Map();
    const storyJsonFor = (id) => {
      if (storyJsonCache.has(id)) return storyJsonCache.get(id);
      if (!isNonEmptyString(id) || /[\\/]|\.\./.test(id)) return '';
      const parts = [];
      for (const { pack, articles } of loadedPacks) {
        const article = articles.find((item) => item?.id === id);
        if (article) parts.push(JSON.stringify(article));
        const storyFile = path.join(PACKS_DIR, pack, 'stories', `${id}.json`);
        if (fs.existsSync(storyFile)) {
          parts.push(fs.readFileSync(storyFile, 'utf8'));
        }
      }
      const text = parts.join('\n');
      storyJsonCache.set(id, text);
      return text;
    };
    const storyTextFor = (id) => {
      if (storySourceCache.has(id)) return storySourceCache.get(id);
      if (!isNonEmptyString(id) || /[\\/]|\.\./.test(id)) return '';
      const sourceFile = path.join(ROOT, 'content', 'sources', `${id}.txt`);
      const text = fs.existsSync(sourceFile)
        ? fs.readFileSync(sourceFile, 'utf8')
        : '';
      storySourceCache.set(id, text);
      return text;
    };
    errors.push(
      ...checkTop10Data(recordsData, {
        knownStoryIds: knownIds,
        storyJsonFor,
        storyTextFor,
      }),
    );
  }

  // 3. Attribution + existing photo plates
  const attribution = readJson(ATTRIBUTION_PATH, 'attribution');
  const attributionByArticle = new Map();
  const attributionByFile = new Map();
  const usedPhotos = new Set();
  if (!Array.isArray(attribution)) {
    error('attribution', 'public/media/articles/attribution.json must be an array');
  } else {
    stats.attributionEntries = attribution.length;
    attribution.forEach((entry, index) => {
      checkAttributionEntry(entry, index, knownIds, usedPhotos);
      if (entry && isNonEmptyString(entry.article)) {
        attributionByArticle.set(entry.article, entry);
      }
      if (entry && isNonEmptyString(entry.file)) {
        attributionByFile.set(path.basename(entry.file), entry);
      }
    });
    if (fs.existsSync(ARTICLES_MEDIA_DIR)) {
      for (const file of fs.readdirSync(ARTICLES_MEDIA_DIR)) {
        if (!/\.webp$/i.test(file)) continue;
        if (isThumbFileName(file)) continue;
        const articleId = file.replace(/\.webp$/i, '');
        const hasRecord =
          usedPhotos.has(`${articleId}::${file}`) ||
          [...usedPhotos].some((key) => key.endsWith(`::${file}`));
        if (!hasRecord) {
          error('attribution', `photo "${file}" has no attribution record`);
        }
      }
    }
  }

  if (manifest && Array.isArray(manifest.starter_articles)) {
    for (const entry of manifest.starter_articles) {
      if (!entry || !isNonEmptyString(entry.id)) continue;
      if (!entry.has_existing_photo) continue;
      const scope = `manifest:${entry.id}`;
      const photoFile = `${entry.id}.webp`;
      if (!fs.existsSync(path.join(ARTICLES_MEDIA_DIR, photoFile))) {
        error(scope, `manifest marks has_existing_photo but public/media/articles/${photoFile} is missing`);
      }
      if (!attributionByArticle.has(entry.id)) {
        error(scope, 'manifest marks has_existing_photo but no attribution record exists');
      }
    }
  }

  // 3b. Sound Lab clips, data and credits (T7a)
  validateSoundLibrary(attributionByFile, knownIds);

  // 4. Pack article field checks (public/packs/<pack>/articles.json)
  const categoryById = new Map();
  for (const [id, entry] of manifestById) {
    if (isNonEmptyString(entry.category)) categoryById.set(id, entry.category);
  }
  for (const { articles } of loadedPacks) {
    for (const article of articles) {
      if (article && isNonEmptyString(article.id) && isNonEmptyString(article.category)) {
        categoryById.set(article.id, article.category);
      }
    }
  }
  stats.packsFound = loadedPacks.length;
  for (const { pack, articles } of loadedPacks) {
    for (let index = 0; index < articles.length; index += 1) {
      stats.packArticles += 1;
      validateArticle(articles[index], index, {
        pack,
        manifestById,
        categories,
        knownIds,
        categoryById,
        manifestTags,
        attributionByArticle,
        attributionByFile,
      });
    }
    errors.push(...checkAnswerSpread(articles, `pack:${pack}`));
  }

  // 5. Kid Mode UI copy: zero em dashes anywhere in en.json
  const i18n = readJson(I18N_PATH, 'i18n');
  if (i18n && typeof i18n === 'object') {
    const walk = (value, keyPath) => {
      if (typeof value === 'string') {
        if (EM_DASH_RE.test(value)) {
          error('i18n', `${keyPath} contains an em dash (U+2014)`);
        }
      } else if (Array.isArray(value)) {
        value.forEach((item, index) => walk(item, `${keyPath}[${index}]`));
      } else if (value && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) {
          walk(item, keyPath ? `${keyPath}.${key}` : key);
        }
      }
    };
    walk(i18n, '');
  } else if (!i18n) {
    error('i18n', 'src/i18n/en.json is missing or invalid');
  }

  if (errors.length > 0) {
    console.error(`validate-content: ${errors.length} problem(s) found:`);
    for (const message of errors) console.error(`  - ${message}`);
    process.exit(1);
  }

  console.log(
    `validate-content: OK (${stats.manifestEntries} manifest entries, ` +
      `${stats.attributionEntries} attribution records, ` +
      `${stats.soundsEntries} sound clips with ${stats.soundsAttributionEntries} sound credits, ` +
      `${stats.packArticles} pack articles across ${stats.packsFound} pack(s))`,
  );
}

/**
 * T-SCALE2b-2: compares a pack's prebuilt search indexes against the ids in its
 * index.json. Returns plain problem strings so tests can call it directly.
 */
export function checkPackSearchIndexes(packDir, expectedIds) {
  const problems = [];
  const expected = new Set(expectedIds);
  for (const level of ['explorer', 'scholar']) {
    const fileName = `search-${level}.json`;
    const filePath = path.join(packDir, fileName);
    if (!fs.existsSync(filePath)) {
      problems.push(`${fileName} is missing`);
      continue;
    }
    let data;
    try {
      data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
      problems.push(`${fileName} is not valid JSON: ${err.message}`);
      continue;
    }
    const documentIds =
      data && typeof data === 'object' && !Array.isArray(data)
        ? data.documentIds
        : null;
    if (
      !documentIds ||
      typeof documentIds !== 'object' ||
      Array.isArray(documentIds)
    ) {
      problems.push(`${fileName} has no document ids`);
      continue;
    }
    const values = Object.values(documentIds);
    const actual = values.filter((id) => typeof id === 'string');
    if (actual.length !== values.length) {
      problems.push(`${fileName} has a non-string document id`);
    }
    const actualSet = new Set(actual);
    if (actualSet.size !== actual.length) {
      problems.push(`${fileName} has duplicate document ids`);
    }
    const missing = [...expected].filter((id) => !actualSet.has(id));
    const extra = [...actualSet].filter((id) => !expected.has(id));
    if (missing.length > 0) {
      problems.push(`${fileName} is missing ids: ${missing.join(', ')}`);
    }
    if (extra.length > 0) {
      problems.push(`${fileName} has unknown ids: ${extra.join(', ')}`);
    }
  }
  return problems;
}

/** Test hook: validates one article and returns only the errors it produced. */
export function validateArticleForTest(article, context) {
  const start = errors.length;
  validateArticle(article, 0, context);
  const added = errors.slice(start);
  errors.length = start;
  return added;
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) main();
