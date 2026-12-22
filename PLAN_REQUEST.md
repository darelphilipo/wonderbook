# PLAN REQUEST — T-SCALE2b

> **Why Autopilot Paused:** Task explicitly requires Complexity Gate planning: load story text on demand (index.json only in main bundle), add build-time search index, and update reader/quiz/fact card/Keep exploring plus tests across many core files.
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo Kids look (`#FFFDF7`).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + `Parents' Corner` lock; Kid Mode shows shipped tabs.
- **Monetization:** Free Starter + bundled Packs + Lifetime Pass via Play Billing `>= 8.0`; buys/restores/reviews behind Parent Gate.
- **Copy & Media:** US kid English, zero em dashes in Kid Mode; photos/audio only CC0/PD/CC BY/CC BY-SA; no NC/ND or AI media.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); local Atkinson Hyperlegible + `@phosphor-icons/react`.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy bridge; 16 KB aligned), haptics `8.0.2`, app `8.1.2`.
- **Audio & Mascot:** `sound.ts` preloads 9 MP3 earcons (60ms throttle); 56px `.sound-toggle`; `RexMascot.tsx` plays `rex-pop`.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, allowBackup=false; checked by `npm run verify:android`.
- **Testing:** Playwright `phone`/`tablet`/`tablet-wide`; `reloadSettled` waits history; smoke each push; full+APK 5th; WCAG AA; `design-rules` guards taps/close X/disabled/one exit.
- **Gates:** `verify:artifacts` `.so` 16 KB + APK/AAB; `audit:lighthouse` Perf/A11y ≥90, CLS <0.1; build runs `madge` + `jscpd` <1%.
- **Budget (T-PERF1):** `size-limit`: JS gzip <= 250 KB, CSS <= 21 KB.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** tokens/theme/shell/setup/explore/reader/notebook/trophies/parents; `--text-*`; 56px controls; reduced motion 0s; token check.
- **Storage Keys (guarded `localStorage`, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays still load.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1`: finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }`, 30s rest persists.
  - `wonderbook.notebook.v1`: migration flag; drawings in IndexedDB (600px, max 60); `wonderbook.cards.v1`: Fact Cards.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: reading log (local 30-day), explored days, screen limit/used, last Explore, today's reads.
- **Kid progress I/O (`src/storage/kidProgress.ts`):** shared `loadIdList`/`saveIdList` + JSON helpers for explore, Trail, welcome and badges.
- **Storage boundary (`src/storage/`):** `notebookDraft.ts` draft I/O; `reset.ts` clears keys + awaits drawings; smoke guards APIs, sizes, no fetch.
- **Overlays & Back (`useOverlayHistory.ts`, `appExit.ts`, `Modal.tsx`):** one Back/layer; trap/Escape/inert; `page` live; badge uses `hasBlockingOverlay()`.
- **Error screens:** `ErrorBoundary` wraps `App` (Rex card) and reader (`resetKey` resets error, Back-aware).
- **Photo Lightbox:** Hero tap opens Back-aware zoom + credit; one pointer path for double-tap/click.
- **Explore split:** `ExploreShelf`, `ExploreTrail.tsx`, `ArticleReader.tsx`, `QuickQuiz.tsx`, `articleText.ts`; 60 stories, 4 shelves, 640px reader.
- **Reader extras:** 3:2 hero ≤45vh; chunk headings; size_it_up skips repeat numbers; 56px weird flip; equal Keep exploring cards, pinned CTA; one Rex.
- **Read Stamp:** green `Read` check keeps card color; sr-only `, read`.
- **Search:** MiniSearch per level (`storySearch.ts`); starts 3+, 1-typo 4+; shelf starts/filters; hides Discovery/Welcome; empty: shelf picks, Surprise Me, Search all.
- **Wonder Trail (`recommend.ts`):** Picked needs a read/heart, skips Discovery, wraps titles, plain 14px reasons; tablet 3 across; restores scroll/card place.
- **Surprise Me:** pool follows shelf (or 2+ favorites); unread unseen first; full cycle; every 4th least-explored shelf.
- **Quick Quiz:** 3 questions; `Your pick` tag; unpicked fade ≥4.5:1; retry; star on pick 3 with Rex + earcon.
- **Notebook:** canvas, autosave, 60 pages, Fact Cards via `FactCardForm.tsx`; page paper; `New page` + `Open`; sheets pin X.
- **Notebook parts:** `notebookCanvas.ts` (draw/fill/thumb), `NotebookTools.tsx` (tool rail); `FieldNotebook.tsx` keeps state.
- **My saves:** Card dates, top-aligned grid, eager stamps, paper viewer.
- **Page pin:** linked pages survive the 60-page trim; deleting a linked drawing warns + clears its card.
- **Fill & Redraw:** `fillRegion` marks visited; one stroke draws on top, full replay only on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` -> *Hand to Kid*; math gate (30s) opens level, text size, Reading Log, Timer, Privacy/Attribution, Reset; `--danger-ink`.
- **Parents' panels:** `ReadingLogPanel`, `ScreenTimePanel`, `CreditsPanel`; `loadAttribution()` caches credits (panels + lightbox).
- **Reading Log & Timer:** `useReadingTime` re-reads day on focus, `forceTimeUp`; Back-aware `TimeUp` shows today's reads/stars; close flush never reopens.
- **Keep exploring (`relatedStories`):** 2 Back-aware cards; each hop adds a Back step (skips last); needs 1 cross-shelf `related_ids` link (validator).
- **Days Old (`DaysOld.tsx`):** local calendar math, 56px steppers, `You are N days old!`, birthday fact, Back-aware; from `All about me`.
- **Progress & Trophies:** `visibleBadges()` 17 at 60; `days.v1`; badge portal z40; seen in `dismissBadge`; stars use bundled ids.
- **Content:** 60 CC BY-SA texts; `content/shipped-ids.json` locks story ids (append only); build runs content+grounding; US spelling+word check; `syllable`.
- **Story files:** `build-story-files.mjs` writes `starter/index.json` + `stories/<id>.json` from `articles.json` before vite build.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-SCALE2b (Load Story Text When Opened):** Do after T-SCALE2a and T-ARCH3b. This touches several files, so it goes through the Complexity Gate (`/plan`) first. Goal: the app imports only `index.json`; `loadStory(id)` in `src/content/` fetches `stories/<id>.json` (local file, still fully offline), caches it, and the reader, quiz, fact card and Keep exploring use it. Opening a story shows the photo, title and hook at once and the rest within the same tap (no spinner a kid notices on a cheap phone). Search keeps working on title, hook, tags, search words and Word to know: build a small search index file at build time and load it on the first search tap. Today's Discovery, Picked for you, badges, stamps and the star chart need only the index. Tests: main JS gzip size drops by at least the story text, every story still opens with its body, quiz and facts, search still finds a story by a Word to know, and Back behaves as before.
- [ ] **T-SCALE3a (Shelf List in One Place):** Do after T-SCALE1. The 4 shelves are hard-coded in `src/content/explore.ts` (shelf list, speed shelves, search aliases) and `src/content/progress.ts` (progress shelves, one expert badge per shelf). Add `src/content/shelves.ts` with one entry per shelf: id, label key, color token, icon, `speed` true or false, search aliases. Make explore.ts and progress.ts read from it, so adding a shelf is one entry plus its `en.json` labels and color token. Refactor only: no visible change, same ids and order. Test: a unit test that feeds the badge and progress builders a shelf list with a fifth test shelf gets one more shelf badge and one more progress row, with no other code change.
- [ ] **T-SCALE3b (Shelf Colors From the Shelf List):** Do after T-SCALE3a. About 38 rules in `src/styles/*.css` style each shelf by name. Give each shelf one color token in `tokens.css` and set `--shelf-color` (and its light tint) on the element from `shelves.ts`, so the CSS has one rule per part instead of one per shelf. Refactor only: colors on screen stay the same. Tests: shelf chips, cards and reader badges keep today's computed colors on phone and tablet.
- [ ] **T-SCALE4a (Badge Goals That Stay Reachable):** Do after T-SCALE3a. With 100+ stories per shelf, `*-expert` (read every story on a shelf) becomes out of reach, against DESIGN_SYSTEM Always Show the Next Step. Change shelf badges to `Read 10 stories on a shelf` (or all of them while a shelf has fewer than 10), generated from `shelves.ts`. Add story-count tiers 100 and 250 that wait until the app ships enough stories (the existing rule). Badges already earned stay earned with their dates. Update badge copy in `en.json` (short kid words, no em dashes). Tests: the 10-story rule, a shelf with 6 stories, earned badges kept after the change, the next-step line for each badge.
- [ ] **T-LEVEL1a (Level Math & Names):** Do after T-SCALE4a. Add `src/content/levels.ts` (plain functions, no React). XP comes only from learning, each counted once per story that still exists: 10 for a story read, 5 for a quiz star, 5 for a longer story read (from the saved read, star and longer story ids). XP needed for a level is `Math.round(15 * (level - 1) ** 1.4)`, capped at Level 100: Level 2 after the first story, Level 10 at 325 XP (about 17 stories), about Level 23 with all 60 stories done, Level 100 at 9,332 XP (about 467 fully done stories). Return the level, XP into this level, XP for the next level and `storiesToNext` (remaining XP divided by 10, rounded up). Ten titles, one per 10 levels, in `src/i18n/en.json`: Curious Cub, Trail Finder, Fact Hunter, Nature Detective, Map Maker, Star Gazer, Wise Owl, Expedition Leader, Grand Discoverer, WonderBook Legend (never `Explorer` or `Scholar`, which are reading level names). The level never goes down: save the highest level reached in `wonderbook.level.v1` (`{ highest, celebrated }`) and show the larger of saved and computed, so removing a story never lowers it. No migration: existing kids get their level from data already saved. Tests: the curve values above, each title band, `storiesToNext`, a seeded 200-step run where XP only grows and the level never drops, and a removed story not lowering the shown level.
- [ ] **T-LEVEL1b (Level Bar in My Trophies):** Do after T-LEVEL1a. Replace the Star Chart in `MyTrophies.tsx` with a level card at the top: a big star medallion with the level number, the title, a bar showing XP into this level, and `3 more stories to Level 12` (one and many forms). When the kid comes back from a story with new XP, the bar fills with a short animation (none with reduced motion). A new level shows the existing badge celebration card once (`Level 12! You are a Trail Finder now.`), then saves `celebrated`; it waits like badges do and never blocks a story. The header star button shows the level number with the label `Level 12` instead of the quiz star count; quiz stars still show per story in the reader and as a My Trophies stat. Remove Star Chart code and copy that nothing else uses. Copy in `src/i18n/en.json`, short kid words, no em dashes. Add the level card to `e2e/design-rules.spec.ts`. Tests on phone and tablet: seeded data shows the right level, title and stories to next; the bar fills after reading a story; a level-up card shows once and Back closes it one level; reduced motion has no bar animation.
- [ ] **T-JOY1 (Small Confetti for Badges & Level Ups):** Do after T-LEVEL1b. In `src/components/BadgeCelebration.tsx` only, add one short `canvas-confetti` burst (ISC, about 4 KB) when a new badge, trophy or level-up card (T-LEVEL1b) is shown: one burst, at most 60 pieces, gone within 2 seconds, colors from the DESIGN_SYSTEM jewel tones, `disableForReducedMotion: true`, and the confetti canvas never blocks taps (`pointe
... [truncated]
```

## File: `scripts/build-story-files.mjs`
```mjs
#!/usr/bin/env node
/**
 * WonderBook story file builder (T-SCALE2a).
 *
 * Reads each pack's `public/packs/<pack>/articles.json` (the single source
 * agents edit) and writes:
 *   - `public/packs/<pack>/index.json`: lightweight index entries, only the
 *     fields listed in INDEX_FIELDS (when present on the source article).
 *   - `public/packs/<pack>/stories/<id>.json`: one file per story with all
 *     remaining fields.
 *
 * Index entry + story file (merged with `{ ...entry, ...story }`) deep-equals
 * the original article from `articles.json`. Generated files are never edited
 * by hand; `npm run build` regenerates them before `vite build`.
 *
 * Usage: node scripts/build-story-files.mjs [--root <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Fields kept in index.json. Everything else goes to stories/<id>.json. */
export const INDEX_FIELDS = [
  'id',
  'category',
  'tier',
  'title',
  'hook',
  'photo',
  'photoAlt',
  'photoFocus',
  'tags',
  'related_ids',
  'search_words',
];

const SAFE_ID_RE = /^[a-z0-9][a-z0-9-]*$/;

function parseRoot() {
  const index = process.argv.indexOf('--root');
  if (index >= 0 && process.argv[index + 1]) {
    return path.resolve(process.argv[index + 1]);
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

/** Normalizes an articles.json payload (array or `{ articles: [...] }`). */
export function readPackArticles(payload) {
  const articles = Array.isArray(payload) ? payload : payload?.articles;
  if (!Array.isArray(articles)) {
    throw new Error('articles.json must be an array or { articles: [...] }');
  }
  return articles;
}

/**
 * Splits one article into its index entry and its story-file body.
 * Fields absent from the source are left out so merging the two halves
 * rebuilds the exact original article.
 */
export function splitStory(article) {
  if (!article || typeof article !== 'object' || Array.isArray(article)) {
    throw new Error('story article must be an object');
  }
  const indexFields = new Set(INDEX_FIELDS);
  const entry = {};
  const story = {};
  for (const key of Object.keys(article)) {
    if (indexFields.has(key)) entry[key] = article[key];
    else story[key] = article[key];
  }
  return { entry, story };
}

/** Rebuilds one story from its index entry and story-file body. */
export function mergeStory(entry, story) {
  return { ...entry, ...story };
}

/** True when an object has an own property (keeps missing fields missing). */
function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

/** Builds and writes the index and story files for one pack directory. */
export function buildPack(packDir) {
  const articlesPath = path.join(packDir, 'articles.json');
  if (!fs.existsSync(articlesPath)) return null;

  const payloadText = fs.readFileSync(articlesPath, 'utf8');
  let payload;
  try {
    payload = JSON.parse(payloadText);
  } catch (err) {
    throw new Error(`${articlesPath}: could not parse JSON: ${err.message}`);
  }
  const articles = readPackArticles(payload);
  const storiesDir = path.join(packDir, 'stories');
  fs.mkdirSync(storiesDir, { recursive: true });

  const seen = new Set();
  const entries = [];
  for (const article of articles) {
    const id = article?.id;
    if (typeof id !== 'string' || !SAFE_ID_RE.test(id)) {
      throw new Error(`${articlesPath}: story id ${JSON.stringify(id)} is missing or unsafe`);
    }
    if (seen.has(id)) {
      throw new Error(`${articlesPath}: duplicate story id "${id}"`);
    }
    seen.add(id);
    const { entry, story } = splitStory(article);
    if (!hasOwn(entry, 'id')) entry.id = id;
    entries.push(entry);
    fs.writeFileSync(
      path.join(storiesDir, `${id}.json`),
      `${JSON.stringify(story, null, 2)}\n`,
      'utf8',
    );
  }

  // Remove story files for ids no longer in the pack so stale files never ship.
  for (const name of fs.readdirSync(storiesDir)) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -'.json'.length);
    if (!seen.has(id)) fs.rmSync(path.join(storiesDir, name), { force: true });
  }

  const packMeta = {};
  if (!Array.isArray(payload)) {
    if (hasOwn(payload, 'pack')) packMeta.pack = payload.pack;
    if (hasOwn(payload, 'schema_version')) packMeta.schema_version = payload.schema_version;
  }
  if (!hasOwn(packMeta, 'pack')) packMeta.pack = path.basename(packDir);
  if (!hasOwn(packMeta, 'schema_version')) packMeta.schema_version = 1;

  const indexPayload = { ...packMeta, articles: entries };
  fs.writeFileSync(
    path.join(packDir, 'index.json'),
    `${JSON.stringify(indexPayload, null, 2)}\n`,
    'utf8',
  );
  return { pack: packMeta.pack, count: entries.length };
}

function main() {
  const root = parseRoot();
  const packsDir = path.join(root, 'public', 'packs');
  if (!fs.existsSync(packsDir)) {
    console.log('build-story-files: no public/packs directory yet.');
    return;
  }
  const packDirs = fs
    .readdirSync(packsDir, { withFileTypes: true })
    .filter((dirent) => dirent.isDirectory())
    .map((dirent) => path.join(packsDir, dirent.name))
    .filter((dir) => fs.existsSync(path.join(dir, 'articles.json')))
    .sort();
  if (packDirs.length === 0) {
    console.log('build-story-files: no pack articles.json found.');
    return;
  }
  for (const dir of packDirs) {
    const result = buildPack(dir);
    console.log(
      `build-story-files: ${result.pack} (${result.count} stories) -> index.json + stories/`,
    );
  }
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  try {
    main();
  } catch (err) {
    console.error(`build-story-files: ${err.message}`);
    process.exit(1);
  }
}

```

## File: `src/content/explore.ts`
```ts
/**
 * Explore shelf model: bundled Starter content + the kid's local Favorites.
 *
 * Stories ship inside the bundle so Explore works with the radio off. T14a/T14b
 * will replace this seed with generated packs (real CC0/CC BY photos, separate
 * Explorer/Scholar text) without touching the shelf UI, so nothing here is
 * fetched at runtime. Favorites live under a versioned key and are read
 * defensively, because private-mode WebViews can throw on localStorage; T4
 * migrates them into SQLite without wiping a family's saved stories.
 */

import type { ReadingLevel } from '../storage/preferences';
import {
  loadIdList,
  loadStoredJson,
  saveIdList,
  saveStoredJson,
} from '../storage/kidProgress';
import { recordTodayStar, recordTodayStory } from '../storage/readingLog';
import {
  buildStorySearch,
  searchStoryIds,
  type StorySearch,
} from './storySearch';
import starterPack from '../../public/packs/starter/articles.json' with { type: 'json' };

export const EXPLORE_CATEGORIES = [
  'animals',
  'space',
  'history',
  'dinosaurs',
] as const;

export type ExploreCategory = (typeof EXPLORE_CATEGORIES)[number];

/** Content tier from `content/manifest.json` (cold-start picks use `iconic`). */
export type ExploreTier = 'iconic' | 'weird' | 'mystery';

/**
 * One "Word to know" entry: a science or history word used in the story plus a
 * kid-simple meaning (CONTENT_RULES.md `word_to_know`, Grade 3 to 5).
 */
export type GlossaryEntry = {
  word: string;
  meaning: string;
};

/**
 * One Quick Quiz question (T6a). Every Starter story ships three questions
 * answered only by the story the kid just read. `because` is a short gentle
 * line copied from the story so a wrong pick teaches without a buzzer.
 */
export type QuizQuestion = {
  prompt: string;
  choices: string[];
  /** Index of the correct choice in `choices`. */
  answer: number;
  /** Kid-simple "why" sentence quoted from the story. */
  because: string;
};

/** One `at_a_glance` row from a bundled story pack. */
export type AtAGlanceEntry = {
  label: string;
  value: string;
};

/** One "Guess first!" question from a bundled story pack (T-READER4). */
export type StoryGuess = {
  question: string;
  choices: string[];
  answer: string;
};

export type ExploreArticle = {
  id: string;
  category: ExploreCategory;
  title: string;
  hook: string;
  /**
   * Kid-simple home for the story's subject (`at_a_glance` habitat in the
   * content manifest). T9c-3 prefills the Field Notebook fact card with it;
   * packs that omit it still work and the kid just types the habitat.
   */
  habitat?: string;
  /** Explorer (6–8) text: short sentences, one idea at a time. */
  body: string;
  /** Scholar (9–12) text: longer sentences and richer vocabulary. */
  scholarBody: string;
  /**
   * Optional short section headings (`chunk_headings` in CONTENT_RULES.md).
   * When present, each heading sits above its paragraph in the story text.
   */
  chunk_headings?: string[];
  /**
   * Optional one-sentence size comparison (`size_it_up` in CONTENT_RULES.md),
   * shown as the first row of Quick facts.
   */
  size_it_up?: string;
  /**
   * Optional surprising true fact (`weird_but_true` in CONTENT_RULES.md).
   * The reader shows it as a `Weird but true!` card right after Quick facts;
   * stories without one show no card.
   */
  weird_but_true?: string;
  /** Optional "Guess first!" card data (T-READER4). */
  guess?: StoryGuess;
  /** Optional structured quick facts from a story pack. */
  at_a_glance?: AtAGlanceEntry[];
  facts: string[];
  /**
   * Mini-glossary shown near the end of the reader. Starter stories ship one
   * or two entries; a generated pack may omit it, and the reader then shows no
   * glossary card at all.
   */
  glossary?: GlossaryEntry[];
  /**
   * Optional 1 to 2 sentence open question scientists or historians still
   * have not solved (`mystery` in CONTENT_RULES.md). The reader shows a
   * `Still a mystery!` card after Word to know and before Quick quiz when a
   * story ships it; bundled stories without one show no card.
   */
  mystery?: string;
  /** Optional Quick Quiz shown at the end of the story (T6a). */
  quiz?: QuizQuestion[];
  /**
   * Optional Scholar quiz (T-SCHOLAR1b): the same three questions with one
   * harder why or how question swapped in place of a recall question.
   * Falls back to `quiz` when a pack only ships one tier.
   */
  scholarQuiz?: QuizQuestion[];
  /**
   * Optional file name inside `public/media/articles/`. Starter stories ship
   * `<id>.webp`, so a generated T14a/T14b pack can point at any bundled plate
   * without touching the shelf UI. Never a remote URL: Explore stays offline.
   */
  photo?: string;
  /**
   * Kid-simple description of what the bundled photo shows, read aloud by
   * screen readers in the reader hero. Packs that omit it fall back to the
   * story title via `articlePhotoAlt`.
   */
  photoAlt?: string;
  /**
   * Optional CSS `object-position` focus point (for example `65% 60%`) so a
   * cropped photo keeps its subject in frame in cards and the reader banner.
   */
  photoFocus?: string;
  /**
   * Optional next-read ids for the "Keep exploring" cards at the end of the
   * reader. Unknown ids are skipped and any empty slot fills from the shelf,
   * so a story always offers two real next reads.
   */
  related?: string[];
  /** Content tier from the manifest; cold-start Trail picks show `iconic`. */
  tier?: ExploreTier;
  /** Short topic tags shared with the manifest for the Wonder Trail engine. */
  tags?: string[];
  /**
   * Extra words a kid might type into search, such as `t rex`, `trex` or
   * `lightning bug` (T-SEARCH1a). Search only: never shown on a card or in the
   * reader.
   */
  search_words?: string[];
};

/**
 * Local photo path for a story. Bundled with the app, so the radio can stay
 * off; every plate is a real CC0 / PD / CC BY / CC BY-SA photograph listed in
 * `public/media/articles/attribution.json`.
 */
export function articlePhotoSrc(article: ExploreArticle): string {
  return storyPhotoSrc(articlePhotoFile(article));
}

/** Photo file name for a story, saved on a card so its photo can be shown. */
export function articlePhotoFile(article: ExploreArticle): string {
  return article.photo ?? `${article.id}.webp`;
}

/** Local photo path for a bundled story photo file name. */
export function storyPhotoSrc(file: string): string {
  return `${assetBase()}media/articles/${file}`;
}

/** Vite serves assets from a base URL; tests importing content run without it. */
function assetBase(): string {
  return import.meta.env?.BASE_URL ?? '/';
}

/**
 * Screen-reader description for a story photo. Stories ship a hand-written
 * `photoAlt`; a pack that omits it still gets a spoken label from the title
 * instead of an empty image.
 */
export function articlePhotoAlt(article: ExploreArticle): string {
  const alt = article.photoAlt?.trim();
  return alt ? alt : `${article.title} photo`;
}

type StarterPackArticle = {
  id: string;
  category: ExploreCategory;
  tier?: ExploreTier;
  title: string;
  hook: string;
  habitat?: string;
  photoAlt?: string;
  photoFocus?: string;
  chunk_headings?: string[];
  body: string;
  scholarBody: string;
  facts: string[];
  at_a_glance?: AtAGlanceEntry[];
  word_to_know?: GlossaryEntry | GlossaryEntry[];
  mystery?: string;
  quiz?: QuizQuestion[];
  size_it_up?: string;
  weird_but_true?: string;
  guess?: StoryGuess;
  related_ids?: string[];
  tags?: string[];
  search_words?: string[];
};

const STARTER_PACK_ARTICLES = starterPack.articles as StarterPackArticle[];

/**
 * Maps one story from `public/packs/starter/articles.json` to the app's
 * synchronous `ExploreArticle` shape. All 60 Starter stories ship across the
 * Animals, Space, History and Dinosaurs shelves (15 each).
 */
function mapStarterPackArticle(article: StarterPackArticle): ExploreArticle {
  const word = article.word_to_know;
  const glossary = Array.isArray(word) ? word : word ? [word] : undefined;
  return {
    id: article.id,
    category: article.category as ExploreCategory,
    title: article.title,
    hook: article.hook,
    ...(article.habitat ? { habitat: article.habitat } : {}),
    body: article.body,
    scholarBody: article.scholarBody,
    ...(article.chunk_headings?.length
      ? { chunk_headings: article.chunk_headings }
      : {}),
    ...(article.size_it_up ? { size_it_up: article.size_it_up } : {}),
    ...(article.weird_but_true
      ? { weird_but_true: article.weird_but_true }
      : {}),
    ...(article.guess ? { guess: article.guess } : {}),
    ...(article.at_a_glance ? { at_a_glance: article.at_a_glance } : {}),
    facts: article.facts,
    ...(glossary?.length ? { glossary } : {}),
    ...(article.mystery ? { mystery: article.mystery } : {}),
    ...(article.quiz ? { quiz: article.quiz } : {}),
    photo: `${article.id}.webp`,
    ...(article.photoAlt ? { photoAlt: article.photoAlt } : {}),
    ...(article.photoFocus ? { photoFocus: article.photoFocus } : {}),
    ...(article.related_ids?.length ? { related: article.related_ids } : {}),
    ...(article.tier ? { tier: article.tier } : {}),
    ...(article.tags?.length ? { tags: article.tags } : {}),
    ...(article.search_words?.length
      ? { search_words: article.search_words }
      : {}),
  };
}

const STARTER_ARTICLES_BASE = [
  ...STARTER_PACK_ARTICLES.map(mapStarterPackArticle),
];

/** Bundled Starter stories. Scholar uses the same quiz when no swap exists. */
export const STARTER_ARTICLES: ExploreArticle[] = STARTER_ARTICLES_BASE.map(
  (article) => ({
    ...article,
    quiz: article.quiz ?? [],
  }),
);

const ARTICLE_BY_ID = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article]),
);

/**
 * T-SEARCH1b: one MiniSearch index per reading level, built once when the
 * module loads, so Explorer search never reaches Scholar-only words.
 */
const SEARCH_INDEXES: Record<ReadingLevel, StorySearch> = {
  explorer: buildStorySearch(STARTER_ARTICLES, (article) => article.body),
  scholar: buildStorySearch(
    STARTER_ARTICLES,
    (article) => article.scholarBody,
  ),
};

/** T-POLISH14 / T-FIX36: only Animals and Dinosaurs cards carry a Speed bar. */
const SPEED_CATEGORIES: ReadonlySet<ExploreCategory> = new Set([
  'animals',
  'dinosaurs',
]);

/** True when a story shelf's fact cards should show the Speed picker. */
export function categoryHasSpeed(category: ExploreCategory): boolean {
  return SPEED_CATEGORIES.has(category);
}

/** Shelf of the bundled story a saved card photo came from, if any. */
export function storyCategoryForPhoto(
  file: string,
): ExploreCategory | undefined {
  const match = STARTER_ARTICLES.find(
    (article) => articlePhotoFile(article) === file,
  );
  return match?.category;
}

/** Pick the Explorer or Scholar quiz for the reader's current tier. */
export function quizForTier(
  article: ExploreArticle,
  tier: ReadingLevel,
): QuizQuestion[] {
  const base = article.quiz ?? [];
  if (tier === 'scholar' && article.scholarQuiz?.length) {
    return article.scholarQuiz;
  }
  return base;
}

/**
 * One bundled story in Today's Discovery rotation, with its own photo,
 * reading-level text and quick facts so the banner and overlay always match.
 */
export type DiscoveryPick = {
  id: string;
  title: string;
  hook: string;
  photoSrc: string;
  photoAlt: string;
  explorerBody: string;
  scholarBody: string;
  facts: string[];
};

/** Every bundled Discovery pick: all Starter stories. */
export const DISCOVERY_ROTATION: DiscoveryPick[] = STARTER_ARTICLES.map(
  (article) => ({
    id: article.id,
    title: article.title,
    hook: article.hook,
    photoSrc: articlePhotoSrc(article),
    photoAlt: articlePhotoAlt(article),
    explorerBody: article.body,
    scholarBody: article.scholarBody,
    facts: article.facts,
  }),
);

/**
 * Local calendar day number so the pick flips at the kid's local midnight
 * (not UTC midnight) and stays stable across cold starts on the same day.
 */
function localDayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
}

/** Today's Discovery, deterministic for a local calendar date and offline. */
export function todaysDiscovery(date: Date = new Date()): DiscoveryPick {
  const count = DISCOVERY_ROTATION.length;
  const index = ((localDayNumber(date) % count) + count) % count;
  return DISCOVERY_ROTATION[index];
}

const FAVORITES_KEY = 'wonderbook.favorites.v1';

const ARTICLE_IDS = new Set(STARTER_ARTICLES.map((article) => article.id));

/** Every saved story id, including ones the current pack does not ship. */
function loadStoredFavorites(): string[] {
  return loadIdList(FAVORITES_KEY);
}

/** Saved story ids that the current pack ships, for showing on screen. */
export function loadFavorites(): string[] {
  return loadStoredFavorites().filter((id) => ARTICLE_IDS.has(id));
}

/**
 * Saves the shown favorites. Ids from stories that are not loaded right now
 * (a pack not yet restored, a renamed seed) stay in storage untouched, so a
 * heart tap never wipes a kid's favorite for good.
 */
export function saveFavorites(ids: string[]): void {
  const hidden = loadStoredFavorites().filter((id) => !ARTICLE_IDS.has(id));
  const next = [...hidden, ...ids.filter((id) => !hidden.includes(id))];
  saveIdList(FAVORITES_KEY, next);
}

const READ_KEY = 'wonderbook.read.v1';

/** Reads finished story ids, dropping anything the current pack no longer ships. */
export function loadReadIds(): string[] {
  return loadIdList(READ_KEY, (id) => ARTICLE_IDS.has(id));
}

export function saveReadIds(ids: string[]): void {
  const before = new Set(loadReadIds());
  if (!saveIdList(READ_KEY, ids)) return;
  for (const id of ids) {
    if (!before.has(id)) recordTodayStory(id);
  }
}

/**
 * Adds a finished story to the permanent read list. The list only grows, so
 * My Trophies and shelf progress never drop back to 1 after the last story.
 */
export function markStoryRead(readIds: string[], id: string): string[] {
  if (!ARTICLE_IDS.has(id) || readIds.includes(id)) return readIds;
  return [...readIds, id];
}

const SCHOLAR_READ_KEY = 'wonderbook.scholar.v1';

/** Story ids the kid read in Scholar mode, dropping unknown or duplicate ones. */
export function loadScholarReadIds(): string[] {
  return loadIdList(SCHOLAR_READ_KEY, (id) => ARTICLE_IDS.has(id));
}

export function saveScholarReadIds(ids: string[]): void {
  saveIdList(SCHOLAR_READ_KEY, ids);
}

/** Adds a Scholar-version read to the list. Like `read.v1`, it only grows. */
export function markScholarRead(ids: string[], id: string): string[] {
  if (!ARTICLE_IDS.has(id) || ids.includes(id)) return ids;
  return [...ids, id];
}

const STARS_KEY = 'wonderbook.stars.v1';

type StarStore = {
  version: 1;
  stars: string[];
};

function cleanStarIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.f
... [truncated]
```

## File: `src/content/storySearch.ts`
```ts
/**
 * T-SEARCH1b: ranked story search built on MiniSearch (MIT, bundled, no
 * network). The index is plain data with no React, so `filterArticles` in
 * `explore.ts` can keep one search entry point for the shelf, the reader and
 * the empty-search help.
 *
 * Fields and boosts follow the task: title 3, search words 2, tags and hook
 * 1.5, facts, glossary words and the reading-level body 1. A word start of 3
 * or more letters matches (`ant` never lands on `elephants`), and a word of 4
 * or more letters also forgives one small typo (fuzzy 0.2), so `pengin` finds
 * Emperor Penguin and `wale` still finds Blue Whale.
 */
import MiniSearch from 'minisearch';
import type { ExploreArticle } from './explore';

/** One story as MiniSearch sees it. Long lists are joined into plain text. */
type StorySearchDoc = {
  id: string;
  title: string;
  search_words: string;
  tags: string;
  hook: string;
  facts: string;
  glossary: string;
  body: string;
};

export type StorySearch = MiniSearch<StorySearchDoc>;

/** Every field MiniSearch reads, in the order the task ranks them. */
const SEARCH_FIELDS: (keyof StorySearchDoc)[] = [
  'title',
  'search_words',
  'tags',
  'hook',
  'facts',
  'glossary',
  'body',
];

const SEARCH_BOOST: Record<string, number> = {
  title: 3,
  search_words: 2,
  tags: 1.5,
  hook: 1.5,
  facts: 1,
  glossary: 1,
  body: 1,
};

function searchDoc(
  article: ExploreArticle,
  body: string,
): StorySearchDoc {
  const glossary = (article.glossary ?? [])
    .map((entry) => `${entry.word} ${entry.meaning}`)
    .join(' ');
  return {
    id: article.id,
    title: article.title,
    search_words: (article.search_words ?? []).join(' '),
    tags: (article.tags ?? []).join(' '),
    hook: article.hook,
    facts: article.facts.join(' '),
    glossary,
    body,
  };
}

/**
 * Builds one index for one reading level, so an Explorer search never reaches
 * a word only the Scholar text has. Called once when `explore.ts` loads.
 */
export function buildStorySearch(
  articles: ExploreArticle[],
  bodyFor: (article: ExploreArticle) => string,
): StorySearch {
  const index = new MiniSearch<StorySearchDoc>({
    idField: 'id',
    fields: SEARCH_FIELDS,
    storeFields: ['id'],
  });
  index.addAll(
    articles.map((article) => searchDoc(article, bodyFor(article))),
  );
  return index;
}

/**
 * Ranked story ids for a kid's words, best match first. Word starts count from
 * 3 letters; one-letter typos are forgiven on words of 4 or more letters
 * (fuzzy 0.2), so `pengin` finds Emperor Penguin.
 */
export function searchStoryIds(
  index: StorySearch,
  query: string,
): string[] {
  const needle = query.trim();
  if (!needle) return [];

  const results = index.search(needle, {
    boost: SEARCH_BOOST,
    prefix: (term: string) => term.length >= 3,
    fuzzy: (term: string) => (term.length >= 4 ? 0.2 : false),
    combineWith: 'AND',
  });
  return results.map((result) => String(result.id));
}

```

## File: `src/components/ExploreShelf.tsx`
```tsx
import { useAutoAnimate } from '@formkit/auto-animate/react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowRight,
  Bank,
  CheckCircle,
  Footprints,
  Heart,
  MagnifyingGlass,
  PawPrint,
  Planet,
  Shuffle,
  Sparkle,
  SquaresFour,
  X,
} from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import {
  EXPLORE_CATEGORIES,
  STARTER_ARTICLES,
  articlePhotoSrc,
  countByCategory,
  countReadByCategory,
  emptySearchHelp,
  filterArticles,
  loadFavorites,
  loadReadIds,
  loadScholarReadIds,
  loadStarIds,
  markScholarRead,
  markStoryRead,
  saveFavorites,
  saveReadIds,
  saveScholarReadIds,
  type ExploreCategory,
} from '../content/explore';
import {
  TRAIL_PICK_LIMIT,
  explorePicks,
  pickReasonNamesStory,
  pickSurpriseFromStorage,
  trailReasonText,
  tryAgainStories,
  type TrailPick,
} from '../content/recommend';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  loadProgress,
  loadWelcomeSeenDay,
  saveWelcomeSeenDay,
  welcomeForDay,
} from '../content/progress';
import { localDateKey } from '../storage/readingLog';
import { ErrorBoundary } from './ErrorBoundary';
import { ArticleReader, StoryHistoryStep } from './ArticleReader';
import { ExploreTrail } from './ExploreTrail';
import {
  clearStoryAnchor,
  rememberStoryAnchor,
  restoreExploreScroll,
} from './explorePlace';
import { RexMascot } from './RexMascot';
import type { ReadingLevel } from '../storage/preferences';

const CATEGORY_ICONS = {
  animals: PawPrint,
  space: Planet,
  history: Bank,
  dinosaurs: Footprints,
} as const;

type CategoryFilter = ExploreCategory | 'all';

/** New kids see the shelf size (`5 stories`), never a zero count. */
/**
 * T-POLISH16b: every chip uses one format. Until the kid reads a story the
 * chips show shelf sizes (`15 stories`); after that every chip, empty ones too,
 * shows the same `2 of 15` read count so no chip looks unfinished.
 */
function shelfProgressLabel(
  current: number,
  total: number,
  anyRead: boolean,
): string {
  if (anyRead) {
    return format(copy.explore.shelfReadProgress, { current, total });
  }
  return total === 1
    ? copy.explore.shelfStory
    : format(copy.explore.shelfStories, { total });
}

/**
 * Explore shelf: search, jewel category grid, story cards and a local Favorites
 * shelf. Nothing is fetched at runtime: stories ship in the bundle, so this
 * works with the radio off. The compact reader is Back-aware, keeps one Back
 * button on the left plus a favorite heart and a small `Aa` size popover on the
 * right; the reading level comes from the grown-up's setup, so no Explorer /
 * Scholar row eats the top of the phone screen. Tapping the hero photo opens
 * the T5b-2 photo zoom lightbox; the Days Old mini-activity lives in My
 * Trophies (T-POLISH6); Read Aloud arrives in T5b-3.
 */
type ExploreShelfProps = {
  readingLevel: ReadingLevel;
  readingBlocked: boolean;
  onReadingChange: (open: boolean) => void;
  onReadingBlocked: () => void;
  /** T-FIX22: lets the header star update while a story stays open. */
  onStarEarned?: () => void;
  requestedArticleId: string | null;
  onRequestHandled: () => void;
  discoveryId: string;
  /** Bumped when the kid taps a tab while a story is open (T-FIX20). */
  storyCloseRequest?: number;
  /**
   * T-POLISH16b: tells App to tuck Today's Discovery away while the kid is
   * typing in search, so results start right under the search box.
   */
  onSearchActiveChange?: (active: boolean) => void;
};

export function ExploreShelf({
  readingLevel,
  readingBlocked,
  onReadingChange,
  onReadingBlocked,
  onStarEarned,
  requestedArticleId,
  onRequestHandled,
  discoveryId,
  storyCloseRequest = 0,
  onSearchActiveChange,
}: ExploreShelfProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [readIds, setReadIds] = useState<string[]>(loadReadIds);
  // T-FIX24: opened story ids, oldest first. Every Keep exploring hop adds
  // one history step so Back walks back through the kid's story trail.
  const [storyPath, setStoryPath] = useState<string[]>([]);
  const openArticleId =
    storyPath.length > 0 ? storyPath[storyPath.length - 1] : null;
  const previousArticleId =
    storyPath.length > 1 ? storyPath[storyPath.length - 2] : null;
  const [trailReason, setTrailReason] = useState<{
    articleId: string;
    text: string;
  } | null>(null);
  // T-PROG4a: once-a-day welcome note, dismissed with one tap, never a nag.
  const [welcome, setWelcome] = useState<{
    stories: number;
    nextMessage: string | null;
  } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  // T-MOTION1: the story grid only glides while a kid un-hearts stories in
  // My favorites with no search typed. Shelf switches, search typing and
  // Picked for you stay still. The library follows reduced motion, and the
  // guard below keeps the enable switch from overriding it.
  const gridMotionOn = favoritesOnly && query.trim().length === 0;
  const [gridRef, setGridMotion] = useAutoAnimate<HTMLUListElement>({
    duration: 220,
    easing: 'ease-out',
  });
  // Disable in a layout effect so a shelf tap turns motion off before the
  // list swaps, then enable after the filter's own render has settled.
  useLayoutEffect(() => {
    if (!gridMotionOn) setGridMotion(false);
  }, [gridMotionOn, setGridMotion]);
  useEffect(() => {
    if (!gridMotionOn) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setGridMotion(true);
  }, [gridMotionOn, setGridMotion]);

  // T-FIX38b: coming back to Explore after a tab switch puts the shelf back
  // where the kid left it, and returning from a story keeps the opened card
  // at the same height even when the Picked for you row changes height.
  useLayoutEffect(() => {
    restoreExploreScroll();
  }, []);

  useEffect(() => {
    clearStoryAnchor();
  }, []);

  const wasOpenRef = useRef(openArticleId !== null);
  const restoreAfterCloseRef = useRef(false);
  useLayoutEffect(() => {
    const isOpen = openArticleId !== null;
    if (wasOpenRef.current && !isOpen) {
      restoreExploreScroll();
      restoreAfterCloseRef.current = true;
    }
    wasOpenRef.current = isOpen;
  }, [openArticleId]);

  useEffect(() => {
    if (!restoreAfterCloseRef.current) return;
    restoreAfterCloseRef.current = false;
    // The story modal restores body scrolling in its own cleanup, so run once
    // more after it closes to be sure the shelf lands in place.
    restoreExploreScroll();
    const frame = window.requestAnimationFrame(() => {
      restoreExploreScroll();
      clearStoryAnchor();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openArticleId]);

  useEffect(() => {
    const today = localDateKey();
    const decision = welcomeForDay(loadWelcomeSeenDay(), today);
    if (decision === 'seen') return;
    saveWelcomeSeenDay(today);
    if (decision !== 'show') return;
    let cancelled = false;
    void loadProgress()
      .then((report) => {
        if (cancelled || report.stats.stories.total <= 0) return;
        setWelcome({
          stories: report.stats.stories.total,
          nextMessage: report.nextBadge?.message ?? null,
        });
      })
      .catch(() => {
        // A calm extra; a storage hiccup never interrupts Explore.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const results = useMemo(
    () =>
      filterArticles({
        query,
        category,
        favoritesOnly,
        favorites,
        readingLevel,
      }),
    [query, category, favoritesOnly, favorites, readingLevel],
  );

  // T-POLISH8b: Picked for you waits for a first read or heart, skips Today's
  // Discovery, and only shows cards with a real reason from the kid's trail.
  const trailSignals = useMemo(
    () => ({ readIds, favoriteIds: favorites, starIds: loadStarIds() }),
    [readIds, favorites, openArticleId],
  );
  // T-FIX19: the row keeps its three stories while the kid stays on Explore,
  // so a heart tapped by mistake can be tapped again to undo it. New picks are
  // worked out only when Explore opens again (fresh mount), a shelf, search or
  // favorites filter changes, or the kid comes back from a story.
  const [pickRound, setPickRound] = useState(0);
  const pickCacheRef = useRef<{ key: string; picks: TrailPick[] } | null>(null);
  const pickedForYou = useMemo(() => {
    const key = `${pickRound}:${discoveryId}`;
    const cached = pickCacheRef.current;
    if (cached && cached.key === key) return cached.picks;
    const picks = explorePicks({
      signals: trailSignals,
      excludeIds: [discoveryId],
      limit: TRAIL_PICK_LIMIT,
    });
    // A new kid has no picks yet, so never freeze an empty row.
    if (picks.length === 0) return picks;
    pickCacheRef.current = { key, picks };
    return picks;
  }, [pickRound, discoveryId, trailSignals]);

  const nextPickRound = useCallback(() => {
    setPickRound((round) => round + 1);
  }, []);

  // T-FIX33: an empty search on a shelf or in My favorites says why and offers
  // a way back to All, but only when the same words do find stories there.
  const emptyHelp = useMemo(
    () =>
      results.length === 0
        ? emptySearchHelp({
            query,
            category,
            favoritesOnly,
            favorites,
            readingLevel,
          })
        : null,
    [results.length, query, category, favoritesOnly, favorites, readingLevel],
  );

  // Empty search suggestions stay available to a new kid too (T-FIX17), and
  // T-FIX33 keeps them on the shelf the kid is looking at.
  const tryPicks = useMemo(
    () => tryAgainStories(trailSignals, category, TRAIL_PICK_LIMIT),
    [trailSignals, category],
  );

  const hasFilter =
    query.trim().length > 0 || category !== 'all' || favoritesOnly;

  // T-POLISH16b: while the search box has text, Today's Discovery and the
  // Welcome Back card step aside so results start right under the search box.
  const searching = query.trim().length > 0;
  const anyRead = readIds.length > 0;

  useEffect(() => {
    onSearchActiveChange?.(searching);
  }, [searching, onSearchActiveChange]);

  useEffect(
    () => () => {
      onSearchActiveChange?.(false);
    },
    [onSearchActiveChange],
  );

  const activeArticle = STARTER_ARTICLES.find(
    (article) => article.id === openArticleId,
  );

  // Let App count reading minutes and enforce the grown-up's daily limit.
  useEffect(() => {
    const reading = openArticleId !== null;
    onReadingChange(reading);
    return () => {
      if (reading) onReadingChange(false);
    };
  }, [openArticleId, onReadingChange]);

  useEffect(() => {
    if (readingBlocked) {
      setStoryPath((current) => (current.length === 0 ? current : []));
      nextPickRound();
    }
  }, [readingBlocked, nextPickRound]);

  const showArticle = useCallback(
    (
      id: string,
      reasonText?: string,
      silent = false,
      asHop = false,
      tapped?: HTMLElement | null,
    ) => {
      if (readingBlocked) {
        onReadingBlocked();
        return;
      }
      if (!asHop) rememberStoryAnchor(id, tapped);
      if (!silent) playSound('story-open');
      void hapticTap();
      setTrailReason(
        reasonText ? { articleId: id, text: reasonText } : null,
      );
      setStoryPath((current) => {
        if (!asHop || current.length === 0) return [id];
        if (current[current.length - 1] === id) return current;
        return [...current, id];
      });
    },
    [readingBlocked, onReadingBlocked],
  );

  const openNextArticle = useCallback(
    (id: string) => showArticle(id, undefined, false, true),
    [showArticle],
  );

  // T-FIX16: Today's Discovery reuses this full story reader, so the kid's
  // "I read it!" tap counts toward shelves, badges and My Trophies.
  useEffect(() => {
    if (!requestedArticleId) return;
    showArticle(requestedArticleId, undefined, true);
    onRequestHandled();
  }, [requestedArticleId, onRequestHandled, showArticle]);

  const markRead = useCallback((id: string) => {
    setReadIds((current) => {
      const next = markStoryRead(current, id);
      if (next === current) return current;
      saveReadIds(next);
      return next;
    });
  }, []);

  // T-SCHOLAR1b: remember Scholar-version reads for the Deep Diver badge.
  const recordScholarRead = useCallback((id: string) => {
    const current = loadScholarReadIds();
    const next = markScholarRead(current, id);
    if (next !== current) saveScholarReadIds(next);
  }, []);

  const surpriseMe = () => {
    if (readingBlocked) {
      onReadingBlocked();
      return;
    }
    const { pick } = pickSurpriseFromStorage(Math.random, {
      category,
      favoritesOnly,
      favoriteIds: favorites,
    });
    showArticle(pick.article.id, trailReasonText(pick.reason));
  };

  // T-FIX24: Back or the reader's left button steps back one story at a time;
  // leaving the first story returns to Explore with fresh Trail picks.
  const stepBackArticle = useCallback(() => {
    if (storyPath.length <= 1) {
      setStoryPath([]);
      // T-FIX19: fresh picks once the kid is back on Explore.
      nextPickRound();
      return;
    }
    setStoryPath(storyPath.slice(0, -1));
  }, [storyPath, nextPickRound]);

  // Tab taps and the reading timer close the whole story trail at once.
  const closeArticle = useCallback(() => {
    setStoryPath([]);
    // T-FIX19: fresh picks once the kid is back on Explore.
    nextPickRound();
  }, [nextPickRound]);

  // T-FIX20: a new tab tap closes the open story through the overlay history
  // so the hidden story never reopens on Back. Only a fresh request acts, so
  // opening a story after a tab switch is never closed again.
  const handledCloseRequestRef = useRef(storyCloseRequest);
  useEffect(() => {
    if (storyCloseRequest === handledCloseRequestRef.current) return;
    handledCloseRequestRef.current = storyCloseRequest;
    if (openArticleId === null) return;
    closeArticle();
  }, [storyCloseRequest, openArticleId, closeArticle]);

  const toggleFavorite = (id: string) => {
    const wasSaved = favorites.includes(id);
    const next = wasSaved
      ? favorites.filter((saved) => saved !== id)
      : [...favorites, id];
    saveFavorites(next);
    setFavorites(next);
    playSound(wasSaved ? 'favorite-off' : 'favorite-on');
    void hapticTap();
    // T-FIX33: a pick that says "Because you liked <story>" must not keep the
    // name of a story the kid just un-hearted, so the row is worked out again.
    if (wasSaved && pickReasonNamesStory(pickedForYou, id)) nextPickRound();
  };

  // 
... [truncated]
```

## File: `src/components/ArticleReader.tsx`
```tsx
/**
 * T-ARCH3b: the story reader and its per-hop Back steps, moved out of
 * ExploreShelf without changing copy, markup or behavior.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CaretDown,
  CheckCircle,
  Heart,
  MagnifyingGlassPlus,
  NotePencil,
  QuestionMark,
  Ruler,
  Sparkle,
} from '@phosphor-icons/react';
import {
  READER_FONT_SCALES,
  READER_RELATED_COUNT,
  articlePhotoAlt,
  articlePhotoSrc,
  loadReaderSettings,
  quizForTier,
  readerBody,
  relatedStories,
  saveReaderSettings,
  type ExploreArticle,
} from '../content/explore';
import {
  explainStory,
  loadTrailSignals,
  trailReasonText,
} from '../content/recommend';
import { copy, format } from '../i18n';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import type { ReadingLevel } from '../storage/preferences';
import { factsWithoutSizeRepeats, photoFocusStyle } from '../content/articleText';
import { crashIfRequested } from './ErrorBoundary';
import { Modal } from './Modal';
import { PhotoLightbox } from './PhotoLightbox';
import { QuickQuiz } from './QuickQuiz';
import { RexMascot } from './RexMascot';
import { StoryFactCard } from './StoryFactCard';

/**
 * T-FIX24: one Back step per Keep exploring hop. The reader Modal owns the
 * entry for the first story; each hop mounts one invisible step so Back walks
 * back through the story trail one story at a time.
 */
export function StoryHistoryStep({ onBack }: { onBack: () => void }) {
  useOverlayHistory(true, onBack);
  return null;
}

type ArticleReaderProps = {
  article: ExploreArticle;
  readingLevel: ReadingLevel;
  isFavorite: boolean;
  isRead: boolean;
  trailReason: string | null;
  previousArticleId: string | null;
  onToggleFavorite: () => void;
  onMarkRead: (id: string) => void;
  onMarkScholarRead: (id: string) => void;
  onOpenArticle: (id: string) => void;
  onStarEarned?: () => void;
  onClose: () => void;
};

export function ArticleReader({
  article,
  readingLevel,
  isFavorite,
  isRead,
  trailReason,
  previousArticleId,
  onToggleFavorite,
  onMarkRead,
  onMarkScholarRead,
  onOpenArticle,
  onStarEarned,
  onClose,
}: ArticleReaderProps) {
  crashIfRequested('story');
  const [scaleIndex, setScaleIndex] = useState<number>(
    () => loadReaderSettings().scaleIndex,
  );
  const [sizeOpen, setSizeOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [storyRead, setStoryRead] = useState(isRead);
  const [scholarPreview, setScholarPreview] = useState(false);
  const [factCardOpen, setFactCardOpen] = useState(false);
  const [factCardSaved, setFactCardSaved] = useState(false);
  const [weirdOpen, setWeirdOpen] = useState(false);
  const sizeRef = useRef<HTMLDivElement>(null);
  const sizeToggleRef = useRef<HTMLButtonElement>(null);
  const readRef = useRef(isRead);
  const readerRef = useRef<HTMLDivElement>(null);
  const readerTier: ReadingLevel = scholarPreview ? 'scholar' : readingLevel;
  const showScholarOffer =
    readingLevel === 'explorer' && storyRead && !scholarPreview;

  // T-FIX13: the kid's own tap on "I read it!" marks the story read. The list
  // only grows, so a finished story never goes back to unread.
  const markReadNow = useCallback(() => {
    if (readRef.current) return;
    readRef.current = true;
    setStoryRead(true);
    // T-SCHOLAR1b: a story finished in Scholar mode counts for Deep Diver.
    if (readerTier === 'scholar') onMarkScholarRead(article.id);
    playSound('celebration');
    onMarkRead(article.id);
  }, [article.id, onMarkRead, onMarkScholarRead, readerTier]);

  // A story swap should not leave the text-size popover or a photo lightbox
  // open over the new one.
  useEffect(() => {
    readRef.current = isRead;
    setStoryRead(isRead);
    setSizeOpen(false);
    setPhotoOpen(false);
    setScholarPreview(false);
    setFactCardOpen(false);
    setFactCardSaved(false);
    setWeirdOpen(false);
  }, [article.id]);

  // T-FIX25: Back closes only the text-size panel and returns focus to Aa.
  // Tapping Aa, tapping outside or Escape sets `sizeOpen` false through the
  // same entry, so the hook trims its history step instead of stacking one.
  const closeSizeFromBack = useCallback(() => {
    setSizeOpen(false);
    window.requestAnimationFrame(() => sizeToggleRef.current?.focus());
  }, []);
  useOverlayHistory(sizeOpen, closeSizeFromBack);

  useEffect(() => {
    if (!sizeOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const root = sizeRef.current;
      if (root && event.target instanceof Node && !root.contains(event.target)) {
        setSizeOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [sizeOpen]);

  const applyScale = (next: number) => {
    playSound('tap');
    void hapticTap();
    setScaleIndex(next);
    saveReaderSettings({ scaleIndex: next });
  };

  const lastScale = READER_FONT_SCALES.length - 1;
  const clampedScale = Math.min(Math.max(scaleIndex, 0), lastScale);
  const scale = READER_FONT_SCALES[clampedScale];

  // T-SCHOLAR1a: let an Explorer kid peek at the richer version in the same
  // reader, then jump back to the top without changing the saved level.
  const tryScholarVersion = () => {
    playSound('tap');
    void hapticTap();
    const body = readerRef.current?.closest<HTMLElement>('[data-modal-body]');
    // T-SCHOLAR1b: trying the Scholar version counts as a Scholar read.
    onMarkScholarRead(article.id);
    setScholarPreview(true);
    window.requestAnimationFrame(() => {
      body?.scrollTo({ top: 0 });
    });
  };

  const favoriteLabel = isFavorite
    ? format(copy.explore.removeFavorite, { title: article.title })
    : format(copy.explore.saveFavorite, { title: article.title });

  const trailSignals = loadTrailSignals();
  // T-FIX24: never offer a hop straight back to the story just left while
  // other stories can fill the two next-read cards.
  const avoidPrevious = previousArticleId ? [previousArticleId] : [];
  let related = relatedStories(article, READER_RELATED_COUNT, avoidPrevious);
  if (related.length === 0 && previousArticleId) {
    related = relatedStories(article);
  }
  const nextPicks = related.map((next) => ({
    article: next,
    reasonText: trailReasonText(explainStory(next, trailSignals).reason),
  }));
  const quizQuestions = quizForTier(article, readerTier);
  const weirdFact = article.weird_but_true?.trim();
  const quickFacts = factsWithoutSizeRepeats(article);
  // T-READER3a: a story with chunk_headings shows each short heading right
  // above its paragraph; a story without them keeps the single body paragraph.
  const chunkHeadings = (article.chunk_headings ?? [])
    .map((heading) => heading.trim())
    .filter(Boolean);
  const chunkParagraphs = readerBody(article, readerTier)
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const chunkedBody =
    chunkHeadings.length > 0 && chunkParagraphs.length > 0
      ? chunkParagraphs.map((text, index) => ({
          heading: chunkHeadings[index] ?? '',
          text,
        }))
      : null;

  return (
    <>
      <Modal
        variant="page"
        labelledBy="article-reader-title"
        onClose={onClose}
        resetKey={article.id}
        barClassName="reader__bar"
        topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-reader-back
            onClick={() => {
              playSound('tap');
              onClose();
            }}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.readerBack}</span>
          </button>

          <div className="reader__bar-tools">
            <button
              type="button"
              className="reader__tool"
              data-reader-favorite
              aria-pressed={isFavorite}
              aria-label={favoriteLabel}
              onClick={onToggleFavorite}
            >
              <Heart
                weight={isFavorite ? 'fill' : 'duotone'}
                aria-hidden="true"
                focusable="false"
              />
            </button>

            <div
              className="reader__size"
              ref={sizeRef}
              data-reader-size
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !sizeOpen) return;
                event.stopPropagation();
                setSizeOpen(false);
                sizeToggleRef.current?.focus();
              }}
            >
              <button
                type="button"
                ref={sizeToggleRef}
                className="reader__tool reader__size-toggle"
                data-reader-size-toggle
                aria-expanded={sizeOpen}
                aria-controls="reader-size-popover"
                aria-label={copy.explore.readerTextLabel}
                onClick={() => {
                  playSound('tap');
                  setSizeOpen((open) => !open);
                }}
              >
                <span aria-hidden="true">Aa</span>
              </button>

              {sizeOpen && (
                <div
                  id="reader-size-popover"
                  className="reader__size-pop"
                  data-reader-size-pop
                  role="group"
                  aria-label={copy.explore.readerTextLabel}
                >
                  <button
                    type="button"
                    className="reader__font-btn"
                    data-reader-font="smaller"
                    aria-label={copy.explore.readerTextSmaller}
                    disabled={clampedScale === 0}
                    onClick={() => applyScale(clampedScale - 1)}
                  >
                    <span aria-hidden="true">A−</span>
                  </button>
                  <span
                    className="reader__font-value"
                    data-reader-font-value
                    aria-live="polite"
                  >
                    {format(copy.explore.readerTextStep, {
                      step: clampedScale + 1,
                      total: READER_FONT_SCALES.length,
                    })}
                  </span>
                  <button
                    type="button"
                    className="reader__font-btn"
                    data-reader-font="larger"
                    aria-label={copy.explore.readerTextLarger}
                    disabled={clampedScale === lastScale}
                    onClick={() => applyScale(clampedScale + 1)}
                  >
                    <span aria-hidden="true">A+</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      }
    >
      <div
        ref={readerRef}
        className="reader"
        data-reader-scholar={scholarPreview ? 'true' : 'false'}
        style={{ '--reader-scale': scale } as CSSProperties}
      >
        <button
          type="button"
          className="reader__hero reader__hero--zoom"
          data-reader-photo-open
          aria-haspopup="dialog"
          aria-label={format(copy.explore.openPhoto, {
            title: article.title,
          })}
          onClick={() => {
            playSound('tap');
            void hapticTap();
            setPhotoOpen(true);
          }}
        >
          <img
            className="reader__photo"
            src={articlePhotoSrc(article)}
            alt={articlePhotoAlt(article)}
            width="800"
            height="533"
            decoding="async"
            style={photoFocusStyle(article)}
            data-reader-photo={article.id}
          />
          <span className="reader__zoom-hint" aria-hidden="true">
            <MagnifyingGlassPlus weight="bold" focusable="false" />
          </span>
        </button>
        <div className="story-column">
          <p
            className="overlay__eyebrow reader__eyebrow"
            data-reader-eyebrow
            data-category={article.category}
          >
            {copy.explore.categories[article.category]}
          </p>
          <h2
            className="overlay__title reader__title"
            id="article-reader-title"
          >
            {article.title}
          </h2>
          <p className="reader__hook">{article.hook}</p>
          {trailReason && (
            <p className="reader__reason" data-reader-reason>
              {trailReason}
            </p>
          )}

          <div className="reader__text" data-reader-text data-reader-tier={readerTier}>
            {chunkedBody ? (
              <div
                className="overlay__body reader__body reader__chunks"
                data-reader-body
              >
                {chunkedBody.map((section, index) => (
                  <div
                    key={`${article.id}-chunk-${index}`}
                    className="reader__chunk"
                    data-reader-chunk
                  >
                    {section.heading && (
                      <h3
                        className="reader__chunk-heading"
                        data-reader-chunk-heading
                      >
                        {section.heading}
                      </h3>
                    )}
                    <p className="reader__chunk-text">{section.text}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="overlay__body reader__body" data-reader-body>
                {readerBody(article, readerTier)}
              </p>
            )}

          <div className="reader__facts" data-reader-facts>
            <p className="story__facts-label">{copy.explore.factsLabel}</p>
            <ul className="story__facts">
              {article.size_it_up?.trim() && (
                <li
                  className="story__fact reader__size-it-up"
                  data-reader-size-it-up
                >
                  <span
                    className="reader__size-it-up-icon"
                    aria-hidden="true"
                  >
                    <Ruler weight="duotone" focusable="false" />
                  </span>
                  <span>{article.size_it_up.trim()}</span>
                </li>
              )}
              {quickFacts.map((fact) => (
                <li key={fact} className="story__fact">
                  {fact}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {weirdFact && (
          <section className="reader__weird" data-reader-weird>
            <button
              type="button"
              className="reader_
... [truncated]
```

## File: `src/components/QuickQuiz.tsx`
```tsx
/**
 * T-ARCH3b: Quick Quiz at the end of a story, moved out of ExploreShelf
 * without changing copy, markup or behavior.
 */
import { useState } from 'react';
import {
  ArrowClockwise,
  ArrowRight,
  CheckCircle,
  CursorClick,
  Star,
} from '@phosphor-icons/react';
import {
  earnStar,
  hasEarnedStar,
  type QuizQuestion,
} from '../content/explore';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { RexMascot } from './RexMascot';

/** One retry always changes the order so a kid never just replays positions. */
export function shuffleChoices(previous: number[]): number[] {
  const next = [...previous];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [next[index], next[swap]] = [next[swap], next[index]];
  }
  if (
    next.length > 1 &&
    next.every((value, index) => value === previous[index])
  ) {
    return [...next.slice(1), next[0]];
  }
  return next;
}

/**
 * Quick Quiz at the end of a story (T6a). Three calm questions, no timer and
 * no lost stars: a wrong pick shows the right answer plus a line from the
 * story, and the story star is saved the moment the last answer is picked.
 */
export function QuickQuiz({
  articleId,
  questions,
  onStarEarned,
}: {
  articleId: string;
  questions: QuizQuestion[];
  onStarEarned?: () => void;
}) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [orders, setOrders] = useState<number[][]>(() =>
    questions.map((question) => question.choices.map((_, index) => index)),
  );
  const [earnedNow, setEarnedNow] = useState(false);
  const [starSaved, setStarSaved] = useState(() => hasEarnedStar(articleId));

  const total = questions.length;
  const question = questions[questionIndex];
  const isLast = questionIndex === total - 1;
  const order =
    orders[questionIndex] ?? question.choices.map((_, index) => index);
  const answered = picked !== null;
  const correctOriginal = question.answer;
  const correctText = question.choices[correctOriginal];
  const pickedCorrect = answered && picked === correctOriginal;

  const choose = (originalIndex: number) => {
    if (answered) return;
    // Save on the third pick before any state change or animation can freeze.
    if (isLast) {
      earnStar(articleId);
      // T-FIX22: refresh the header star right away, while the story is open.
      onStarEarned?.();
      // T-SOUND1b: the star unlock is the one big win in a story, so play
      // the celebration earcon instead of a plain tap.
      playSound('celebration');
    } else {
      playSound(originalIndex === correctOriginal ? 'tap' : 'gentle-try-again');
    }
    void hapticTap();
    setPicked(originalIndex);
    if (isLast) {
      setStarSaved(true);
      setEarnedNow(true);
    }
  };

  const nextQuestion = () => {
    playSound('tap');
    void hapticTap();
    setQuestionIndex((index) => Math.min(index + 1, total - 1));
    setPicked(null);
  };

  const tryAgain = () => {
    playSound('tap');
    void hapticTap();
    setOrders((current) =>
      questions.map((item, index) => {
        const previous =
          current[index] ?? item.choices.map((_, choiceIndex) => choiceIndex);
        return shuffleChoices(previous);
      }),
    );
    setQuestionIndex(0);
    setPicked(null);
    setEarnedNow(false);
  };

  return (
    <section
      className="reader__quiz"
      data-reader-quiz
      aria-labelledby="reader-quiz-title"
    >
      <div className="reader__quiz-head">
        <h3 className="reader__quiz-title" id="reader-quiz-title">
          {copy.explore.quizTitle}
        </h3>
        <p className="reader__quiz-progress" data-quiz-progress>
          {format(copy.explore.quizProgress, {
            current: questionIndex + 1,
            total,
          })}
        </p>
      </div>

      {starSaved && !earnedNow && (
        <p className="reader__quiz-saved" data-quiz-saved>
          <Star weight="fill" aria-hidden="true" focusable="false" />
          <span>{copy.explore.quizSaved}</span>
        </p>
      )}

      <p
        className="reader__quiz-question"
        id="reader-quiz-question"
        data-quiz-question
      >
        {question.prompt}
      </p>

      <div
        className="reader__quiz-choices"
        role="group"
        aria-labelledby="reader-quiz-question"
      >
        {order.map((originalIndex) => {
          const isCorrect = originalIndex === correctOriginal;
          const state = !answered
            ? 'idle'
            : isCorrect
              ? 'correct'
              : originalIndex === picked
                ? 'wrong'
                : 'idle';
          const faded = answered && !isCorrect && originalIndex !== picked;
          return (
            <button
              key={question.choices[originalIndex]}
              type="button"
              className="reader__quiz-choice"
              data-quiz-choice
              data-choice-state={state}
              data-choice-faded={faded ? 'true' : undefined}
              disabled={answered}
              onClick={() => choose(originalIndex)}
            >
              <span>{question.choices[originalIndex]}</span>
              {answered && isCorrect && (
                <CheckCircle weight="fill" aria-hidden="true" focusable="false" />
              )}
              {state === 'wrong' && (
                <span className="reader__quiz-pick" data-quiz-pick>
                  <CursorClick
                    weight="duotone"
                    aria-hidden="true"
                    focusable="false"
                  />
                  <span>{copy.explore.quizYourPick}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {answered && (
        <div
          className="reader__quiz-feedback"
          data-quiz-feedback
          role="status"
          aria-live="polite"
        >
          <p
            className="reader__quiz-result"
            data-quiz-result={pickedCorrect ? 'correct' : 'wrong'}
          >
            {pickedCorrect
              ? copy.explore.quizCorrect
              : format(copy.explore.quizWrong, { answer: correctText })}
          </p>
          <p className="reader__quiz-why">
            <strong>{copy.explore.quizWhy}</strong> {question.because}
          </p>
        </div>
      )}

      {answered && !isLast && (
        <button
          type="button"
          className="wb-btn wb-btn--gold reader__quiz-next"
          data-quiz-next
          onClick={nextQuestion}
        >
          <span>{copy.explore.quizNext}</span>
          <ArrowRight weight="bold" aria-hidden="true" focusable="false" />
        </button>
      )}

      {answered && isLast && (
        <div className="reader__quiz-done" data-quiz-done>
          <div className="reader__quiz-celebrate" data-quiz-celebrate>
            <div className="reader__quiz-celebrate-body">
              <p className="reader__quiz-earned" data-quiz-earned>
                <Star weight="fill" aria-hidden="true" focusable="false" />
                <span>{copy.explore.quizEarned}</span>
              </p>
            </div>
            {/* T-MASCOT1c: Rex celebrates only when the star just unlocked. */}
            {earnedNow && (
              <RexMascot pose="celebrating" className="rex--quiz" />
            )}
          </div>
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__quiz-retry"
            data-quiz-retry
            onClick={tryAgain}
          >
            <ArrowClockwise weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.quizTryAgain}</span>
          </button>
        </div>
      )}
    </section>
  );
}

```

## File: `src/components/StoryFactCard.tsx`
```tsx
import {
  articlePhotoAlt,
  articlePhotoFile,
  articlePhotoSrc,
  type ExploreArticle,
} from '../content/explore';
import { FactCardForm } from './FactCardForm';

type StoryFactCardProps = {
  article: ExploreArticle;
  onClose: () => void;
  onSaved: () => void;
};

/**
 * T9c-3a: `Make a fact card` at the end of a story opens the shared Fact Card
 * sheet already filled in from the story. Back closes this dialog one level
 * and returns to the story.
 */
export function StoryFactCard({
  article,
  onClose,
  onSaved,
}: StoryFactCardProps) {
  return (
    <FactCardForm
      variant="story"
      open
      category={article.category}
      initialName={article.title}
      initialHabitat={article.habitat ?? ''}
      initialFact={article.facts[0] ?? ''}
      facts={article.facts}
      photo={{
        src: articlePhotoSrc(article),
        alt: articlePhotoAlt(article),
        file: articlePhotoFile(article),
      }}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

```

## File: `src/components/ExploreTrail.tsx`
```tsx
import { ArrowRight, CheckCircle, Heart } from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import { articlePhotoSrc } from '../content/explore';
import { trailReasonText, type TrailPick } from '../content/recommend';
import { copy, format } from '../i18n';

type ExploreTrailProps = {
  pickedForYou: TrailPick[];
  favorites: string[];
  readIds: string[];
  onOpen: (
    articleId: string,
    reasonText: string,
    tapped: HTMLElement | null,
  ) => void;
  onToggleFavorite: (articleId: string) => void;
};

/**
 * T-ARCH4: the "Picked for you" trail row, moved out of ExploreShelf so the
 * shelf component stays under 1000 lines. Same markup and behavior.
 */
export function ExploreTrail({
  pickedForYou,
  favorites,
  readIds,
  onOpen,
  onToggleFavorite,
}: ExploreTrailProps) {
  return (
    <section
      className="shelf-trail"
      data-picked-for-you
      aria-labelledby="shelf-trail-label"
    >
      <p className="shelf-trail__label" id="shelf-trail-label">
        {copy.explore.pickedForYou}
      </p>
      <ul className="shelf-trail__list">
        {pickedForYou.map((pick) => {
          const article = pick.article;
          const reasonText = trailReasonText(pick.reason);
          const saved = favorites.includes(article.id);

          return (
            <li
              key={article.id}
              className="shelf-trail-card"
              data-trail-card={article.id}
              data-category={article.category}
            >
              <button
                type="button"
                className="shelf-trail-card__open"
                data-trail-open={article.id}
                aria-haspopup="dialog"
                onClick={(event) =>
                  onOpen(article.id, reasonText, event.currentTarget)
                }
              >
                <span className="shelf-trail-card__media">
                  <img
                    className="shelf-trail-card__photo"
                    src={articlePhotoSrc(article)}
                    alt=""
                    width="800"
                    height="533"
                    loading="lazy"
                    decoding="async"
                    style={photoFocusStyle(article)}
                    data-trail-photo={article.id}
                  />
                  {readIds.includes(article.id) && (
                    <span
                      className="shelf-read-stamp"
                      data-read-stamp={article.id}
                      aria-hidden="true"
                    >
                      <CheckCircle weight="fill" focusable="false" />
                      <span>{copy.explore.readStamp}</span>
                    </span>
                  )}
                </span>
                <span className="shelf-trail-card__badge">
                  {copy.explore.categories[article.category]}
                </span>
                <span className="shelf-trail-card__title">
                  {article.title}
                </span>
                <span className="shelf-trail-card__reason" data-trail-reason>
                  {reasonText}
                </span>
                <span className="shelf-trail-card__more" aria-hidden="true">
                  {copy.explore.openStory}
                  <ArrowRight weight="bold" focusable="false" />
                </span>
                {readIds.includes(article.id) && (
                  <span className="sr-only">
                    {copy.explore.readStampSpoken}
                  </span>
                )}
              </button>

              <button
                type="button"
                className="wb-btn wb-btn--ghost shelf-card__fav"
                data-trail-favorite={article.id}
                aria-pressed={saved}
                aria-label={
                  saved
                    ? format(copy.explore.removeFavorite, {
                        title: article.title,
                      })
                    : format(copy.explore.saveFavorite, {
                        title: article.title,
                      })
                }
                onClick={() => onToggleFavorite(article.id)}
              >
                <Heart
                  weight={saved ? 'fill' : 'duotone'}
                  aria-hidden="true"
                  focusable="false"
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

```

## File: `e2e/explore.spec.ts`
```ts
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  DISCOVERY_ROTATION,
  EXPLORE_CATEGORIES,
  READER_RELATED_COUNT,
  STARTER_ARTICLES,
  markStoryRead,
  relatedStories,
  todaysDiscovery,
} from '../src/content/explore';
import { factsWithoutSizeRepeats } from '../src/content/articleText';
import {
  leastExploredCategory,
  pickSurpriseRecommendation,
  recommendStories,
  scoreCandidates,
  trailReasonText,
} from '../src/content/recommend';
import {
  BADGES_KEY,
  BADGE_RULES,
  WELCOME_KEY,
  buildStarChart,
  calculateProgress,
  evaluateBadges,
  nextBadge,
  uncelebratedBadges,
  visibleBadges,
  welcomeForDay,
  type ProgressReport,
  type ProgressSnapshot,
} from '../src/content/progress';
import {
  birthdayInfo,
  daysBetween,
  daysInMonth,
  factForDate,
} from '../src/content/daysOld';
import { format } from '../src/i18n';
import { VISIBLE_TAB_IDS } from '../src/tabs';
import {
  PHONE,
  TABLET,
  computedToken,
  contrastRatio,
  copy,
  reloadSettled,
  seedKidMode,
} from './helpers';

// ---- Explore, reader and overlays (merged from e2e/explore.spec.ts) ----
{
/** Escapes visible copy so it can be matched inside an accessible-name RegExp. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Checks a reader body against story text, with or without chunk headings. */
async function expectReaderBody(reader: Locator, text: string): Promise<void> {
  const body = reader.locator('[data-reader-body]');
  const chunkTexts = body.locator('.reader__chunk-text');
  if ((await chunkTexts.count()) > 0) {
    const paragraphs = text
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean);
    await expect(chunkTexts).toHaveCount(paragraphs.length);
    for (let index = 0; index < paragraphs.length; index += 1) {
      await expect(chunkTexts.nth(index)).toHaveText(paragraphs[index]);
    }
    return;
  }
  await expect(body).toHaveText(text);
}

test.describe('WonderBook explore feature', () => {
  test.beforeEach(async ({ page }) => {
    await seedKidMode(page);
  });

  test('leads Explore with a framed real-photo discovery and no parent marketing', async ({
    page,
  }) => {
    const discovery = todaysDiscovery();
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    await expect(hero).toBeVisible();

    const photo = hero.getByRole('img', { name: discovery.photoAlt });
    await expect(photo).toBeVisible();
    const photoInfo = await photo.evaluate((node) => {
      const img = node as HTMLImageElement;
      const style = getComputedStyle(img);
      return {
        loaded: img.complete && img.naturalWidth > 0,
        radius: style.borderRadius,
      };
    });
    expect(photoInfo.loaded).toBe(true);
    expect(photoInfo.radius).toBe('50%');

    await expect(
      hero.getByRole('button', { name: copy.discovery.cta }),
    ).toBeVisible();

    const nav = page.getByRole('navigation', { name: copy.tabs.label });
    await expect(nav.locator('.wb-medallion')).toHaveCount(
      VISIBLE_TAB_IDS.length,
    );
    await expect(page.locator('.wb-hero-frame')).toBeVisible();

    for (const phrase of [
      '100% offline',
      'Offline field guide',
      'No ads',
      'Shelf being stocked',
    ]) {
      await expect(page.getByText(phrase, { exact: false })).toHaveCount(0);
    }
  });

  test('phone drops the old page title so search leads Explore under one h1', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    const discovery = todaysDiscovery();
    await page.goto('/');

    // The redundant "Explore" kicker, title and blurb are gone, so the search
    // bar and first story row move up on a phone.
    await expect(page.locator('.panel__head')).toHaveCount(0);
    await expect(page.getByText(copy.tabs.explore.blurb)).toHaveCount(0);

    // One visually hidden h1 for assistive tech, then the visible h2.
    const h1 = page.locator('#tab-title-explore');
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText(copy.tabs.explore.title);
    const srStyle = await h1.evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        position: style.position,
        width: style.width,
        height: style.height,
        overflow: style.overflow,
        clipPath: style.clipPath,
      };
    });
    expect(srStyle).toEqual({
      position: 'absolute',
      width: '1px',
      height: '1px',
      overflow: 'hidden',
      clipPath: 'inset(50%)',
    });
    await expect(
      page.getByRole('heading', { level: 2, name: discovery.title }),
    ).toBeVisible();

    const structure = await page.locator('h1, h2, h3').evaluateAll((nodes) =>
      nodes.map((node) => ({
        level: node.tagName,
        text: (node.textContent ?? '').trim(),
      })),
    );
    expect(structure.filter((item) => item.level === 'H1')).toHaveLength(1);
    const h1Index = structure.findIndex((item) => item.level === 'H1');
    const h2Index = structure.findIndex((item) => item.level === 'H2');
    expect(structure[h1Index]).toMatchObject({
      level: 'H1',
      text: copy.tabs.explore.title,
    });
    expect(h2Index).toBeGreaterThan(h1Index);
    expect(structure[h2Index]).toMatchObject({
      level: 'H2',
      text: discovery.title,
    });

    // Search sits directly under the discovery banner, above the cards.
    const heroBox = await page.locator('[data-discovery-hero]').boundingBox();
    const searchBox = await page
      .locator('[data-explore-shelf] form')
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(searchBox).not.toBeNull();
    expect(searchBox!.y).toBeGreaterThanOrEqual(heroBox!.y + heroBox!.height - 1);
  });

  test('discovery banner stays compact so stories show above the fold', async ({
    page,
  }, testInfo) => {
    const discovery = todaysDiscovery();
    await page.goto('/');

    const hero = page.locator('[data-discovery-hero]');
    await expect(hero).toBeVisible();
    const heroBox = await hero.boundingBox();
    const photoBox = await hero
      .getByRole('img', { name: discovery.photoAlt })
      .boundingBox();
    const titleBox = await hero.locator('.hero-card__title').boundingBox();
    const ctaBox = await hero
      .getByRole('button', { name: copy.discovery.cta })
      .boundingBox();
    expect(heroBox).not.toBeNull();
    expect(photoBox).not.toBeNull();
    expect(titleBox).not.toBeNull();
    expect(ctaBox).not.toBeNull();

    // The banner stays a card with a 56px Read story target.
    expect(ctaBox!.height).toBeGreaterThanOrEqual(56);

    if (testInfo.project.name === 'phone') {
      // T-POLISH4a: phones stack text above a full-width button beside the 80px photo.
      expect(photoBox!.width).toBeLessThanOrEqual(84);
      expect(photoBox!.x + photoBox!.width).toBeLessThanOrEqual(titleBox!.x + 1);
      expect(titleBox!.y + titleBox!.height).toBeLessThanOrEqual(ctaBox!.y + 1);
      expect(ctaBox!.width).toBeGreaterThanOrEqual(heroBox!.width - 50);
      expect(heroBox!.height).toBeLessThanOrEqual(220);
      // T-POLISH5: slim header, one-line app name and no tagline on phones.
      const bar = await page.locator('.topbar').boundingBox();
      expect(bar!.height).toBeLessThanOrEqual(64);
      await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);

      // The first story card peeks above the bottom bar on a 390x844 phone.
      const navBox = await page.locator('.tabbar').boundingBox();
      const firstCardBox = await page
        .locator('[data-article-card]')
        .first()
        .boundingBox();
      expect(navBox).not.toBeNull();
      expect(firstCardBox).not.toBeNull();
      expect(firstCardBox!.y).toBeLessThan(navBox!.y);
      expect(navBox!.y - firstCardBox!.y).toBeGreaterThanOrEqual(56);
    } else {
      // Tablet keeps the roomy Discovery card with its large framed photo.
      expect(heroBox!.height).toBeGreaterThanOrEqual(200);
      expect(photoBox!.width).toBeGreaterThanOrEqual(150);
      expect(photoBox!.x + photoBox!.width).toBeLessThanOrEqual(titleBox!.x + 1);
      expect(titleBox!.y + titleBox!.height).toBeLessThanOrEqual(ctaBox!.y + 1);
      // T-POLISH5: the same slim 64px header on tablets, tagline removed.
      const bar = await page.locator('.topbar').boundingBox();
      expect(bar!.height).toBeLessThanOrEqual(64);
      await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);
    }
  });

  test('Discovery text never overlaps the Read story button on small phones', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'phone layout only');
    const discovery = todaysDiscovery();

    for (const viewport of [
      { width: 360, height: 740 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/');
      const hero = page.locator('[data-discovery-hero]');
      await expect(hero).toBeVisible();

      const box = async (selector: string) => {
        const value = await hero.locator(selector).boundingBox();
        expect(value, selector).not.toBeNull();
        return value!;
      };
      const card = (await hero.boundingBox())!;
      const photo = (await hero
        .getByRole('img', { name: discovery.photoAlt })
        .boundingBox())!;
      const eyebrow = await box('.hero-card__eyebrow');
      const title = await box('.hero-card__title');
      const hook = await box('.hero-card__hook');
      const cta = (await hero
        .getByRole('button', { name: copy.discovery.cta })
        .boundingBox())!;

      // Eyebrow, title and hook all finish above the button at both widths.
      for (const textBox of [eyebrow, title, hook]) {
        expect(textBox.y + textBox.height).toBeLessThanOrEqual(cta.y + 0.5);
        expect(textBox.x).toBeGreaterThanOrEqual(card.x);
        expect(textBox.x + textBox.width).toBeLessThanOrEqual(
          card.x + card.width + 0.5,
        );
      }
      expect(title.y).toBeGreaterThanOrEqual(eyebrow.y + eyebrow.height - 0.5);
      expect(hook.y).toBeGreaterThanOrEqual(title.y + title.height - 0.5);
      expect(photo.x + photo.width).toBeLessThanOrEqual(eyebrow.x + 0.5);
      expect(photo.y + photo.height).toBeLessThanOrEqual(cta.y + 0.5);

      // Photo is 80px and Read story spans the full inner card width.
      expect(photo.width).toBeGreaterThanOrEqual(79);
      expect(photo.width).toBeLessThanOrEqual(81);
      const inset = await hero.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          left: parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth),
          right:
            parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth),
        };
      });
      expect(cta.x).toBeLessThanOrEqual(card.x + inset.left + 1);
      expect(cta.x + cta.width).toBeGreaterThanOrEqual(
        card.x + card.width - inset.right - 1,
      );
      expect(cta.height).toBeGreaterThanOrEqual(56);

      // No sideways overflow and no truncated tagline on narrow phones.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);

      // An empty favorites count stays hidden until a story is hearted.
      await expect(page.locator('.shelf__fav-count')).toHaveCount(0);
    }
  });

  test('a new kid sees shelf sizes with no zeros and a star with no number', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    await expect(shelf).toBeVisible();
    await expect(
      shelf.locator('[data-shelf-read-progress="all"]'),
    ).toHaveText(`${STARTER_ARTICLES.length} stories`);
    for (const category of EXPLORE_CATEGORIES) {
      const total = STARTER_ARTICLES.filter(
        (article) => article.category === category,
      ).length;
      await expect(
        shelf.locator(`[data-shelf-read-progress="${category}"]`),
      ).toHaveText(`${total} stories`);
    }
    for (const count of await shelf.locator('.shelf-cat__count').allTextContents()) {
      expect(count).not.toMatch(/^0\b/);
      expect(count).not.toContain('0 of');
    }

    // The header star hides its number until the first quiz star is earned.
    const trigger = page.locator('[data-trophies-trigger]');
    await expect(trigger).toHaveAttribute('data-star-count', '0');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveCount(0);
    await expect(trigger).toHaveAttribute('aria-label', copy.trophies.openEmpty);
    await expect(trigger).toHaveAccessibleName(copy.trophies.openEmpty);

    // At 390px and 1024px the WonderBook name stays beside the medallion;
    // under 380px only the brass book medallion remains.
    await expect(page.locator('.wordmark__name')).toBeVisible();
    await expect(page.locator('.wordmark__name')).toHaveText(copy.app.name);
    if (testInfo.project.name === 'phone') {
      await page.setViewportSize({ width: 360, height: 740 });
      await expect(page.locator('.wordmark__text')).toBeHidden();
      await expect(page.locator('.wordmark__mark')).toBeVisible();
      const mark = (await page.locator('.wordmark__mark').boundingBox())!;
      expect(Math.round(mark.width)).toBe(44);
      expect(Math.round(mark.height)).toBe(44);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    }

    // Once a quiz star is saved the number appears beside the star.
    await page.addInitScript(() => {
      if (window.localStorage.getItem('wonderbook.stars.v1')) return;
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify(['blue-whale']),
      );
    });
    await reloadSettled(page);
    await expect(trigger).toHaveAttribute('data-star-count', '1');
    await expect(trigger.locator('.trophies-trigger__count')).toHaveText('1');
    await expect(trigger).toHaveAttribute(
      'aria-label',
      copy.trophies.openOne,
    );

    // A saved star for a story not on the device does not count (T-FIX41a).
    await page.evaluate(() => {
      window.localStorage.setItem(
        'wonderbook.stars.v1',
        JSON.stringify({
          version: 1,
          stars: ['story-from-a-pack-not-loaded'],
        }),
      );
    });
    await reloadSettled(page);
    await expect(trigger).toHaveAttribute('data-star-count', '0');
  });

  test('Dinosaurs shelf opens its 15 stories and a dinosaur story on phone and tablet', async ({
    page,
  }) => {
    await page.goto('/');

    const shelf = page.locator('[data-explore-shelf]');
    const dinoChip = shelf.locator('.shelf-cat[data-category="dinosaurs"]');
    await expect(dinoChip).toBeVisible();
    await expect(
   
... [truncated]
```
