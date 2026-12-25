#!/usr/bin/env node
/**
 * One-time download for the four new packs: the page text and a list of photo
 * choices for every topic in content/expansion-topics.json.
 *
 *   node scripts/download-pack-content.mjs
 *
 * Needs only Node, so it also runs in Termux on a phone, with no npm install.
 * It asks for many pages in one request, sends one request at a time, saves
 * each topic as soon as it is ready and skips what is already saved, so after
 * a lost connection the same command carries on where it stopped.
 *
 *   content/sources/<id>.txt       plain text the stories are checked against
 *   content/photo-lists/<id>.json  photo choices, read by pick-starter-photos
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  apiGet,
  chunk,
  cleanWikitext,
  htmlToText,
  parseSections,
  plainTextFromRecord,
  resolvePage,
  truncateUtf8,
} from './fetch-starter-sources.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIKIS = ['simple', 'en'];
/** Few enough long pages that Wikipedia never cuts the answer short. */
const PAGES_PER_REQUEST = 10;
const MAX_SOURCE_BYTES = 80 * 1024;
const MIN_WORDS = 300;
const PHOTOS_PER_SEARCH = 40;
const MIN_PHOTO_WIDTH = 1000;
const FEW_PHOTOS = 8;
/** One of Wikimedia's standard sizes, so the picture is ready to send. */
const PHOTO_WIDTH = '1920';
const META_FIELDS = [
  'LicenseShortName',
  'LicenseUrl',
  'UsageTerms',
  'Artist',
  'Credit',
  'Restrictions',
  'ImageDescription',
  'Categories',
];

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // A rename is all or nothing, so a stopped run never leaves half a file.
  fs.writeFileSync(`${file}.part`, text, 'utf8');
  fs.renameSync(`${file}.part`, file);
}

function pageText(page) {
  const wikitext = page?.revisions?.[0]?.slots?.main?.content ?? '';
  if (!wikitext) return '';
  return plainTextFromRecord({
    sections: parseSections(wikitext),
    text: cleanWikitext(wikitext),
  });
}

/** Share the room between pages; what a short page leaves goes to the rest. */
export function joinPages(texts, budget) {
  const parts = texts.filter(Boolean);
  const room = new Map();
  let left = budget;
  [...parts]
    .sort((a, b) => Buffer.byteLength(a) - Buffer.byteLength(b))
    .forEach((text, index) => {
      const share = Math.floor(left / (parts.length - index));
      const out = truncateUtf8(text, Math.max(0, share - 2));
      room.set(text, out);
      left -= Buffer.byteLength(out) + 2;
    });
  return parts.map((text) => room.get(text)).join('\n\n');
}

async function fetchPages(wiki, titles, problems) {
  const texts = new Map();
  const ask = async (batch) => {
    const data = await apiGet(
      wiki,
      {
        action: 'query',
        redirects: '1',
        prop: 'pageprops|revisions',
        ppprop: 'disambiguation',
        rvslots: 'main',
        rvprop: 'content',
        titles: batch.join('|'),
      },
      `pack-${wiki}`,
    );
    const cut = [];
    for (const title of batch) {
      const page = resolvePage(title, data.query);
      if (!page || page.missing || page.invalid) {
        problems.push(`${wiki}: no page called "${title}"`);
        texts.set(title, '');
      } else if (page.pageprops && 'disambiguation' in page.pageprops) {
        problems.push(`${wiki}: "${title}" is a list of meanings, not a page`);
        texts.set(title, '');
      } else if (!page.revisions && batch.length > 1) {
        cut.push(title);
      } else {
        texts.set(title, pageText(page));
      }
    }
    for (const title of cut) await ask([title]);
  };
  for (const batch of chunk(titles, PAGES_PER_REQUEST)) await ask(batch);
  return texts;
}

const BAD_LICENSE = /\b(nc|nd)\b|non-?commercial|no.?deriv|fair use|all rights reserved/i;

/** Keep only photos that could pass, and only the fields the picker reads. */
export function slimPhotos(pages) {
  return pages.flatMap((page) => {
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata ?? {};
    const license = htmlToText(
      meta.LicenseShortName?.value ?? meta.UsageTerms?.value,
    );
    if (!info || !license || BAD_LICENSE.test(license)) return [];
    if (!/^image\/(jpeg|png|webp)$/.test(info.mime ?? '')) return [];
    if ((info.width ?? 0) < MIN_PHOTO_WIDTH) return [];
    const extmetadata = {};
    for (const name of META_FIELDS) {
      const value = htmlToText(meta[name]?.value).slice(0, 600);
      if (value) extmetadata[name] = { value };
    }
    const { url, thumburl, descriptionurl, width, height, mime } = info;
    return [
      {
        title: page.title,
        index: page.index,
        imageinfo: [
          { url, thumburl, descriptionurl, width, height, mime, extmetadata },
        ],
      },
    ];
  });
}

async function searchPhotos(query) {
  const data = await apiGet(
    'commons',
    {
      action: 'query',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: `${query} filetype:bitmap`,
      gsrlimit: String(PHOTOS_PER_SEARCH),
      prop: 'imageinfo',
      iiprop: 'url|extmetadata|size|mime',
      iiurlwidth: PHOTO_WIDTH,
    },
    'pack-photos',
  );
  const pages = [...(data?.query?.pages ?? [])];
  pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return slimPhotos(pages);
}

export async function downloadPack({ root = ROOT, log = console.log } = {}) {
  const { topics } = JSON.parse(
    fs.readFileSync(path.join(root, 'content', 'expansion-topics.json'), 'utf8'),
  );
  const sourceFile = (id) => path.join(root, 'content', 'sources', `${id}.txt`);
  const photoFile = (id) =>
    path.join(root, 'content', 'photo-lists', `${id}.json`);
  const problems = [];

  const needText = topics.filter((topic) => !fs.existsSync(sourceFile(topic.id)));
  log(`Text: ${topics.length - needText.length} topics saved, ${needText.length} to go.`);
  let done = 0;
  for (const group of chunk(needText, PAGES_PER_REQUEST)) {
    const found = {};
    for (const wiki of WIKIS) {
      const titles = [...new Set(group.flatMap((topic) => topic[`${wiki}_wiki`]))];
      found[wiki] = await fetchPages(wiki, titles, problems);
    }
    for (const topic of group) {
      const texts = (wiki) =>
        topic[`${wiki}_wiki`].map((title) => found[wiki].get(title));
      const simple = joinPages(texts('simple'), MAX_SOURCE_BYTES / 2 - 64);
      const english = joinPages(
        texts('en'),
        MAX_SOURCE_BYTES - 64 - Buffer.byteLength(simple),
      );
      const words = `${simple} ${english}`.split(/\s+/).filter(Boolean).length;
      if (words < MIN_WORDS) {
        problems.push(`${topic.id}: only ${words} words, not saved`);
        continue;
      }
      write(sourceFile(topic.id), `## Simple\n${simple}\n\n## English\n${english}\n`);
    }
    done += group.length;
    log(`Text ${done} of ${needText.length}`);
  }

  const needPhotos = topics.filter((topic) => !fs.existsSync(photoFile(topic.id)));
  log(`Photo lists: ${topics.length - needPhotos.length} saved, ${needPhotos.length} to go.`);
  for (const [index, topic] of needPhotos.entries()) {
    const searches = {};
    let count = 0;
    for (const query of new Set([topic.media_query, topic.en_wiki[0]])) {
      if (count >= FEW_PHOTOS) break;
      searches[query] = await searchPhotos(query);
      count += searches[query].length;
    }
    if (count === 0) {
      problems.push(`${topic.id}: no usable photos for "${topic.media_query}"`);
      continue;
    }
    write(photoFile(topic.id), `${JSON.stringify({ id: topic.id, searches })}\n`);
    if ((index + 1) % 10 === 0 || index + 1 === needPhotos.length) {
      log(`Photo lists ${index + 1} of ${needPhotos.length}`);
    }
  }

  const ready = topics.filter(
    (topic) =>
      fs.existsSync(sourceFile(topic.id)) && fs.existsSync(photoFile(topic.id)),
  ).length;
  log(`\n${ready} of ${topics.length} topics are ready.`);
  if (problems.length > 0) {
    log(`${problems.length} things to look at:`);
    for (const problem of problems) log(`  ${problem}`);
  }
  return { ready, total: topics.length, problems };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  downloadPack().catch((error) => {
    console.error(`\nStopped: ${error.message}`);
    console.error('Everything so far is saved. Run the same command again to carry on.');
    process.exitCode = 1;
  });
}
