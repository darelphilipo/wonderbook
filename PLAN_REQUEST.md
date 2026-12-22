# PLAN REQUEST — T-SCALE2b-3

> **Why Autopilot Paused:** Refactor Explore to use index.json only and lazy-load story bodies and search indexes across >5 core files (explore.ts, storyLoader.ts, storySearch.ts, ExploreShelf.tsx, ArticleReader.tsx, recommend.ts, StoryFactCard.tsx)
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
- **Story files:** `build-story-files.mjs` + `build-search-index.mjs` (shared options) write pack JSON; loaders cache.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-SCALE2b-3 (Explore Uses the Index Only):** `explore.ts` imports `index.json` only; `STARTER_ARTICLES` becomes `StoryIndexEntry[]`; Search loads index on focus or existing query with title/hook/tags/search_words fallback; cards call `loadStory(id)` and open reader at once with calm body block, guard stale loads, restore scroll after body; preload Discovery and Keep exploring. Dual-viewport tests incl. delayed and 404 story files + Back.
- [ ] **T-SCALE2b-4 (Fact Card, Size Check & Tidy):** Story fact card reads facts/at_a_glance/habitat from loaded `StoryBody`; lower JS size-limit by 60 KB gzipped; smoke checks main JS omits known blue-whale body text; remove leftover articles.json reads in `src/`; update CONTEXT.md. Tests: fact card from open story on phone and tablet; build + smoke pass.
- [ ] **T-SCALE3a (Shelf List in One Place):** Do after T-SCALE1. The 4 shelves are hard-coded in `src/content/explore.ts` (shelf list, speed shelves, search aliases) and `src/content/progress.ts` (progress shelves, one expert badge per shelf). Add `src/content/shelves.ts` with one entry per shelf: id, label key, color token, icon, `speed` true or false, search aliases. Make explore.ts and progress.ts read from it, so adding a shelf is one entry plus its `en.json` labels and color token. Refactor only: no visible change, same ids and order. Test: a unit test that feeds the badge and progress builders a shelf list with a fifth test shelf gets one more shelf badge and one more progress row, with no other code change.
- [ ] **T-SCALE3b (Shelf Colors From the Shelf List):** Do after T-SCALE3a. About 38 rules in `src/styles/*.css` style each shelf by name. Give each shelf one color token in `tokens.css` and set `--shelf-color` (and its light tint) on the element from `shelves.ts`, so the CSS has one rule per part instead of one per shelf. Refactor only: colors on screen stay the same. Tests: shelf chips, cards and reader badges keep today's computed colors on phone and tablet.
- [ ] **T-SCALE4a (Badge Goals That Stay Reachable):** Do after T-SCALE3a. With 100+ stories per shelf, `*-expert` (read every story on a shelf) becomes out of reach, against DESIGN_SYSTEM Always Show the Next Step. Change shelf badges to `Read 10 stories on a shelf` (or all of them while a shelf has fewer than 10), generated from `shelves.ts`. Add story-count tiers 100 and 250 that wait until the app ships enough stories (the existing rule). Badges already earned stay earned with their dates. Update badge copy in `en.json` (short kid words, no em dashes). Tests: the 10-story rule, a shelf with 6 stories, earned badges kept after the change, the next-step line for each badge.
- [ ] **T-LEVEL1a (Level Math & Names):** Do after T-SCALE4a. Add `src/content/levels.ts` (plain functions, no React). XP comes only from learning, each counted once per story that still exists: 10 for a story read, 5 for a quiz star, 5 for a longer story read (from the saved read, star and longer story ids). XP needed for a level is `Math.round(15 * (level - 1) ** 1.4)`, capped at Level 100: Level 2 after the first story, Level 10 at 325 XP (about 17 stories), about Level 23 with all 60 stories done, Level 100 at 9,332 XP (about 467 fully done stories). Return the level, XP into this level, XP for the next level and `storiesToNext` (remaining XP divided by 10, rounded up). Ten titles, one per 10 levels, in `src/i18n/en.json`: Curious Cub, Trail Finder, Fact Hunter, Nature Detective, Map Maker, Star Gazer, Wise Owl, Expedition Leader, Grand Discoverer, WonderBook Legend (never `Explorer` or `Scholar`, which are reading level names). The level never goes down: save the highest level reached in `wonderbook.level.v1` (`{ highest, celebrated }`) and show the larger of saved and computed, so removing a story never lowers it. No migration: existing kids get their level from data already saved. Tests: the curve values above, each title band, `storiesToNext`, a seeded 200-step run where XP only grows and the level never drops, and a removed story not lowering the shown level.
- [ ] **T-LEVEL1b (Level Bar in My Trophies):** Do after T-LEVEL1a. Replace the Star Chart in `MyTrophies.tsx` with a level card at the top: a big star medallion with the level number, the title, a bar showing XP into this level, and `3 more stories to Level 12` (one and many forms). When the kid comes back from a story with new XP, the bar fills with a short animation (none with reduced motion). A new level shows the existing badge celebration card once (`Level 12! You are a Trail Finder now.`), then saves `celebrated`; it waits like badges do and never blocks a story. The header star button shows the level number with the label `Level 12` instead of the quiz star count; quiz stars still show per story in the reader and as a My Trophies stat. Remove Star Chart code and copy that nothing else uses. Copy in `src/i18n/en.json`, short kid words, no em dashes. Add the level card to `e2e/design-rules.spec.ts`. Tests on phone and tablet: seeded data shows the right level, title and stories to next; the bar fills after reading a story; a level-up card shows once and Back closes it one level; reduced motion has no bar animation.
- [ ] **T-JOY1 (Small Confetti for Badges & Level Ups):** Do after T-LEVEL1b. In `src/components/BadgeCelebration.tsx` only, add one short `canvas-confetti` burst (ISC, about 4 KB) when a new badge, trophy or level-up card (T-LEVEL1b) is shown: one burst, at most 60 pieces, gone within 2 seconds, colors from the DESIGN_SYSTEM jewel tones, `disableForReducedMotion: true`, and the confetti canvas never blocks taps (`pointer-events: none`). Never on story reads, quiz answers or any other screen, so the app stays calm. Keep under the T-PERF1 size budget. Te
... [truncated]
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
import { mapStoryBody, type StoryBodySource } from './storyLoader';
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

/**
 * Lightweight fields shown on cards, Today's Discovery, Picked for you and
 * search, kept in `index.json` so the main bundle stays small.
 */
export type StoryIndexEntry = {
  id: string;
  category: ExploreCategory;
  /** Content tier from the manifest; cold-start Trail picks show `iconic`. */
  tier?: ExploreTier;
  title: string;
  hook: string;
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
  /** Short topic tags shared with the manifest for the Wonder Trail engine. */
  tags?: string[];
  /**
   * Optional next-read ids for the "Keep exploring" cards at the end of the
   * reader. Unknown ids are skipped and any empty slot fills from the shelf,
   * so a story always offers two real next reads.
   */
  related?: string[];
  /**
   * Extra words a kid might type into search, such as `t rex`, `trex` or
   * `lightning bug` (T-SEARCH1a). Search only: never shown on a card or in the
   * reader.
   */
  search_words?: string[];
};

/** The reading text and reader extras stored in `stories/<id>.json`. */
export type StoryBody = {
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
};

/** Index fields plus story text for the reader and fact card. */
export type ExploreArticle = StoryIndexEntry & StoryBody;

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

type StarterPackArticle = StoryBodySource & {
  id: string;
  category: ExploreCategory;
  tier?: ExploreTier;
  title: string;
  hook: string;
  photoAlt?: string;
  photoFocus?: string;
  related_ids?: string[];
  tags?: string[];
  search_words?: string[];
};

const STARTER_PACK_ARTICLES = starterPack.articles as StarterPackArticle[];

/**
 * Maps one story from `public/packs/starter/articles.json` to the app's
 * synchronous `ExploreArticle` shape. All 60 Starter stories ship across the
 * Animals, Space, History and Dinosaurs shelves (15 each). The body fields go
 * through `mapStoryBody` so story files and the seed share one mapper.
 */
function mapStarterPackArticle(article: StarterPackArticle): ExploreArticle {
  return {
    id: article.id,
    category: article.category as ExploreCategory,
    title: article.title,
    hook: article.hook,
    photo: `${article.id}.webp`,
    ...(article.photoAlt ? { photoAlt: article.photoAlt } : {}),
    ...(article.photoFocus ? { photoFocus: article.photoFocus } : {}),
    ...(article.related_ids?.length ? { related: article.related_ids } : {}),
    ...(article.tier ? { tier: article.tier } : {}),
    ...(article.tags?.length ? { tags: article.tags } : {}),
    ...(article.search_words?.length
      ? { search_words: article.search_words }
      : {}),
    ...mapStoryBody(article),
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
  return value.filter((id): id is string => {
    if (typeof id !== 'string' || !id.trim() || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Every story star saved on this device, including pack ids not loaded now. */
export function loadStarIds(): string[] {
  const parsed = loadStoredJson(STARS_KEY);
  if (Array.isArray(parsed)) return cleanStarIds(parsed);
  if (parsed && typeof parsed === 'object') {
    return cleanStarIds((parsed as Partial<StarStore>).stars);
  }
  return [];
}

/** Saved quiz star ids that match a story 
... [truncated]
```

## File: `src/content/storyLoader.ts`
```ts
/**
 * T-SCALE2b-1: local story text loader. The app keeps only the lightweight
 * index in the main bundle and reads each story file from
 * `public/packs/starter/stories/<id>.json` once. These are local files bundled
 * in the app, so everything stays offline. A missing or bad file rejects with
 * a clear error and leaves the pending map so a later tap can retry.
 */
import type {
  AtAGlanceEntry,
  GlossaryEntry,
  QuizQuestion,
  StoryBody,
  StoryGuess,
} from './explore';

/** Raw story fields stored in `stories/<id>.json` (everything but the index). */
export type StoryBodySource = {
  habitat?: string;
  body: string;
  scholarBody: string;
  chunk_headings?: string[];
  size_it_up?: string;
  weird_but_true?: string;
  guess?: StoryGuess;
  at_a_glance?: AtAGlanceEntry[];
  facts: string[];
  word_to_know?: GlossaryEntry | GlossaryEntry[];
  mystery?: string;
  quiz?: QuizQuestion[];
};

/** One pending or resolved load per story id. Failed loads are removed. */
const STORY_PROMISES = new Map<string, Promise<StoryBody>>();

/** Stories whose text is ready, for the synchronous `peekStory` read. */
const STORY_CACHE = new Map<string, StoryBody>();

/**
 * Maps a raw story body to the app's `StoryBody` shape. Shared with
 * `explore.ts` so the synchronous seed and loaded story files stay in step.
 */
export function mapStoryBody(article: StoryBodySource): StoryBody {
  const word = article.word_to_know;
  const glossary = Array.isArray(word) ? word : word ? [word] : undefined;
  return {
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
    quiz: article.quiz ?? [],
  };
}

/** Local story file path, using the same asset base as story photos. */
function storyUrl(id: string): string {
  const base = import.meta.env?.BASE_URL ?? '/';
  return `${base}packs/starter/stories/${encodeURIComponent(id)}.json`;
}

function validateStory(id: string, value: unknown): StoryBodySource {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Story "${id}" is not a JSON object.`);
  }
  const raw = value as Record<string, unknown>;
  if (typeof raw.body !== 'string' || !raw.body.trim()) {
    throw new Error(`Story "${id}" is missing its Explorer text.`);
  }
  if (typeof raw.scholarBody !== 'string' || !raw.scholarBody.trim()) {
    throw new Error(`Story "${id}" is missing its Scholar text.`);
  }
  if (!Array.isArray(raw.facts)) {
    throw new Error(`Story "${id}" is missing its facts list.`);
  }
  if (raw.quiz !== undefined) {
    if (!Array.isArray(raw.quiz)) {
      throw new Error(`Story "${id}" has a bad quiz list.`);
    }
    for (const item of raw.quiz) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error(`Story "${id}" has a bad quiz question.`);
      }
      const quiz = item as Partial<QuizQuestion>;
      if (
        !Array.isArray(quiz.choices) ||
        quiz.choices.length === 0 ||
        typeof quiz.answer !== 'number' ||
        !Number.isInteger(quiz.answer) ||
        quiz.answer < 0 ||
        quiz.answer >= quiz.choices.length
      ) {
        throw new Error(
          `Story "${id}" has a quiz question without valid choices and an answer.`,
        );
      }
    }
  }
  return raw as unknown as StoryBodySource;
}

async function fetchStory(id: string): Promise<StoryBody> {
  const response = await fetch(storyUrl(id));
  if (!response.ok) {
    throw new Error(`Story "${id}" was not found (HTTP ${response.status}).`);
  }
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    throw new Error(`Story "${id}" is not valid JSON.`);
  }
  return mapStoryBody(validateStory(id, value));
}

/** Loads one story body once and reuses the same promise per id. */
export function loadStory(id: string): Promise<StoryBody> {
  const pending = STORY_PROMISES.get(id);
  if (pending) return pending;
  const request = fetchStory(id)
    .then((body) => {
      STORY_CACHE.set(id, body);
      return body;
    })
    .catch((error: unknown) => {
      STORY_PROMISES.delete(id);
      throw error;
    });
  STORY_PROMISES.set(id, request);
  return request;
}

/** Returns a story body that is already loaded, without starting a fetch. */
export function peekStory(id: string): StoryBody | undefined {
  return STORY_CACHE.get(id);
}

/** Starts loading a story ahead of time; errors are swallowed. */
export function preloadStory(id: string): void {
  void loadStory(id).catch(() => undefined);
}

```

## File: `src/content/storySearch.ts`
```ts
/**
 * T-SEARCH1b / T-SCALE2b-2: ranked story search built on MiniSearch (MIT,
 * bundled, no network). The index is plain data with no React, so
 * `filterArticles` in `explore.ts` can keep one search entry point for the
 * shelf, the reader and the empty-search help.
 *
 * Fields, boosts and match rules live in `searchOptions.json`, shared with
 * `scripts/build-search-index.mjs` so the prebuilt pack indexes and the
 * in-memory index always agree. Title 3, search words 2, tags and hook 1.5,
 * facts, glossary words and the reading-level body 1. A word start of 3 or
 * more letters matches (`ant` never lands on `elephants`), and a word of 4 or
 * more letters also forgives one small typo (fuzzy 0.2), so `pengin` finds
 * Emperor Penguin and `wale` still finds Blue Whale.
 */
import MiniSearch from 'minisearch';
import type { ReadingLevel } from '../storage/preferences';
import type { ExploreArticle } from './explore';
import searchOptions from './searchOptions.json' with { type: 'json' };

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

/** MiniSearch constructor options shared with the index builder. */
const SEARCH_OPTIONS = {
  idField: searchOptions.idField,
  fields: [...searchOptions.fields],
  storeFields: [...searchOptions.storeFields],
};

const SEARCH_BOOST: Record<string, number> = searchOptions.boost;

const SEARCH_COMBINE_WITH = searchOptions.combineWith as
  | 'AND'
  | 'OR'
  | 'AND_NOT';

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
  const index = new MiniSearch<StorySearchDoc>(SEARCH_OPTIONS);
  index.addAll(
    articles.map((article) => searchDoc(article, bodyFor(article))),
  );
  return index;
}

/** Local search index file path for one reading level. */
function storySearchUrl(level: ReadingLevel): string {
  const base = import.meta.env?.BASE_URL ?? '/';
  return `${base}packs/starter/search-${level}.json`;
}

async function fetchStorySearch(level: ReadingLevel): Promise<StorySearch> {
  const response = await fetch(storySearchUrl(level));
  if (!response.ok) {
    throw new Error(
      `Search index "${level}" was not found (HTTP ${response.status}).`,
    );
  }
  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Search index "${level}" is not valid JSON.`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Search index "${level}" is not a JSON object.`);
  }
  const documentIds = (parsed as { documentIds?: unknown }).documentIds;
  if (
    !documentIds ||
    typeof documentIds !== 'object' ||
    Array.isArray(documentIds)
  ) {
    throw new Error(`Search index "${level}" has no document ids.`);
  }
  return MiniSearch.loadJSON<StorySearchDoc>(text, SEARCH_OPTIONS);
}

/** One pending or resolved search index per reading level. */
const SEARCH_PROMISES = new Map<ReadingLevel, Promise<StorySearch>>();

/**
 * T-SCALE2b-2: loads one reading level's prebuilt search index once and
 * caches the same promise per level. A failed load is removed so a later focus
 * or query can retry.
 */
export function loadStorySearch(level: ReadingLevel): Promise<StorySearch> {
  const pending = SEARCH_PROMISES.get(level);
  if (pending) return pending;
  const request = fetchStorySearch(level).catch((error: unknown) => {
    SEARCH_PROMISES.delete(level);
    throw error;
  });
  SEARCH_PROMISES.set(level, request);
  return request;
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
    prefix: (term: string) => term.length >= searchOptions.prefixMinLength,
    fuzzy: (term: string) =>
      term.length >= searchOptions.fuzzyMinLength
        ? searchOptions.fuzzyRatio
        : false,
    combineWith: SEARCH_COMBINE_WITH,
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

## File: `src/content/recommend.ts`
```ts
/**
 * Wonder Trail engine (T-RECO1).
 *
 * Pure local scoring for unread stories from the kid's own on-device records:
 * finished reads (`wonderbook.read.v1`), hearts (`wonderbook.favorites.v1`)
 * and quiz stars (`wonderbook.stars.v1`). No network, no accounts and no new
 * tracking. T-RECO2 wires these picks and reasons into Explore and the reader.
 */

import { copy, format } from '../i18n';
import { loadStoredJson, saveStoredJson } from '../storage/kidProgress';
import {
  EXPLORE_CATEGORIES,
  STARTER_ARTICLES,
  loadFavorites,
  loadReadIds,
  loadStarIds,
  type ExploreArticle,
  type ExploreCategory,
} from './explore';

export const SURPRISE_KEY = 'wonderbook.surprise.v1';
export const TRAIL_RECENT_READ_LIMIT = 5;
export const TRAIL_PICK_LIMIT = 3;

/** Score weights from the T-RECO1 spec, kept in one place for tests. */
export const TRAIL_WEIGHTS = {
  relatedLiked: 3,
  relatedRead: 3,
  sharedTagLiked: 1.5,
  sharedTagRead: 0.5,
  favoriteShelfPerHeart: 0.5,
  favoriteShelfCap: 2,
  sameShelfPenalty: 1,
} as const;

export type TrailReason =
  | { kind: 'liked'; title: string }
  | { kind: 'read'; title: string }
  | { kind: 'likeStory'; title: string }
  | { kind: 'moreShelf'; category: ExploreCategory }
  | { kind: 'newShelf'; category: ExploreCategory };

export type TrailPick = {
  article: ExploreArticle;
  reason: TrailReason;
  score: number;
};

export type TrailSignals = {
  readIds: string[];
  favoriteIds: string[];
  starIds: string[];
};

type TrailContext = {
  likedIds: string[];
  recentReadIds: string[];
  favoriteShelves: Map<ExploreCategory, number>;
  readShelves: Map<ExploreCategory, number>;
  sameShelfStreak: ExploreCategory | null;
  leastExplored: ExploreCategory;
};

const BY_ID = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article]),
);

const ORDER = new Map(
  STARTER_ARTICLES.map((article, index) => [article.id, index]),
);

function uniqueKnown(ids: string[]): string[] {
  const seen = new Set<string>();
  return ids.filter((id) => {
    if (typeof id !== 'string' || !BY_ID.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Empty records on a fresh device: show iconic stories from every shelf. */
export function isColdStart(signals: TrailSignals): boolean {
  return (
    uniqueKnown(signals.readIds).length === 0 &&
    uniqueKnown(signals.favoriteIds).length === 0 &&
    uniqueKnown(signals.starIds).length === 0
  );
}

function buildContext(signals: TrailSignals): TrailContext {
  const readIds = uniqueKnown(signals.readIds);
  const recentReadIds = readIds.slice(-TRAIL_RECENT_READ_LIMIT);
  const likedIds = uniqueKnown([...signals.favoriteIds, ...signals.starIds]);

  const favoriteShelves = new Map<ExploreCategory, number>(
    EXPLORE_CATEGORIES.map((category) => [category, 0]),
  );
  for (const id of uniqueKnown(signals.favoriteIds)) {
    const article = BY_ID.get(id);
    if (!article) continue;
    favoriteShelves.set(
      article.category,
      (favoriteShelves.get(article.category) ?? 0) + 1,
    );
  }

  const readShelves = new Map<ExploreCategory, number>(
    EXPLORE_CATEGORIES.map((category) => [category, 0]),
  );
  for (const id of readIds) {
    const article = BY_ID.get(id);
    if (!article) continue;
    readShelves.set(
      article.category,
      (readShelves.get(article.category) ?? 0) + 1,
    );
  }

  const lastThree = readIds
    .slice(-3)
    .map((id) => BY_ID.get(id)?.category)
    .filter((category): category is ExploreCategory => category !== undefined);
  const sameShelfStreak =
    lastThree.length === 3 && lastThree.every((c) => c === lastThree[0])
      ? lastThree[0]
      : null;

  let leastExplored: ExploreCategory = EXPLORE_CATEGORIES[0];
  for (const category of EXPLORE_CATEGORIES) {
    const reads = readShelves.get(category) ?? 0;
    const leastReads = readShelves.get(leastExplored) ?? 0;
    if (reads < leastReads) {
      leastExplored = category;
      continue;
    }
    if (reads === leastReads) {
      const hearts = favoriteShelves.get(category) ?? 0;
      const leastHearts = favoriteShelves.get(leastExplored) ?? 0;
      if (hearts < leastHearts) leastExplored = category;
    }
  }

  return {
    likedIds,
    recentReadIds,
    favoriteShelves,
    readShelves,
    sameShelfStreak,
    leastExplored,
  };
}

/** Tags from other sources (never the candidate itself) for fair scoring. */
function sourceTags(
  sourceIds: string[],
  candidateId: string,
): Set<string> {
  const tags = new Set<string>();
  for (const id of sourceIds) {
    if (id === candidateId) continue;
    for (const tag of BY_ID.get(id)?.tags ?? []) tags.add(tag);
  }
  return tags;
}

/** The shelf with the fewest finished stories (ties: fewer hearts, shelf order). */
export function leastExploredCategory(
  signals: TrailSignals,
): ExploreCategory {
  return buildContext(signals).leastExplored;
}

function linked(source: ExploreArticle, candidate: ExploreArticle): boolean {
  return (
    Boolean(source.related?.includes(candidate.id)) ||
    Boolean(candidate.related?.includes(source.id))
  );
}

function scoreArticle(
  article: ExploreArticle,
  context: TrailContext,
): TrailPick {
  const articleTags = new Set(article.tags ?? []);
  let score = 0;

  let likedRelatedTitle: string | null = null;
  for (const id of context.likedIds) {
    const source = BY_ID.get(id);
    if (!source || source.id === article.id) continue;
    if (!linked(source, article)) continue;
    score += TRAIL_WEIGHTS.relatedLiked;
    if (!likedRelatedTitle) likedRelatedTitle = source.title;
  }

  let readRelatedTitle: string | null = null;
  for (const id of context.recentReadIds) {
    const source = BY_ID.get(id);
    if (!source || source.id === article.id) continue;
    if (!linked(source, article)) continue;
    score += TRAIL_WEIGHTS.relatedRead;
    if (!readRelatedTitle) readRelatedTitle = source.title;
  }

  const likedTags = sourceTags(context.likedIds, article.id);
  const sharedLikedTags = [...articleTags].filter((tag) =>
    likedTags.has(tag),
  );
  score += TRAIL_WEIGHTS.sharedTagLiked * sharedLikedTags.length;

  let likedTagTitle: string | null = null;
  if (sharedLikedTags.length > 0) {
    for (const id of context.likedIds) {
      const source = BY_ID.get(id);
      if (!source || source.id === article.id) continue;
      if ((source.tags ?? []).some((tag) => articleTags.has(tag))) {
        likedTagTitle = source.title;
        break;
      }
    }
  }

  const readTags = sourceTags(context.recentReadIds, article.id);
  const sharedReadTags = [...articleTags].filter((tag) =>
    readTags.has(tag),
  );
  score += TRAIL_WEIGHTS.sharedTagRead * sharedReadTags.length;

  const heartsOnShelf = context.favoriteShelves.get(article.category) ?? 0;
  const readsOnShelf = context.readShelves.get(article.category) ?? 0;
  score += Math.min(
    heartsOnShelf * TRAIL_WEIGHTS.favoriteShelfPerHeart,
    TRAIL_WEIGHTS.favoriteShelfCap,
  );

  if (context.sameShelfStreak === article.category) {
    score -= TRAIL_WEIGHTS.sameShelfPenalty;
  }

  let reason: TrailReason;
  if (likedRelatedTitle) {
    reason = { kind: 'liked', title: likedRelatedTitle };
  } else if (readRelatedTitle) {
    reason = { kind: 'read', title: readRelatedTitle };
  } else if (likedTagTitle) {
    reason = { kind: 'likeStory', title: likedTagTitle };
  } else if (
    heartsOnShelf > 0 ||
    readsOnShelf > 0 ||
    sharedReadTags.length > 0
  ) {
    reason = { kind: 'moreShelf', category: article.category };
  } else {
    reason = { kind: 'newShelf', category: article.category };
  }

  return { article, reason, score };
}

/** Rank every unread story (all stories when everything is read). */
export function scoreCandidates(signals: TrailSignals): TrailPick[] {
  const read = new Set(uniqueKnown(signals.readIds));
  const unread = STARTER_ARTICLES.filter((article) => !read.has(article.id));
  const pool = unread.length > 0 ? unread : STARTER_ARTICLES;
  const context = buildContext(signals);
  return pool
    .map((article) => scoreArticle(article, context))
    .sort(
      (a, b) =>
        b.score - a.score ||
        (ORDER.get(a.article.id) ?? 0) - (ORDER.get(b.article.id) ?? 0),
    );
}

/** One iconic story from every shelf a fresh kid can see. */
export function coldStartPicks(): TrailPick[] {
  const picks: TrailPick[] = [];
  for (const category of EXPLORE_CATEGORIES) {
    const shelf = STARTER_ARTICLES.filter(
      (article) => article.category === category,
    );
    const article = shelf.find((item) => item.tier === 'iconic') ?? shelf[0];
    if (!article) continue;
    picks.push({
      article,
      reason: { kind: 'newShelf', category },
      score: 0,
    });
  }
  return picks;
}

/** Top Trail picks for a kid, or iconic shelf starters on a cold start. */
export function recommendStories(
  signals: TrailSignals,
  limit: number = TRAIL_PICK_LIMIT,
): TrailPick[] {
  if (limit <= 0) return [];
  if (isColdStart(signals)) return coldStartPicks().slice(0, limit);
  return scoreCandidates(signals).slice(0, limit);
}

/**
 * T-FIX33: the three try cards on an empty search. They stay the kid's own
 * picks, but when a shelf is on every card comes from that shelf, so the empty
 * card never suggests a story the kid just filtered out.
 */
export function tryAgainStories(
  signals: TrailSignals,
  category: ExploreCategory | 'all' = 'all',
  limit: number = TRAIL_PICK_LIMIT,
): TrailPick[] {
  if (limit <= 0) return [];
  if (category === 'all') return recommendStories(signals, limit);

  const picks: TrailPick[] = [];
  const seen = new Set<string>();
  const add = (pick: TrailPick) => {
    if (picks.length >= limit || seen.has(pick.article.id)) return;
    seen.add(pick.article.id);
    picks.push(pick);
  };

  recommendStories(signals, limit * 4)
    .filter((pick) => pick.article.category === category)
    .forEach(add);
  for (const article of STARTER_ARTICLES) {
    if (picks.length >= limit) break;
    if (article.category !== category) continue;
    add({ article, reason: { kind: 'newShelf', category }, score: 0 });
  }
  return picks;
}

/**
 * T-FIX33: true when a shown pick says `Because you liked` or `More like` the
 * story a kid just un-hearted, so Explore works the picks out again instead of
 * keeping a reason that names a story that is no longer liked.
 */
export function pickReasonNamesStory(
  picks: TrailPick[],
  articleId: string,
): boolean {
  const article = BY_ID.get(articleId);
  if (!article) return false;
  return picks.some(
    (pick) =>
      (pick.reason.kind === 'liked' || pick.reason.kind === 'likeStory') &&
      pick.reason.title === article.title,
  );
}

export type ExplorePicksOptions = {
  signals: TrailSignals;
  excludeIds?: readonly string[];
  limit?: number;
};

/**
 * Explore's Picked for you row (T-POLISH8b). Hidden for a new kid until they
 * have read or hearted a story, never repeats an excluded story such as
 * Today's Discovery, and every card carries a reason from the kid's own trail
 * (never the cold-start filler). If fewer than
 * `limit` cards have a specific link, the rest still use the kid's liked or
 * read story as their reason so the row never falls back to filler.
 */
export function explorePicks({
  signals,
  excludeIds = [],
  limit = TRAIL_PICK_LIMIT,
}: ExplorePicksOptions): TrailPick[] {
  if (limit <= 0) return [];
  const readIds = uniqueKnown(signals.readIds);
  const favoriteIds = uniqueKnown(signals.favoriteIds);
  if (readIds.length === 0 && favoriteIds.length === 0) return [];

  const excluded = new Set(excludeIds);
  const ranked = scoreCandidates(signals).filter(
    (pick) => !excluded.has(pick.article.id),
  );
  const grounded = ranked.filter((pick) => pick.reason.kind !== 'newShelf');
  if (grounded.length >= limit) return grounded.slice(0, limit);

  const groundedIds = new Set(grounded.map((pick) => pick.article.id));
  const lastTitle = (ids: string[]): string | null => {
    for (let index = ids.length - 1; index >= 0; index -= 1) {
      const article = BY_ID.get(ids[index]);
      if (article) return article.title;
    }
    return null;
  };
  const likedTitle = lastTitle(favoriteIds);
  const readTitle = lastTitle(readIds);
  const fallbackReason: TrailReason | null = likedTitle
    ? { kind: 'liked', title: likedTitle }
    : readTitle
      ? { kind: 'read', title: readTitle }
      : null;
  if (!fallbackReason) return grounded.slice(0, limit);

  const result = [...grounded];
  for (const pick of ranked) {
    if (result.length >= limit) break;
    if (groundedIds.has(pick.article.id)) continue;
    result.push({ ...pick, reason: fallbackReason });
  }
  return result.slice(0, limit);
}

function safeRandomIndex(random: () => number, length: number): number {
  const raw = random();
  const safe = Number.isFinite(raw)
    ? Math.min(Math.max(raw, 0), 0.999999)
    : 0;
  return Math.floor(safe * length);
}

export type SurpriseScope = {
  category?: ExploreCategory | 'all';
  favoritesOnly?: boolean;
  favoriteIds?: readonly string[];
};

function surprisePool(scope: SurpriseScope): ExploreArticle[] {
  if (scope.favoritesOnly) {
    const favorites = new Set(scope.favoriteIds ?? []);
    const favoritesPool = STARTER_ARTICLES.filter((article) =>
      favorites.has(article.id),
    );
    if (favoritesPool.length >= 2) return favoritesPool;
  }
  const category = scope.category ?? 'all';
  if (category !== 'all') {
    const shelfPool = STARTER_ARTICLES.filter(
      (article) => article.category === category,
    );
    if (shelfPool.length > 0) return shelfPool;
  }
  return STARTER_ARTICLES;
}

/**
 * Picks the next Surprise Me story from the bundled pool (never the top few
 * scored stories). The cycle shows each story once before any repeat: unread
 * stories not yet shown come first, then any story not yet shown. A completed
 * cycle starts fresh without repeating the last story shown. Every 4th tap
 * (`pickNumber % 4 === 0`) comes at random from the least-explored shelf.
 * Saved ids for stories that are gone are dropped.
 *
 * T-FIX32b: when a shelf is on, the pool is that shelf only. When My favorites
 * is on with 2 or more bundled favorites, the pool is those favorites. The
 * cycle rules stay the same inside the scoped pool.
 */
export function pickSurpriseRecommendation(
  signals: TrailSignals,
  cycleIds: string[],
  pickNumber: number = cycleIds.length + 1,
  random: () => number = Math.random,
  scope: SurpriseScope = {},
): { pick: TrailPick; nextSurpriseIds: string[] } {
  const pool = surprisePool(scope);
  const poolIds = new Set(pool.map((article) => article.id));
  const cycle = uniqueKnown(cycleIds).filter((id) => poolIds.has(id));
  let baseCycle = cycle;
  let lastShown: string | null = null;
  if (cycle.length > 0 && cycle.length >= pool.length) {
    lastShown = cycle[cycle.length - 1] ?? null;
    baseCycle = [];
  }

  const shown = new Set(baseCycle);
  if (lastShown) s
... [truncated]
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
