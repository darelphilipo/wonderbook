#!/usr/bin/env node
/**
 * Adds photo choices from outside Wikimedia to content/photo-lists:
 *   NASA       public domain photos, for topics with `nasa` search words
 *   Openverse  Flickr and museum photos with a free license, for topics with
 *              `openverse` search words. It allows 10 searches a day without
 *              an account, so only topics short on photos have them.
 *
 *   node scripts/download-more-photos.mjs
 *
 * Needs only Node, so it runs in Termux. One request at a time, each topic is
 * saved as soon as it is ready, and running it again carries on. The photo
 * picker reads the lists and applies every license and safety rule.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isOnTopic, topicStems } from './saved-photos.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OPENVERSE = 'https://api.openverse.org/v1/images/';
const NASA = 'https://images-api.nasa.gov/search';
const USER_AGENT =
  'WonderBookContentFetcher/1.0 (https://github.com/darelphilipo/wonderbook)';
const GAP_MS = Number(process.env.WONDERBOOK_FETCH_GAP_MS ?? 1500);
const WAITS_MS = GAP_MS ? [30_000, 60_000] : [0, 0];
const MAX_PER_SITE = 12;
const MIN_WIDTH = 1000;
const MIN_HEIGHT = 500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let nextAt = 0;

/** The site wants a long break: its searches for today are used up. */
class DayLimit extends Error {
  constructor(ms) {
    super(`used up for today, try again in ${Math.ceil(ms / 3_600_000)} hours`);
  }
}

async function getJson(url, log) {
  for (let attempt = 0; ; attempt += 1) {
    await sleep(Math.max(0, nextAt - Date.now()));
    nextAt = Date.now() + GAP_MS;
    let reason;
    let wait = WAITS_MS[attempt];
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      });
      if (response.ok) return await response.json();
      reason = `${new URL(url).host} answered ${response.status}`;
      if (response.status !== 429 && response.status < 500) throw new Error(reason);
      const asked = Number(response.headers.get('retry-after')) * 1000;
      if (asked > 120_000) throw new DayLimit(asked);
      if (asked > 0 && wait !== undefined) wait = Math.max(wait, asked);
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      reason = `network error: ${error.message}`;
    }
    if (wait === undefined) throw new Error(reason);
    log(`${reason}, waiting ${wait / 1000}s`);
    await sleep(wait);
  }
}

/** The same shape as a Wikimedia photo, so the picker needs no second path. */
const plain = (value) =>
  String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);

function photo({ title, site, id, url, page, width, height, mime, meta }) {
  const clean = String(title ?? '')
    .replace(/\u2014/g, '-')
    .replace(/[\\/:*?"<>|\s]+/g, ' ')
    .trim()
    .slice(0, 120);
  const extmetadata = {};
  for (const [name, value] of Object.entries(meta)) {
    if (value) extmetadata[name] = { value: plain(value) };
  }
  return {
    // The id keeps two photos with the same name apart.
    title: `File:${clean || 'Untitled'} (${site} ${id})`,
    imageinfo: [
      { url, thumburl: url, descriptionurl: page, width, height, mime, extmetadata },
    ],
  };
}

const LICENSE_NAMES = { by: 'CC BY', 'by-sa': 'CC BY-SA' };

export function openversePhotos(results) {
  return results.flatMap((item) => {
    const license =
      item.license === 'cc0'
        ? 'CC0'
        : LICENSE_NAMES[item.license] &&
          item.license_version &&
          `${LICENSE_NAMES[item.license]} ${item.license_version}`;
    if (!license || !item.creator || item.mature) return [];
    if (!/^https:\/\//.test(item.url ?? '')) return [];
    if (!/^https?:\/\//.test(item.foreign_landing_url ?? '')) return [];
    if (!(item.width >= MIN_WIDTH && item.height >= MIN_HEIGHT)) return [];
    const type = item.filetype ?? /\.(\w+)(?:\?|$)/.exec(item.url)?.[1] ?? 'jpg';
    const mime = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg' }[
      type.toLowerCase()
    ];
    if (!mime) return [];
    const site = item.source === 'flickr' ? 'Flickr' : item.source;
    return [
      photo({
        title: item.title,
        site,
        id: String(item.id).slice(0, 8),
        url: item.url,
        page: item.foreign_landing_url,
        width: item.width,
        height: item.height,
        mime,
        meta: {
          LicenseShortName: license,
          LicenseUrl: item.license_url,
          Artist: item.creator,
          Credit: `${site}, found with Openverse`,
          Categories: (item.tags ?? []).map((tag) => tag.name).join('|'),
        },
      }),
    ];
  });
}

/** Partners and companies keep the rights to photos NASA only shows. */
const NOT_NASA =
  /\b(ESA|JAXA|CSA|ESO|Roscosmos|SpaceX|Space Exploration Technologies|Rocket Lab|Boeing|Blue Origin|Northrop|Lockheed|Orbital ATK|Orbital Sciences|United Launch Alliance|ULA|Sierra Space|Axiom|Virgin|DigitalGlobe|Maxar|Planet Labs|Getty|Associated Press|Reuters|Yui|Wakata|Noguchi|Hoshide|Furukawa|Onishi|Kanai|Pesquet|Gerst|Cristoforetti|Peake|Mogensen|Parmitano|Maurer|Nespoli|Hadfield|Saint-Jacques)\b/i;

export function nasaPhotos(items) {
  const shots = new Map();
  return items.flatMap((item) => {
    const data = item.data?.[0] ?? {};
    // Photos by other people carry a copyright note, so they are not free.
    if (!data.nasa_id || /copyright|©|\(c\)/i.test(JSON.stringify(data))) return [];
    if (NOT_NASA.test(JSON.stringify(data))) return [];
    const maker = data.photographer ?? data.secondary_creator;
    const link = (item.links ?? [])
      .filter((one) => /\.(jpe?g|png)$/i.test(one.href ?? ''))
      .filter((one) => one.width >= MIN_WIDTH && one.height >= MIN_HEIGHT)
      .sort((a, b) => a.width - b.width)[0];
    if (!link) return [];
    // One launch can fill a whole page of results, so take two of each.
    const same = shots.get(data.title) ?? 0;
    shots.set(data.title, same + 1);
    if (same >= 2) return [];
    return [
      photo({
        title: data.title,
        site: 'NASA',
        id: data.nasa_id,
        url: encodeURI(decodeURI(link.href)).replace(/^http:/, 'https:'),
        page: `https://images.nasa.gov/details/${encodeURIComponent(data.nasa_id)}`,
        width: link.width,
        height: link.height,
        mime: /\.png$/i.test(link.href) ? 'image/png' : 'image/jpeg',
        meta: {
          LicenseShortName: 'Public domain',
          Artist: /^NASA/.test(maker ?? '') ? maker : ['NASA', maker].filter(Boolean).join(' / '),
          ImageDescription: data.description,
          Categories: (data.keywords ?? []).join('|'),
        },
      }),
    ];
  });
}

async function searchOpenverse(words, log) {
  const url = new URL(OPENVERSE);
  url.search = new URLSearchParams({
    q: words,
    license: 'cc0,by,by-sa',
    excluded_source: 'wikimedia',
    aspect_ratio: 'wide',
    page_size: '20',
  });
  return openversePhotos((await getJson(url, log)).results ?? []);
}

async function searchNasa(words, log) {
  const url = new URL(NASA);
  url.search = new URLSearchParams({ q: words, media_type: 'image', page_size: '40' });
  return nasaPhotos((await getJson(url, log)).collection?.items ?? []);
}

export async function downloadMore({ root = ROOT, log = console.log } = {}) {
  const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
  const { topics } = read(path.join(root, 'content', 'expansion-topics.json'));
  const listFile = (id) => path.join(root, 'content', 'photo-lists', `${id}.json`);
  const sites = [
    { name: 'nasa', label: 'NASA', search: searchNasa },
    { name: 'openverse', label: 'Openverse', search: searchOpenverse },
  ];
  const left = {};
  for (const { name, label, search } of sites) {
    const todo = topics.filter(
      (topic) =>
        topic[name] &&
        fs.existsSync(listFile(topic.id)) &&
        !read(listFile(topic.id)).more?.[name],
    );
    left[name] = todo.length;
    log(`${label}: ${todo.length} topics to go.`);
    for (const topic of todo) {
      let found;
      try {
        found = await search(topic[name], log);
      } catch (error) {
        if (!(error instanceof DayLimit)) throw error;
        log(`${label}: ${error.message}. ${left[name]} topics are left.`);
        break;
      }
      const stems = topicStems(topic);
      const list = read(listFile(topic.id));
      const pages = (list.searches[topic.media_query] ??= []);
      const seen = new Set(pages.map((page) => page.title));
      const fresh = found
        // Openverse words are chosen by hand for one topic, so they fit it.
        .map((page) => (name === 'openverse' ? { ...page, fits: true } : page))
        .filter((page) => !seen.has(page.title) && isOnTopic(page, stems))
        .slice(0, MAX_PER_SITE);
      pages.push(...fresh);
      list.more = { ...list.more, [name]: true };
      fs.writeFileSync(`${listFile(topic.id)}.part`, `${JSON.stringify(list)}\n`);
      fs.renameSync(`${listFile(topic.id)}.part`, listFile(topic.id));
      left[name] -= 1;
      log(`  ${topic.id}: ${fresh.length} new photos`);
    }
  }
  return left;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  downloadMore().catch((error) => {
    console.error(`\nStopped: ${error.message}`);
    console.error('Everything so far is saved. Run the same command again to carry on.');
    process.exitCode = 1;
  });
}
