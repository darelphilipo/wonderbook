#!/usr/bin/env node
/**
 * One-time download for the four new packs: the page text and a list of photo
 * choices for every topic in content/expansion-topics.json.
 *
 *   node scripts/download-pack-content.mjs
 *
 * Needs only Node, so it also runs in Termux on a phone, with no npm install.
 * Photos come from hand-picked Commons categories and the topic's own
 * Wikipedia pages first, and from the photo
 * search only when those have too few, because that search is often too busy.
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
import { isOnTopic, topicStems } from './saved-photos.mjs';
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
const FILES_PER_REQUEST = 50;
const MAX_FILES_PER_TOPIC = 100;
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

/** The photos editors already chose for these pages. Needs no search. */
async function pagePhotos(titles) {
  const names = new Map(titles.map((title) => [title, []]));
  let more = {};
  for (let turn = 0; turn < 10 && more; turn += 1) {
    const data = await apiGet(
      'en',
      {
        action: 'query',
        redirects: '1',
        prop: 'images',
        imlimit: '500',
        titles: titles.join('|'),
        ...more,
      },
      'pack-page-files',
    );
    for (const title of titles) {
      for (const image of resolvePage(title, data.query)?.images ?? []) {
        if (/\.(jpe?g|png|webp)$/i.test(image.title)) {
          names.get(title).push(image.title);
        }
      }
    }
    more = data.continue ?? null;
  }
  // Take turns between pages, so the first page cannot fill the whole list.
  const lists = [...names.values()];
  const longest = Math.max(...lists.map((list) => list.length));
  const files = new Set();
  for (let n = 0; n < longest; n += 1) {
    for (const list of lists) if (list[n]) files.add(list[n]);
  }
  const pages = [];
  for (const batch of chunk([...files].slice(0, MAX_FILES_PER_TOPIC), FILES_PER_REQUEST)) {
    const data = await apiGet(
      'commons',
      {
        action: 'query',
        prop: 'imageinfo',
        iiprop: 'url|extmetadata|size|mime',
        iiurlwidth: PHOTO_WIDTH,
        titles: batch.join('|'),
      },
      'pack-photos',
    );
    pages.push(...(data?.query?.pages ?? []).filter((page) => !page.missing));
  }
  return slimPhotos(pages).map((page, index) => ({ ...page, index: index + 1 }));
}

/** Photos from Commons categories named in expansion-topics.json. No search. */
async function categoryPhotos(names, problems) {
  const pages = [];
  for (const name of names) {
    const data = await apiGet(
      'commons',
      {
        action: 'query',
        generator: 'categorymembers',
        gcmtitle: `Category:${name}`,
        gcmtype: 'file',
        gcmlimit: String(FILES_PER_REQUEST),
        prop: 'imageinfo',
        iiprop: 'url|extmetadata|size|mime',
        iiurlwidth: PHOTO_WIDTH,
      },
      'pack-category',
    );
    const found = slimPhotos(data?.query?.pages ?? []);
    if (found.length === 0) problems.push(`no usable photos in "Category:${name}"`);
    pages.push(...found);
  }
  return pages.map((page) => ({ ...page, fits: true }));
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

  const fitting = (topic, photos) => {
    const stems = topicStems(topic);
    return photos.filter((page) => isOnTopic(page, stems)).length;
  };
  /** Few fitting photos, and the search has not been tried yet. */
  const isThin = (topic) => {
    const saved = JSON.parse(fs.readFileSync(photoFile(topic.id), 'utf8'));
    const photos = Object.values(saved.searches).flat();
    if (saved.searched) return false;
    if (topic.commons && !saved.categories) return true;
    return fitting(topic, photos) < FEW_PHOTOS;
  };
  const needPhotos = topics.filter(
    (topic) => !fs.existsSync(photoFile(topic.id)) || isThin(topic),
  );
  log(`Photo lists: ${topics.length - needPhotos.length} saved, ${needPhotos.length} to go.`);
  let searchIsBusy = false;
  for (const [index, topic] of needPhotos.entries()) {
    const seen = new Set();
    const photos = [
      ...(await categoryPhotos(topic.commons ?? [], problems)),
      ...(await pagePhotos(topic.en_wiki)),
    ].filter((page) => !seen.has(page.title) && seen.add(page.title));
    const few = fitting(topic, photos) < FEW_PHOTOS;
    let searched = false;
    if (few && !searchIsBusy) {
      try {
        const found = await searchPhotos(topic.media_query);
        photos.push(...found.filter((page) => !seen.has(page.title)));
        searched = true;
      } catch (error) {
        if (!/too-busy/.test(error.message)) throw error;
        searchIsBusy = true;
        log('Photo search is busy, so it is skipped for now.');
      }
    }
    if (few && !searched) {
      problems.push(`${topic.id}: only ${fitting(topic, photos)} fitting photos, needs the search`);
    }
    if (photos.length > 0) {
      write(
        photoFile(topic.id),
        `${JSON.stringify({ id: topic.id, categories: Boolean(topic.commons), searched, searches: { [topic.media_query]: photos } })}\n`,
      );
    }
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
