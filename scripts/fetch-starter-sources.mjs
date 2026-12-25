#!/usr/bin/env node
/**
 * Fetch Wikipedia source snapshots for the Starter Pack (T14a-1).
 *
 * Follows CONTENT_RULES.md sections 6 and 7:
 * - only reads topics listed in content/manifest.json
 * - batches MediaWiki calls (up to 50 titles per request; extracts up to 20)
 * - sends a descriptive User-Agent plus maxlag=5 and waits between requests
 * - backs off 10s / 20s / 40s on 429 or maxlag errors
 * - caches every response and per-page snapshot in .content-cache/
 *   so a second run works offline without re-fetching cached pages
 * - writes plain-text source snapshots to content/sources/<id>.txt
 *   (Simple first, then English, under "## Simple" / "## English",
 *   no wikitext or tables, under 80 KB) for offline fact checking
 *
 * Usage:
 *   node scripts/fetch-starter-sources.mjs [--offline]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST_PATH = path.join(ROOT, 'content', 'manifest.json');
const CACHE_DIR = path.join(ROOT, '.content-cache');
const SOURCE_DIR = path.join(CACHE_DIR, 'sources');
const PLAIN_SOURCE_DIR = path.join(ROOT, 'content', 'sources');
const MAX_PLAIN_SOURCE_BYTES = 80 * 1024;
const MEDIA_DIR = path.join(CACHE_DIR, 'media');
const RAW_DIR = path.join(CACHE_DIR, 'raw');

const USER_AGENT =
  'WonderBookContentFetcher/1.0 (https://github.com/darelphilipo/wonderbook; contact: content@wonderbook.example)';
const API_ENDPOINTS = {
  en: 'https://en.wikipedia.org/w/api.php',
  simple: 'https://simple.wikipedia.org/w/api.php',
  commons: 'https://commons.wikimedia.org/w/api.php',
};

/** MediaWiki allows up to 50 titles per query; TextExtracts caps exlimit at 20. */
const PAGE_BATCH_SIZE = 50;
const EXTRACT_BATCH_SIZE = 20;
const MIN_REQUEST_GAP_MS = Number(process.env.WONDERBOOK_FETCH_GAP_MS ?? 1000);
const BACKOFF_MS = [10_000, 20_000, 40_000];
const MAX_RETRIES = 3;

/** CONTENT_RULES.md section 7 sections that must never feed kid copy. */
const BANNED_SECTION_TITLES = new Set([
  'see also',
  'references',
  'notes',
  'external links',
  'further reading',
  'bibliography',
  'in popular culture',
  'deaths',
  'casualties',
  'death toll',
  'victims',
  'war',
  'battles',
  'controversy',
  'politics',
  'religion and mythology',
]);

const OFFLINE = process.argv.includes('--offline');

let nextRequestAt = 0;
let apiRequestCount = 0;
let rawSaveCount = 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function shortHash(value) {
  return crypto.createHash('sha1').update(value).digest('hex').slice(0, 12);
}

function slugify(value) {
  return String(value)
    .replace(/^File:/i, '')
    .replace(/\.[a-z0-9]+$/i, '')
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90)
    .toLowerCase() || 'item';
}

function sourcePath(wiki, articleId) {
  return path.join(SOURCE_DIR, wiki, `${articleId}.json`);
}

function mediaPath(fileTitle) {
  return path.join(
    MEDIA_DIR,
    `${slugify(fileTitle)}-${shortHash(normalizeFileKey(fileTitle))}.json`,
  );
}

function normalizeFileKey(fileTitle) {
  return String(fileTitle)
    .replace(/^File:/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function canonicalFileTitle(name) {
  const cleaned = String(name || '')
    .replace(/^File:/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned ? `File:${cleaned}` : '';
}

function stripTracking(url) {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    parsed.search = '';
    return parsed.toString();
  } catch {
    return String(url).split('?')[0];
  }
}

function decodeEntities(value) {
  return String(value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function htmlToText(value) {
  if (value === null || value === undefined) return '';
  return decodeEntities(
    String(value)
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function parseBool(value) {
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined) return null;
  const text = String(value).trim().toLowerCase();
  if (text === 'true' || text === '1') return true;
  if (text === 'false' || text === '0') return false;
  return null;
}

function resolvePage(requestedTitle, query) {
  const normalized = new Map(
    (query?.normalized ?? []).map((entry) => [entry.from, entry.to]),
  );
  const redirected = new Map(
    (query?.redirects ?? []).map((entry) => [entry.from, entry.to]),
  );
  const pages = query?.pages ?? [];

  let title = requestedTitle;
  if (normalized.has(title)) title = normalized.get(title);
  for (let hops = 0; hops < 5 && redirected.has(title); hops += 1) {
    title = redirected.get(title);
  }

  return (
    pages.find((page) => page.title === title) ??
    pages.find((page) => normalizeTitle(page.title) === normalizeTitle(title)) ??
    null
  );
}

function normalizeTitle(value) {
  return String(value).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

function saveRaw(prefix, params, data) {
  const key = `${prefix}-${shortHash(`${JSON.stringify(params)}\n${Date.now()}`)}`;
  writeJson(path.join(RAW_DIR, `${key}.json`), {
    endpoint: params.endpoint,
    params: params.query,
    fetchedAt: new Date().toISOString(),
    response: data,
  });
  rawSaveCount += 1;
}

async function apiGet(endpointKey, query, rawPrefix) {
  const endpoint = API_ENDPOINTS[endpointKey];
  if (!endpoint) throw new Error(`Unknown wiki endpoint: ${endpointKey}`);
  if (OFFLINE) {
    throw new Error(
      `Offline mode: missing cached data for ${rawPrefix} (${endpointKey}).`,
    );
  }

  const url = new URL(endpoint);
  const queryParams = {
    format: 'json',
    formatversion: '2',
    maxlag: '5',
    ...query,
  };
  for (const [key, value] of Object.entries(queryParams)) {
    url.searchParams.set(key, String(value));
  }

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const wait = nextRequestAt - Date.now();
    if (wait > 0) await sleep(wait);
    nextRequestAt = Date.now() + MIN_REQUEST_GAP_MS;

    let response;
    try {
      apiRequestCount += 1;
      response = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
      });
    } catch (error) {
      if (attempt < MAX_RETRIES) {
        const delay = BACKOFF_MS[attempt] ?? 40_000;
        console.warn(
          `Network error on ${rawPrefix}; retrying in ${delay / 1000}s: ${error.message}`,
        );
        await sleep(delay);
        continue;
      }
      throw error;
    }

    if (response.status === 429 || response.status >= 500) {
      if (attempt < MAX_RETRIES) {
        let delay = BACKOFF_MS[attempt] ?? 40_000;
        const retryAfter = Number(response.headers.get('retry-after'));
        if (Number.isFinite(retryAfter) && retryAfter > 0) {
          delay = Math.max(delay, retryAfter * 1000);
        }
        console.warn(
          `HTTP ${response.status} on ${rawPrefix}; backing off ${delay / 1000}s.`,
        );
        await sleep(delay);
        continue;
      }
      throw new Error(`HTTP ${response.status} from ${endpoint}`);
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${endpoint}`);
    }

    const data = await response.json();
    if (data?.error) {
      if (data.error.code === 'maxlag' && attempt < MAX_RETRIES) {
        const delay = BACKOFF_MS[attempt] ?? 40_000;
        console.warn(
          `MediaWiki maxlag on ${rawPrefix}; backing off ${delay / 1000}s.`,
        );
        await sleep(delay);
        continue;
      }
      throw new Error(
        `MediaWiki error ${data.error.code ?? 'unknown'}: ${data.error.info ?? ''}`,
      );
    }

    saveRaw(rawPrefix, { endpoint, query: queryParams }, data);
    return data;
  }

  throw new Error(`Request failed after retries: ${rawPrefix}`);
}

function chunk(items, size) {
  const batches = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
}

function cleanWikitext(input) {
  let text = String(input ?? '');

  // Remove comments and citation/reference tags.
  text = text.replace(/<!--[\s\S]*?-->/g, '');
  text = text.replace(/<ref\b[^>]*\/>/gi, '');
  text = text.replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, '');
  text = text.replace(/<references\b[^>]*\/>/gi, '');
  text = text.replace(/<references\b[^>]*>[\s\S]*?<\/references>/gi, '');

  // Drop tables, including lightly nested ones.
  for (let pass = 0; pass < 4; pass += 1) {
    const next = text.replace(/\{\|[\s\S]*?\|\}/g, '');
    if (next === text) break;
    text = next;
  }
  // Keep the numbers and units from common {{convert}} / {{cvt}} templates.
  text = text.replace(
    /\{\{\s*(?:convert|cvt)\s*\|([^{}]*)\}\}/gi,
    (_, args) => {
      const parts = String(args)
        .split('|')
        .map((part) => part.trim())
        .filter(
          (part) =>
            part &&
            !part.includes('=') &&
            !/^(?:adj|abbr|sp|and|disp|order)=/i.test(part),
        );
      return parts.slice(0, 2).join(' ');
    },
  );
  for (let pass = 0; pass < 4; pass += 1) {
    const next = text.replace(/\{[^{}]*\}/g, '');
    if (next === text) break;
    text = next;
  }

  // Strip file/category markup and unwrap wiki links.
  text = text.replace(/\[\[(?:File|Image|Media|Category):[^[\]]*\]\]/gi, '');
  text = text.replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2');
  text = text.replace(/\[\[([^\]]+)\]\]/g, '$1');
  text = text.replace(/\[(?:https?:)?\/\/[^\s\]]+\s+([^\]]+)\]/gi, '$1');
  text = text.replace(/\[(?:https?:)?\/\/[^\s\]]+\]/gi, '');
  text = text.replace(/https?:\/\/\S+/gi, '');

  // Remove wiki formatting, magic words and HTML tags.
  text = text.replace(/'''|''/g, '');
  text = text.replace(/__[A-Z]+__/g, '');
  text = text.replace(/<[^>]+>/g, ' ');
  text = decodeEntities(text);

  // Remove tricky invisible/zero-width characters and normalize whitespace.
  text = text.replace(/[\u200B-\u200D\uFEFF]/g, '');
  text = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s*#:;]+/, '').replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');

  // Lightly tidy punctuation left behind by templates.
  text = text
    .replace(/[ \t]+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])\1{1,}/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text;
}

function parseSections(wikitext) {
  const lines = String(wikitext ?? '').split(/\r?\n/);
  const sections = [{ title: null, level: 0, lines: [] }];

  for (const line of lines) {
    const match = line.match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
    if (match) {
      sections.push({
        title: match[2].trim(),
        level: match[1].length,
        lines: [],
      });
    } else {
      sections[sections.length - 1].lines.push(line);
    }
  }

  return sections
    .map((section) => {
      const text = cleanWikitext(section.lines.join('\n'));
      const title = section.title;
      const banned = Boolean(
        title && BANNED_SECTION_TITLES.has(title.toLowerCase()),
      );
      return {
        title,
        level: section.level,
        banned,
        text,
      };
    })
    .filter((section) => section.text.length > 0);
}

function countWords(text) {
  return String(text ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function mediaRecordFromPage(fileTitle, wikiKey, page, fetchedAt) {
  const info = page?.imageinfo?.[0] ?? null;
  if (!info) {
    return {
      fileTitle,
      requestedTitle: fileTitle,
      key: normalizeFileKey(fileTitle),
      found: false,
      missing: true,
      searchedOn: [wikiKey],
      fetchedAt,
    };
  }

  const metadata = info.extmetadata ?? {};
  const field = (name) => metadata[name]?.value;
  const textField = (name) => htmlToText(field(name)) || null;
  const categoriesValue = field('Categories');
  const categories =
    typeof categoriesValue === 'string'
      ? categoriesValue
          .split('|')
          .map((value) => value.trim())
          .filter(Boolean)
      : [];

  return {
    fileTitle: page.title || fileTitle,
    requestedTitle: fileTitle,
    key: normalizeFileKey(page.title || fileTitle),
    found: true,
    missing: false,
    sourceWiki: wikiKey,
    resolvedTitle: page.title || fileTitle,
    repository: page.imagerepository ?? null,
    url: stripTracking(info.url),
    descriptionUrl: info.descriptionurl ?? null,
    width: info.width ?? null,
    height: info.height ?? null,
    size: info.size ?? null,
    mime: info.mime ?? null,
    license:
      textField('LicenseShortName') ||
      textField('UsageTerms') ||
      textField('License'),
    licenseCode: field('License') ? String(field('License')) : null,
    licenseUrl: field('LicenseUrl') ? String(field('LicenseUrl')) : null,
    artist: textField('Artist'),
    credit: textField('Credit'),
    attributionRequired: parseBool(field('AttributionRequired')),
    copyrighted: parseBool(field('Copyrighted')),
    restrictions: textField('Restrictions'),
    usageTerms: textField('UsageTerms'),
    description: textField('ImageDescription'),
    objectName: textField('ObjectName'),
    categories,
    extmetadata: metadata,
    searchedOn: [wikiKey],
    fetchedAt,
  };
}

function loadCachedSource(wiki, article) {
  const filePath = sourcePath(wiki, article.id);
  const cached = readJson(filePath);
  if (
    !cached ||
    cached.wiki !== wiki ||
    cached.id !== article.id ||
    cached.requestedTitle !== article[`${wiki}_wiki`] ||
    typeof cached.text !== 'string'
  ) {
    return null;
  }
  return cached;
}

function loadCachedMedia(fileTitle) {
  const cached = readJson(mediaPath(fileTitle));
  if (
    !cached ||
    cached.key !== normalizeFileKey(fileTitle) ||
    typeof cached.found !== 'boolean' ||
    typeof cached.missing !== 'boolean'
  ) {
    return null;
  }
  return cached;
}

async function fetchPageBatch(wiki, items) {
  const query = {
    action: 'query',
    redirects: '1',
    prop: 'pageimages|pageprops|info|revisions',
    piprop: 'original|thumbnail|name',
    inprop: 'url',
    rvslots: 'main',
    rvprop: 'content',
    titles: items.map((item) => item.title).join('|'),
  };
  const data = await apiGet(wiki, query, `pages-${wiki}`);
  const pages = {};
  for (const item of items) {
    pages[item.id] = resolvePage(item.title, data.query);
  }
  return pages;
}

async function fetchExtractBatch(wiki, items) {
  const query = {
    action: 'query',
    redirects: '1',
    prop: 'extracts',
    explaintext: '1',
    exintro: '1',
    exlimit: 'max',
    titles: items.map((item) => item.title).join('|'),
  };
  const data = await apiGet(wiki, query, `extracts-${wiki}`);
  const extracts = {};
  for (const item of items) {
    const page = resolvePage(item.title, data.query);
    extracts[item.id] =
      page && typeof page.extract === 'string' ? page.extract.trim() : '';
  }
  return extracts;
}

async function fetchSourceWiki(wiki, articles, sourceStore) {
  const fresh = [];
  for (const article of articles) {
    const title = article[`${wiki}_wiki`];
    if (!title) continue;
    const cached = loadCachedSource(wiki, article);
    if (cached) {
      sourceStore.set(`${wiki}:${article.id}`, cached);
    } else {
      fresh.push({ id: article.id, title, article });
    }
  }
  if (fresh.length === 0) return;

  const pageRecords = {};
  for (const batch of chunk(fresh, PAGE_BATCH_SIZE)) {
    const pages = await fetchPageBatch(wiki, batch);
    Object.assign(pageRecords, pages);
  }

  const extractRecords = {};
  const toExtract = fresh.filter((item) => {
    const page = pageRecords[item.id];
    return page && !page.missing && page.pageid;
  });
  for (const batch of chunk(toExtract, EXTRACT_BATCH_SIZE)) {
    const extracts = await fetchExtractBatch(wiki, batch);
    Object.assign(extractRecords, extracts);
  }

  for (const item of fresh) {
    const page = pageRecords[item.id];
    const missing = !page || page.missing === true || page.invalid === true;
    const wikitext = missing
      ? ''
      : (page.revisions?.[0]?.slots?.main?.content ??
        page.revisions?.[0]?.content ??
        '');
    const sections = missing ? [] : parseSections(wikitext);
    const safeText = sections
      .filter((section) => !section.banned)
      .map((section) => section.text)
      .join('\n\n')
      .trim();
    const lead = extractRecords[item.id] ?? '';
    const text = safeText || cleanWikitext(wikitext) || lead;

    const leadImageName = page?.pageimage ?? null;
    const leadImage = leadImageName
      ? {
          name: leadImageName,
          fileTitle: canonicalFileTitle(leadImageName),
          original: stripTracking(page?.original?.source) || null,
          thumbnail: stripTracking(page?.thumbnail?.source) || null,
          width: page?.original?.width ?? null,
          height: page?.original?.height ?? null,
        }
      : null;

    const record = {
      id: item.article.id,
      wiki,
      requestedTitle: item.title,
      resolvedTitle: page?.title ?? item.title,
      pageId: missing ? null : (page.pageid ?? null),
      missing,
      url: missing ? null : (page.fullurl ?? null),
      lead,
      text,
      sections,
      wordCount: countWords(text),
      wikitext,
      leadImage,
      pageImage: page?.pageimage ?? null,
      fetchedAt: new Date().toISOString(),
    };

    writeJson(sourcePath(wiki, item.article.id), record);
    sourceStore.set(`${wiki}:${item.article.id}`, record);
  }
}

const PLAIN_TEXT_EXCLUDED_SECTIONS = new Set([
  'references',
  'see also',
  'external links',
  'notes',
  'further reading',
  'bibliography',
]);

function stripWikitextResidue(input) {
  let value = String(input ?? '');

  value = value.replace(/<!--[\s\S]*?-->/g, '');
  value = value.replace(/<ref\b[^>]*\/>/gi, '');
  value = value.replace(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, '');
  value = value.replace(/<references\b[^>]*\/>/gi, '');
  value = value.replace(/<references\b[^>]*>[\s\S]*?<\/references>/gi, '');

  // Drop leaked tables line by line (and table-only markup rows).
  const keptLines = [];
  let inTable = false;
  for (const rawLine of value.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('{|')) {
      inTable = true;
      continue;
    }
    if (inTable) {
      if (line.startsWith('|}')) inTable = false;
      continue;
    }
    if (line.startsWith('|}') || line.startsWith('|-')) continue;
    keptLines.push(rawLine);
  }
  value = keptLines.join('\n');

  // Remove nested templates and any leftover braces.
  for (let pass = 0; pass < 25; pass += 1) {
    const next = value.replace(/\{\{[^{}]*\}\}/g, '');
    if (next === value) break;
    value = next;
  }
  value = value.replace(/\{\{|\}\}/g, '');

  // Unwrap wiki links; drop File/Image/Media/Category links.
  for (let pass = 0; pass < 10; pass += 1) {
    const next = value.replace(/\[\[([^[\]]*)\]\]/g, (_, inner) => {
      const parts = String(inner).split('|');
      const target = parts[0].trim();
      if (/^(?:File|Image|Media|Category)\s*:/i.test(target)) return '';
      const label = parts.length > 1 ? parts.slice(1).join('|') : target;
      return label.trim();
    });
    if (next === value) break;
    value = next;
  }
  value = value.replace(/\[\[|\]\]/g, '');

  // Unwrap heading markers and remove leaked image-caption option tokens.
  value = value.replace(/^\s*=+\s*(.*?)\s*=+\s*$/gm, '$1');
  value = value.replace(
    /^(?:(?:left|right|center|thumb|thumbnail|frameless|border|upright|[0-9]+px|alt=[^|\n]*)\|)+\s*/gm,
    '',
  );

  // Remove HTML, external links and wiki quote markup.
  value = value.replace(/<[^>]+>/g, ' ');
  value = value.replace(/\[(?:https?:)?\/\/[^\s\]]+\s+([^\]]+)\]/gi, '$1');
  value = value.replace(/\[(?:https?:)?\/\/[^\s\]]+\]/gi, '');
  value = value.replace(/https?:\/\/\S+/gi, '');
  value = value.replace(/'''|''/g, '');
  value = decodeEntities(value);
  value = value.replace(/[\u200B-\u200D\uFEFF]/g, '');
  value = value.replace(/[ \t]+/g, ' ');
  value = value.replace(/\n\s*\n\s*\n+/g, '\n\n');
  return value.trim();
}

function plainTextFromRecord(record) {
  if (!record || record.missing) return '';
  const sections = Array.isArray(record.sections) ? record.sections : [];
  if (sections.length > 0) {
    const kept = sections
      .filter((section) => {
        if (section.banned) return false;
        const title = String(section.title ?? '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLowerCase();
        return !PLAIN_TEXT_EXCLUDED_SECTIONS.has(title);
      })
      .map((section) => String(section.text ?? '').trim())
      .filter(Boolean);
    if (kept.length > 0) return stripWikitextResidue(kept.join('\n\n'));
  }
  return stripWikitextResidue(typeof record.text === 'string' ? record.text : '');
}

function truncateUtf8(text, maxBytes) {
  if (maxBytes <= 0) return '';
  const value = String(text ?? '');
  if (Buffer.byteLength(value, 'utf8') <= maxBytes) return value;
  let lo = 0;
  let hi = value.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (Buffer.byteLength(value.slice(0, mid), 'utf8') <= maxBytes) lo = mid;
    else hi = mid - 1;
  }
  let clipped = value.slice(0, lo);
  const breakAt = Math.max(
    clipped.lastIndexOf('\n\n'),
    clipped.lastIndexOf('. '),
  );
  if (breakAt > clipped.length * 0.6) clipped = clipped.slice(0, breakAt + 1);
  return clipped.trimEnd();
}

function writePlainSource(article, sourceStore) {
  const simpleText = plainTextFromRecord(sourceStore.get(`simple:${article.id}`));
  const englishText = plainTextFromRecord(sourceStore.get(`en:${article.id}`));
  const simpleHeader = '## Simple\n';
  const englishHeader = '\n\n## English\n';
  const fixedBytes =
    Buffer.byteLength(simpleHeader + englishHeader, 'utf8') + 1;
  const budget = Math.max(0, MAX_PLAIN_SOURCE_BYTES - fixedBytes);
  const simpleBytes = Buffer.byteLength(simpleText, 'utf8');
  const simpleBudget = simpleText
    ? Math.min(simpleBytes, Math.floor(budget / 2))
    : 0;
  const simpleOut = truncateUtf8(simpleText, simpleBudget);
  const usedSimple = Buffer.byteLength(simpleOut, 'utf8');
  const englishOut = truncateUtf8(englishText, budget - usedSimple);
  const content = `${simpleHeader}${simpleOut}${englishHeader}${englishOut}\n`;
  fs.writeFileSync(
    path.join(PLAIN_SOURCE_DIR, `${article.id}.txt`),
    content,
    'utf8',
  );
}

async function fetchMediaFromWiki(wikiKey, entries) {
  const query = {
    action: 'query',
    redirects: '1',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|size|mime',
    iilimit: '1',
    titles: entries.map((entry) => entry.fileTitle).join('|'),
  };
  const data = await apiGet(wikiKey, query, `media-${wikiKey}`);
  const records = new Map();
  for (const entry of entries) {
    const page = resolvePage(entry.fileTitle, data.query);
    records.set(
      entry.key,
      mediaRecordFromPage(
        entry.fileTitle,
        wikiKey,
        page,
        new Date().toISOString(),
      ),
    );
  }
  return records;
}

async function fetchMediaAll(mediaStore, wanted) {
  const pending = new Map();
  for (const item of wanted) {
    if (!item.fileTitle) continue;
    const cached = loadCachedMedia(item.fileTitle);
    if (cached) {
      mediaStore.set(item.key, cached);
    } else if (!pending.has(item.key)) {
      pending.set(item.key, {
        key: item.key,
        fileTitle: item.fileTitle,
        fallbackWikis: new Set(item.fallbackWikis),
      });
    } else {
      for (const wiki of item.fallbackWikis) {
        pending.get(item.key).fallbackWikis.add(wiki);
      }
    }
  }

  if (pending.size === 0) return;

  const resolved = new Map();
  const entries = [...pending.values()];

  // Commons is the primary source for lead-image license metadata.
  for (const batch of chunk(entries, PAGE_BATCH_SIZE)) {
    const records = await fetchMediaFromWiki('commons', batch);
    for (const entry of batch) {
      const record = records.get(entry.key);
      if (record && record.found) {
        record.searchedOn = ['commons'];
        resolved.set(entry.key, record);
      }
    }
  }

  // Files hosted on en/simple Wikipedia (not Commons) fall back to that wiki.
  const fallbackGroups = new Map();
  for (const entry of entries) {
    if (resolved.has(entry.key)) continue;
    for (const wiki of entry.fallbackWikis) {
      if (!fallbackGroups.has(wiki)) fallbackGroups.set(wiki, []);
      fallbackGroups.get(wiki).push(entry);
    }
  }
  for (const [wiki, fallbackEntries] of fallbackGroups) {
    for (const batch of chunk(fallbackEntries, PAGE_BATCH_SIZE)) {
      const records = await fetchMediaFromWiki(wiki, batch);
      for (const entry of batch) {
        if (resolved.has(entry.key)) continue;
        const record = records.get(entry.key);
        if (record && record.found) {
          record.searchedOn = ['commons', wiki];
          resolved.set(entry.key, record);
        }
      }
    }
  }

  // Save a negative cache record when no wiki had the file, so reruns stay offline.
  for (const entry of entries) {
    let record = resolved.get(entry.key);
    if (!record) {
      record = {
        fileTitle: entry.fileTitle,
        requestedTitle: entry.fileTitle,
        key: entry.key,
        found: false,
        missing: true,
        searchedOn: ['commons', ...entry.fallbackWikis],
        fetchedAt: new Date().toISOString(),
      };
    }
    writeJson(mediaPath(entry.fileTitle), record);
    mediaStore.set(entry.key, record);
  }
}

async function main() {
  const manifest = readJson(MANIFEST_PATH);
  const articles = manifest?.starter_articles;
  if (!Array.isArray(articles) || articles.length === 0) {
    throw new Error(`No starter_articles found in ${MANIFEST_PATH}`);
  }

  ensureDir(SOURCE_DIR);
  ensureDir(MEDIA_DIR);
  ensureDir(RAW_DIR);

  const sourceStore = new Map();
  await fetchSourceWiki('en', articles, sourceStore);
  await fetchSourceWiki('simple', articles, sourceStore);

  ensureDir(PLAIN_SOURCE_DIR);
  for (const article of articles) writePlainSource(article, sourceStore);

  const wantedMedia = [];
  const wantedByKey = new Map();
  for (const article of articles) {
    for (const wiki of ['en', 'simple']) {
      const record = sourceStore.get(`${wiki}:${article.id}`);
      const image = record?.leadImage;
      if (!image?.fileTitle) continue;
      const key = normalizeFileKey(image.fileTitle);
      if (!wantedByKey.has(key)) {
        const item = {
          key,
          fileTitle: image.fileTitle,
          fallbackWikis: new Set([wiki]),
        };
        wantedByKey.set(key, item);
        wantedMedia.push(item);
      } else {
        wantedByKey.get(key).fallbackWikis.add(wiki);
      }
    }
  }

  const mediaStore = new Map();
  await fetchMediaAll(mediaStore, wantedMedia);

  const shortPages = [];
  const missingPages = [];
  const wikiCounts = { en: 0, simple: 0 };
  for (const article of articles) {
    for (const wiki of ['en', 'simple']) {
      const title = article[`${wiki}_wiki`];
      if (!title) continue;
      const record = sourceStore.get(`${wiki}:${article.id}`);
      if (!record) continue;
      wikiCounts[wiki] += 1;
      if (record.missing) {
        missingPages.push({ id: article.id, wiki, title });
        shortPages.push({ id: article.id, wiki, title, words: 0 });
      } else if (record.wordCount < 300) {
        shortPages.push({
          id: article.id,
          wiki,
          title,
          words: record.wordCount,
        });
      }
    }
  }

  const foundMedia = [...mediaStore.values()].filter((item) => item.found);
  const missingMedia = [...mediaStore.values()].filter((item) => !item.found);

  console.log('WonderBook starter source cache');
  console.log(
    `Sources: ${wikiCounts.en} English, ${wikiCounts.simple} Simple = ${
      wikiCounts.en + wikiCounts.simple
    } pages cached in .content-cache/sources/`,
  );
  console.log(
    `Plain text sources: ${articles.length} files in content/sources/`,
  );
  console.log(
    `Lead images: ${foundMedia.length} with license metadata, ${missingMedia.length} missing (in .content-cache/media/)`,
  );
  console.log(
    `This run: ${apiRequestCount} API requests, ${rawSaveCount} raw responses saved in .content-cache/raw/`,
  );
  if (OFFLINE) console.log('Offline mode: all needed pages came from cache.');

  if (shortPages.length > 0) {
    console.log(`\nShort pages under 300 words (${shortPages.length}):`);
    for (const item of shortPages) {
      const note = item.words === 0 ? 'missing page' : `${item.words} words`;
      console.log(`- ${item.id} [${item.wiki}] "${item.title}": ${note}`);
    }
  } else {
    console.log('\nShort pages under 300 words: none');
  }

  if (missingPages.length > 0) {
    console.log(`\nMissing pages (${missingPages.length}):`);
    for (const item of missingPages) {
      console.log(`- ${item.id} [${item.wiki}] "${item.title}"`);
    }
  }
}

export {
  apiGet,
  chunk,
  cleanWikitext,
  htmlToText,
  parseSections,
  plainTextFromRecord,
  resolvePage,
  truncateUtf8,
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`fetch-starter-sources failed: ${error.message}`);
    process.exitCode = 1;
  });
}
