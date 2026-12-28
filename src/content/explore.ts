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
  searchStoryHits,
  simpleStorySearchIds,
  type StorySearch,
  type StorySearchHit,
} from './storySearch';
import starterPack from '../../public/packs/starter/index.json' with { type: 'json' };
import {
  SHELVES,
  openShelves,
  shelfById,
  shelfSearchAliases,
  type ShelfId,
} from './shelves';

export type ExploreCategory = ShelfId;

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

/**
 * One extra story photo from a pack's optional `more_photos` list
 * (T-PHOTO1a-1). Files live in `public/media/articles/` and are named
 * `<id>-2.webp` and `<id>-3.webp`, with their own attribution records.
 */
export type MorePhoto = {
  /** Bundled file name inside `public/media/articles/`. */
  file: string;
  /** Kid-simple description of what the photo shows (5 to 20 words). */
  alt: string;
  /** Short caption shown under the thumbnail (3 to 12 words). */
  caption: string;
};

/** One "Guess first!" question from an older story. Not shown in the app. */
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
  /** Optional "Guess first!" data in older stories. Not shown in the app. */
  guess?: StoryGuess;
  /** Optional structured quick facts from a story pack. */
  at_a_glance?: AtAGlanceEntry[];
  /** Optional 0 to 2 extra photos shown after the story parts (T-PHOTO1a). */
  more_photos?: MorePhoto[];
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
export function articlePhotoSrc(article: StoryIndexEntry): string {
  return storyPhotoSrc(articlePhotoFile(article));
}

/** Photo file name for a story, saved on a card so its photo can be shown. */
export function articlePhotoFile(article: StoryIndexEntry): string {
  return article.photo ?? `${article.id}.webp`;
}

/** Small 400x267 card thumbnail path beside a story's full photo (T-SCALE5b). */
export function articleThumbSrc(article: StoryIndexEntry): string {
  const thumbFile = articlePhotoFile(article).replace(
    /\.webp$/i,
    '-thumb.webp',
  );
  return storyPhotoSrc(thumbFile);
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
export function articlePhotoAlt(article: StoryIndexEntry): string {
  const alt = article.photoAlt?.trim();
  return alt ? alt : `${article.title} photo`;
}

type StarterPackArticle = {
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
 * Maps one story from `public/packs/starter/index.json` to the app's
 * `StoryIndexEntry` shape. Bundled Starter stories ship across the Animals,
 * Space, History and Dinosaurs shelves, at least 15 per shelf. Story text
 * lives in `stories/<id>.json` and loads in the reader.
 */
function mapStarterPackArticle(article: StarterPackArticle): StoryIndexEntry {
  return {
    id: article.id,
    category: article.category,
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
  };
}

const STARTER_ARTICLES_BASE = [
  ...STARTER_PACK_ARTICLES.map(mapStarterPackArticle),
];

/** Raw bundled story counts per shelf before the 10-story visibility rule. */
function countBaseByShelf(
  articles: readonly StoryIndexEntry[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const article of articles) {
    counts[article.category] = (counts[article.category] ?? 0) + 1;
  }
  return counts;
}

const BASE_SHELF_COUNTS = countBaseByShelf(STARTER_ARTICLES_BASE);

/**
 * T-CU1: shelves with at least 10 bundled stories, in shelf order. Chips,
 * search, picks, Today's Discovery, stamps and totals all read this list or
 * the filtered story list below, so a hidden shelf never leaks anywhere.
 */
export const EXPLORE_SHELVES = openShelves(
  SHELVES,
  (id) => BASE_SHELF_COUNTS[id] ?? 0,
);

export const EXPLORE_CATEGORIES: readonly ExploreCategory[] =
  EXPLORE_SHELVES.map((shelf) => shelf.id);

const OPEN_SHELF_IDS = new Set<string>(EXPLORE_CATEGORIES);

/** Bundled Starter story index entries on shelves that ship open today. */
export const STARTER_ARTICLES: StoryIndexEntry[] =
  STARTER_ARTICLES_BASE.filter((article) =>
    OPEN_SHELF_IDS.has(article.category),
  );

const ARTICLE_BY_ID = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article]),
);

/** T-POLISH14 / T-FIX36: only Animals and Dinosaurs cards carry a Speed bar. */
/** True when a story shelf's fact cards should show the Speed picker. */
export function categoryHasSpeed(category: ExploreCategory): boolean {
  return shelfById(category)?.speed ?? false;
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
  article: StoryBody,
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
  photoThumbSrc: string;
  photoAlt: string;
  photoFocus?: string;
};

/**
 * Each shelf's stories spread evenly over the whole cycle, so a big shelf never
 * fills the last days on its own.
 */
export function spreadShelves<T extends { category: string }>(
  stories: readonly T[],
): T[] {
  const queues = new Map<string, T[]>();
  for (const story of stories) {
    const queue = queues.get(story.category);
    if (queue) queue.push(story);
    else queues.set(story.category, [story]);
  }
  const used = new Map<string, number>();
  const order: T[] = [];
  while (order.length < stories.length) {
    const last = order.at(-1)?.category;
    let pick: T | undefined;
    let fallback: T | undefined;
    let earliest = Infinity;
    for (const [category, queue] of queues) {
      const done = used.get(category) ?? 0;
      if (done >= queue.length) continue;
      if (category === last) {
        fallback = queue[done];
        continue;
      }
      const due = (done + 0.5) / queue.length;
      if (due < earliest) {
        earliest = due;
        pick = queue[done];
      }
    }
    const next = (pick ?? fallback)!;
    used.set(next.category, (used.get(next.category) ?? 0) + 1);
    order.push(next);
  }
  // The day after the last story is the first one again, so those two differ too.
  const end = order.at(-1);
  if (end && order.length > 2 && end.category === order[0].category) {
    for (let at = order.length - 2; at > 0; at -= 1) {
      if (
        order[at].category !== end.category &&
        order[at - 1].category !== end.category
      ) {
        order.pop();
        order.splice(at, 0, end);
        break;
      }
    }
  }
  return order;
}

/** Every bundled Discovery pick, one shelf after another. */
const DISCOVERY_ORDER = spreadShelves(STARTER_ARTICLES);

export const DISCOVERY_ROTATION: DiscoveryPick[] = DISCOVERY_ORDER.map(
  (article) => ({
    id: article.id,
    title: article.title,
    hook: article.hook,
    photoSrc: articlePhotoSrc(article),
    photoThumbSrc: articleThumbSrc(article),
    photoAlt: articlePhotoAlt(article),
    photoFocus: article.photoFocus,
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

/**
 * T-KID1: whether this app start already had a saved heart. Phones keep the
 * My favorites chip last in the shelf row until the next start after a first
 * heart is saved, so the topic shelves show sooner for a brand-new kid.
 */
const STARTUP_HAS_FAVORITES = loadFavorites().length > 0;

/** True when the app started with at least one saved favorite. */
export function startedWithFavorites(): boolean {
  return STARTUP_HAS_FAVORITES;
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

/** Takes one story from each shelf in turn, keeping pack order inside a shelf. */
function interleaveShelves(
  articles: readonly StoryIndexEntry[],
): StoryIndexEntry[] {
  const byShelf = new Map<ExploreCategory, StoryIndexEntry[]>();
  for (const id of EXPLORE_CATEGORIES) byShelf.set(id, []);
  const extra: StoryIndexEntry[] = [];
  for (const article of articles) {
    const queue = byShelf.get(article.category);
    if (queue) queue.push(article);
    else extra.push(article);
  }
  const ordered: StoryIndexEntry[] = [];
  const longest = Math.max(
    0,
    ...[...byShelf.values()].map((queue) => queue.length),
  );
  for (let round = 0; round < longest; round += 1) {
    for (const id of EXPLORE_CATEGORIES) {
      const item = byShelf.get(id)?.[round];
      if (item) ordered.push(item);
    }
  }
  return [...ordered, ...extra];
}

/**
 * T-KID1: plain Explore order. All stories take one from each shelf in turn,
 * unread stories first and read ones after, and one shelf keeps unread first
 * too. Search and My favorites keep their own order.
 */
export function orderExploreArticles(
  articles: readonly StoryIndexEntry[],
  readIds: readonly string[],
): StoryIndexEntry[] {
  const read = new Set(readIds);
  const unread = articles.filter((article) => !read.has(article.id));
  const finished = articles.filter((article) => read.has(article.id));
  return [...interleaveShelves(unread), ...interleaveShelves(finished)];
}

/**
 * T-KID1: the Explore order is worked out once when the app starts and kept
 * for the whole session, so no card moves while the kid is reading, switching
 * tabs or coming back from a story.
 */
const STARTUP_ORDERED_ARTICLES = orderExploreArticles(
  STARTER_ARTICLES,
  loadReadIds(),
);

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

/** Saved quiz star ids that match a story bundled on this device. */
export function loadKnownStarIds(): string[] {
  return loadStarIds().filter((id) => ARTICLE_IDS.has(id));
}

export function hasEarnedStar(id: string): boolean {
  return loadStarIds().includes(id);
}

/**
 * Saves a Quick Quiz star immediately. Call this on the third answer pick so
 * a freeze or Back press never loses the star; repeating it is harmless.
 */
export function earnStar(id: string): string[] {
  const current = loadStarIds();
  const next = current.includes(id) ? current : [...current, id];
  if (next !== current) {
    const store: StarStore = { version: 1, stars: next };
    if (saveStoredJson(STARS_KEY, store)) recordTodayStar(id);
  }
  return next;
}

export type ShelfFilter = {
  query: string;
  category: ExploreCategory | 'all';
  favoritesOnly: boolean;
  favorites: string[];
  readingLevel: ReadingLevel;
  /** Prebuilt index for the level, or null while it loads or after failure. */
  searchIndex: StorySearch | null;
};

/**
 * Shelf names and short names a kid may type when they want every story on
 * that shelf (T-SEARCH1b adds `dino` and `dinos`), read from the shelf list.
 */
const SHELF_SEARCH_NAMES: Record<string, ExploreCategory> =
  shelfSearchAliases(EXPLORE_SHELVES);

/**
 * The shelf a query asks for by name or by its start: a word of 4 or more
 * letters that starts a shelf name (`dino`, `anim`, `hist`, `spac`) shows that
 * whole shelf. Shorter words never grab a shelf by accident.
 */
function shelfForQuery(needle: string): ExploreCategory | null {
  if (needle.length < 4) return null;
  for (const [name, category] of Object.entries(SHELF_SEARCH_NAMES)) {
    if (name.startsWith(needle)) return category;
  }
  return null;
}

/** `earth` is a word in Planet Earth, but `eart` or `hear` is not. */
export function titleHasWord(
  article: Pick<StoryIndexEntry, 'title'>,
  needle: string,
): boolean {
  return article.title.toLowerCase().split(/[^a-z0-9]+/).includes(needle);
}

/**
 * Priority #0: a title that starts with the typed word (Cats for `cat`) leads
 * a title that only uses the word later (Saber-Toothed Cat), which leads
 * stories that match elsewhere. MiniSearch keeps its score order inside each
 * group, so a small content edit never pushes an everyday story below a
 * passing mention.
 */
function titleLeadRank(
  article: Pick<StoryIndexEntry, 'title'>,
  needle: string,
): number {
  const words = article.title
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (needle.length >= 3 && words[0]?.startsWith(needle)) return 0;
  if (
    words.some(
      (word) =>
        word === needle || (needle.length >= 3 && word.startsWith(needle)),
    )
  ) {
    return 1;
  }
  return 2;
}

export type MatchedArticle = {
  article: StoryIndexEntry;
  /** MiniSearch fields that matched, or empty for shelf/filter-only cards. */
  matchedFields: string[];
};

/**
 * T-SEARCH1b / T-FIX53: ranked search through MiniSearch, with the fields
 * that matched each story so a card can say why a body-only hit appeared. A
 * shelf name or start shows that whole shelf first, then any other ranked
 * matches, so typing `dino` lists all 15 Dinosaurs stories before anything
 * else. Word starts count from 3 letters (`ant` never lands on `elephants`),
 * and the shelf and My favorites filters still narrow the list after ranking.
 * T-SCALE2b-3c falls back to a quick title/hook/tag match while the level's
 * index loads or if it failed.
 */
export function filterArticleMatches({
  query,
  category,
  favoritesOnly,
  favorites,
  searchIndex,
}: ShelfFilter): MatchedArticle[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    // T-KID1: All and one shelf use the startup order; My favorites keeps pack order.
    const source = favoritesOnly ? STARTER_ARTICLES : STARTUP_ORDERED_ARTICLES;
    return source
      .filter((article) => {
        if (category !== 'all' && article.category !== category) return false;
        if (favoritesOnly && !favorites.includes(article.id)) return false;
        return true;
      })
      .map((article) => ({ article, matchedFields: [] }));
  }

  const hits: StorySearchHit[] = searchIndex
    ? searchStoryHits(searchIndex, needle)
    : simpleStorySearchIds(STARTER_ARTICLES, needle).map((id) => ({
        id,
        fields: [],
      }));
  const fieldsById = new Map(
    hits.map((hit) => [hit.id, hit.fields] as const),
  );
  const ranked = hits
    .map((hit) => ARTICLE_BY_ID.get(hit.id))
    .filter((article): article is StoryIndexEntry => Boolean(article));
  const shelf = shelfForQuery(needle);
  const ordered = shelf
    ? [
        // `earth` finds Planet Earth before the whole Wild Earth shelf.
        ...ranked.filter(
          (article) => article.category !== shelf && titleHasWord(article, needle),
        ),
        ...STARTER_ARTICLES.filter((article) => article.category === shelf),
        ...ranked.filter(
          (article) => article.category !== shelf && !titleHasWord(article, needle),
        ),
      ]
    : [...ranked].sort(
        (a, b) => titleLeadRank(a, needle) - titleLeadRank(b, needle),
      );

  return ordered
    .filter((article) => {
      if (category !== 'all' && article.category !== category) return false;
      if (favoritesOnly && !favorites.includes(article.id)) return false;
      return true;
    })
    .map((article) => ({
      article,
      matchedFields: fieldsById.get(article.id) ?? [],
    }));
}

/** Ranked stories only, for callers that do not need the match fields. */
export function filterArticles(filter: ShelfFilter): StoryIndexEntry[] {
  return filterArticleMatches(filter).map((item) => item.article);
}

export type EmptySearchHelp =
  | { kind: 'shelf'; category: ExploreCategory }
  | { kind: 'favorites' };

/**
 * T-FIX33: why a search came up empty. When a shelf or My favorites is on but
 * the same words do find stories on All, the kid gets a plain reason and a
 * `Search all stories` way out. Null means the words find nothing anywhere, so
 * the calm "Nothing found" note stays.
 */
export function emptySearchHelp({
  query,
  category,
  favoritesOnly,
  readingLevel,
  searchIndex,
}: ShelfFilter): EmptySearchHelp | null {
  if (!query.trim()) return null;
  if (category === 'all' && !favoritesOnly) return null;
  const anywhere = filterArticles({
    query,
    category: 'all',
    favoritesOnly: false,
    favorites: [],
    readingLevel,
    searchIndex,
  });
  if (anywhere.length === 0) return null;
  if (favoritesOnly) return { kind: 'favorites' };
  if (category === 'all') return null;
  return { kind: 'shelf', category };
}

export function countByCategory(category: ExploreCategory): number {
  return STARTER_ARTICLES.filter((article) => article.category === category)
    .length;
}

/**
 * How many stories on one shelf the kid has already opened, read from
 * `wonderbook.read.v1`. The Explore shelf shows this as `2 of 6` so a kid can
 * see progress without opening My Trophies. Unknown ids are ignored.
 */
export function countReadByCategory(
  readIds: string[],
  category: ExploreCategory,
): number {
  const read = new Set(readIds);
  return STARTER_ARTICLES.filter(
    (article) => article.category === category && read.has(article.id),
  ).length;
}

/** How many "Keep exploring" next-read cards the reader shows. */
export const READER_RELATED_COUNT = 2;

/**
 * Two calm next-read cards for the end of a story. A pack can name ids in
 * `related`; any gap fills from the same subject first, then the rest of the
 * shelf. The order is stable for a story, so reopening it never shuffles the
 * cards, and the current story is never suggested back. T-FIX24: optional
 * `excludeIds` skips the story the kid just came from so hops never ping-pong.
 */
export function relatedStories(
  article: StoryIndexEntry,
  count: number = READER_RELATED_COUNT,
  excludeIds: readonly string[] = [],
): StoryIndexEntry[] {
  const picked: StoryIndexEntry[] = [];
  const seen = new Set<string>([article.id, ...excludeIds]);

  const add = (candidate: StoryIndexEntry | undefined) => {
    if (!candidate || picked.length >= count || seen.has(candidate.id)) return;
    seen.add(candidate.id);
    picked.push(candidate);
  };

  const byId = new Map(
    STARTER_ARTICLES.map((candidate) => [candidate.id, candidate]),
  );
  for (const id of article.related ?? []) add(byId.get(id));

  const sameSubject = STARTER_ARTICLES.filter(
    (candidate) =>
      candidate.category === article.category && candidate.id !== article.id,
  );
  const articleIndex = Math.max(
    0,
    STARTER_ARTICLES.findIndex((candidate) => candidate.id === article.id),
  );
  for (let step = 0; step < sameSubject.length; step += 1) {
    add(sameSubject[(articleIndex + step) % sameSubject.length]);
  }

  // A tiny pack with one story per subject still fills both cards.
  for (const candidate of STARTER_ARTICLES) add(candidate);

  return picked;
}

/** The story text for the grown-up's global reading level. */
export function readerBody(
  article: StoryBody,
  level: ReadingLevel,
): string {
  return level === 'scholar' ? article.scholarBody : article.body;
}

/** Reader text sizes measured in root ems; index 1 matches the app baseline. */
export const READER_FONT_SCALES = [0.9, 1, 1.15, 1.3] as const;

export const READER_SCALE_DEFAULT = 1;

/**
 * The kid's local reader text size. The reading level is no longer stored per
 * story: it always comes from the grown-up's global preference, so the reader
 * has no Explorer / Scholar switch to take up vertical space.
 */
export type ReaderSettings = {
  scaleIndex: number;
};

const READER_KEY = 'wonderbook.reader.v1';

/**
 * Loads the kid's text size. Saves written before T-UX1 also carried `level`
 * and `baseLevel`; those extra fields are ignored instead of wiping the size.
 */
export function loadReaderSettings(): ReaderSettings {
  const fallback: ReaderSettings = { scaleIndex: READER_SCALE_DEFAULT };
  const parsed = loadStoredJson(READER_KEY) as Partial<ReaderSettings> | null;
  if (!parsed || typeof parsed !== 'object') return fallback;

  const scaleIndex =
    typeof parsed.scaleIndex === 'number' &&
    Number.isInteger(parsed.scaleIndex) &&
    parsed.scaleIndex >= 0 &&
    parsed.scaleIndex < READER_FONT_SCALES.length
      ? parsed.scaleIndex
      : READER_SCALE_DEFAULT;

  return { scaleIndex };
}

export function saveReaderSettings(settings: ReaderSettings): void {
  saveStoredJson(READER_KEY, settings);
}
