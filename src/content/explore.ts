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
import { recordTodayStar, recordTodayStory } from '../storage/readingLog';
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
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    return parsed.filter((id): id is string => {
      if (typeof id !== 'string' || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  } catch {
    return [];
  }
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
  try {
    const hidden = loadStoredFavorites().filter((id) => !ARTICLE_IDS.has(id));
    const next = [...hidden, ...ids.filter((id) => !hidden.includes(id))];
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

const READ_KEY = 'wonderbook.read.v1';

/** Reads finished story ids, dropping anything the current pack no longer ships. */
export function loadReadIds(): string[] {
  try {
    const raw = window.localStorage.getItem(READ_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    return parsed.filter((id): id is string => {
      if (typeof id !== 'string' || !ARTICLE_IDS.has(id) || seen.has(id)) {
        return false;
      }
      seen.add(id);
      return true;
    });
  } catch {
    return [];
  }
}

export function saveReadIds(ids: string[]): void {
  try {
    const before = new Set(loadReadIds());
    window.localStorage.setItem(READ_KEY, JSON.stringify(ids));
    for (const id of ids) {
      if (!before.has(id)) recordTodayStory(id);
    }
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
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
  try {
    const raw = window.localStorage.getItem(SCHOLAR_READ_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    return parsed.filter((id): id is string => {
      if (typeof id !== 'string' || !ARTICLE_IDS.has(id) || seen.has(id)) {
        return false;
      }
      seen.add(id);
      return true;
    });
  } catch {
    return [];
  }
}

export function saveScholarReadIds(ids: string[]): void {
  try {
    window.localStorage.setItem(SCHOLAR_READ_KEY, JSON.stringify(ids));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

/** Adds a Scholar-version read to the list. Like `read.v1`, it only grows. */
export function markScholarRead(ids: string[], id: string): string[] {
  if (!ARTICLE_IDS.has(id) || ids.includes(id)) return ids;
  return [...ids, id];
}

const SURPRISE_KEY = 'wonderbook.surprise.v1';

/** Reads the Surprise Me cycle ids, dropping unknown or duplicate entries. */
export function loadSurpriseIds(): string[] {
  try {
    const raw = window.localStorage.getItem(SURPRISE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    return parsed.filter((id): id is string => {
      if (typeof id !== 'string' || !ARTICLE_IDS.has(id) || seen.has(id)) {
        return false;
      }
      seen.add(id);
      return true;
    });
  } catch {
    return [];
  }
}

export function saveSurpriseIds(ids: string[]): void {
  try {
    window.localStorage.setItem(SURPRISE_KEY, JSON.stringify(ids));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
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
  try {
    const raw = window.localStorage.getItem(STARS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return cleanStarIds(parsed);
    if (parsed && typeof parsed === 'object') {
      return cleanStarIds((parsed as Partial<StarStore>).stars);
    }
    return [];
  } catch {
    return [];
  }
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
    try {
      const store: StarStore = { version: 1, stars: next };
      window.localStorage.setItem(STARS_KEY, JSON.stringify(store));
      recordTodayStar(id);
    } catch {
      // Storage unavailable: keep this session usable, just don't persist.
    }
  }
  return next;
}

/**
 * Picks one unread Starter story for Surprise Me. When every story is read it
 * falls back to the whole shelf instead of ever leaving a kid with no button.
 */
export function pickUnreadArticle(
  readIds: string[],
  random: () => number = Math.random,
): ExploreArticle {
  return pickSurpriseStory(readIds, [], random).article;
}

/**
 * Picks a Surprise Me story and updates its own cycle list (kept in
 * `wonderbook.surprise.v1` so the permanent read list never resets). Unread
 * stories outside the cycle come first, then any story outside the cycle, and
 * a finished cycle starts fresh.
 */
export function pickSurpriseStory(
  readIds: string[],
  surpriseIds: string[],
  random: () => number = Math.random,
): { article: ExploreArticle; nextSurpriseIds: string[] } {
  const read = new Set(readIds);
  const cycle = new Set(surpriseIds);
  let pool = STARTER_ARTICLES.filter(
    (article) => !read.has(article.id) && !cycle.has(article.id),
  );
  let base = surpriseIds;
  if (pool.length === 0) {
    pool = STARTER_ARTICLES.filter((article) => !cycle.has(article.id));
  }
  if (pool.length === 0) {
    pool = STARTER_ARTICLES;
    base = [];
  }
  const raw = random();
  const safe = Number.isFinite(raw)
    ? Math.min(Math.max(raw, 0), 0.999999)
    : 0;
  const article = pool[Math.floor(safe * pool.length)];
  return { article, nextSurpriseIds: [...base, article.id] };
}

export type ShelfFilter = {
  query: string;
  category: ExploreCategory | 'all';
  favoritesOnly: boolean;
  favorites: string[];
  readingLevel: ReadingLevel;
};

/** Escapes regex metacharacters so a kid's typing can never break the match. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Shelf names a kid may type when they want every story on that shelf. */
const SHELF_ALIASES: Record<string, ExploreCategory> = {
  animal: 'animals',
  animals: 'animals',
  space: 'space',
  history: 'history',
  dinosaur: 'dinosaurs',
  dinosaurs: 'dinosaurs',
};

/** Split a title or tag into simple lowercase words for gentle typo matching. */
function storySearchWords(article: ExploreArticle): string[] {
  return [article.title, ...(article.tags ?? [])]
    .flatMap((value) => value.toLowerCase().split(/[^a-z0-9]+/))
    .filter((word) => word.length >= 4);
}

/** True when two words are at most one letter apart (wrong, missing or extra). */
function withinOneEdit(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) return false;
  let leftIndex = 0;
  let rightIndex = 0;
  let edits = 0;

  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] === right[rightIndex]) {
      leftIndex += 1;
      rightIndex += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (left.length > right.length) {
      leftIndex += 1;
    } else if (right.length > left.length) {
      rightIndex += 1;
    } else {
      leftIndex += 1;
      rightIndex += 1;
    }
  }

  if (leftIndex < left.length || rightIndex < right.length) edits += 1;
  return edits <= 1;
}

/**
 * Case-insensitive search that only matches the start of a word, so a short
 * query like `ant` never lands on `elephants` in the middle of a word. It reads
 * the story text for the grown-up's reading level plus the shared title, hook,
 * quick facts, tags and glossary, so the shelf matches what the kid can see.
 * Typed shelf names (for example `space` or `animals`) show the whole shelf,
 * and words of four or more letters also forgive one letter of fuzziness in a
 * story title or tag, so `wale` finds Blue Whale and `pengin` finds Penguin.
 */
export function filterArticles({
  query,
  category,
  favoritesOnly,
  favorites,
  readingLevel,
}: ShelfFilter): ExploreArticle[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return STARTER_ARTICLES.filter((article) => {
      if (category !== 'all' && article.category !== category) return false;
      if (favoritesOnly && !favorites.includes(article.id)) return false;
      return true;
    });
  }

  const shelfAlias = SHELF_ALIASES[needle];
  const wordStart = new RegExp(
    `(?:^|[^a-z0-9])${escapeRegExp(needle)}`,
    'i',
  );
  const allowFuzzy = needle.length >= 4;

  return STARTER_ARTICLES.filter((article) => {
    if (category !== 'all' && article.category !== category) return false;
    if (favoritesOnly && !favorites.includes(article.id)) return false;
    if (shelfAlias) return article.category === shelfAlias;

    const fields = [
      article.title,
      article.hook,
      readerBody(article, readingLevel),
      ...article.facts,
      ...(article.tags ?? []),
      ...(article.glossary ?? []).flatMap((entry) => [entry.word, entry.meaning]),
    ];
    if (fields.some((field) => wordStart.test(field))) return true;
    if (!allowFuzzy) return false;

    return storySearchWords(article).some((word) =>
      withinOneEdit(needle, word),
    );
  });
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
}: ShelfFilter): EmptySearchHelp | null {
  if (!query.trim()) return null;
  if (category === 'all' && !favoritesOnly) return null;
  const anywhere = filterArticles({
    query,
    category: 'all',
    favoritesOnly: false,
    favorites: [],
    readingLevel,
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
  article: ExploreArticle,
  count: number = READER_RELATED_COUNT,
  excludeIds: readonly string[] = [],
): ExploreArticle[] {
  const picked: ExploreArticle[] = [];
  const seen = new Set<string>([article.id, ...excludeIds]);

  const add = (candidate: ExploreArticle | undefined) => {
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
  article: ExploreArticle,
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

  try {
    const raw = window.localStorage.getItem(READER_KEY);
    if (!raw) return fallback;

    const parsed = JSON.parse(raw) as Partial<ReaderSettings> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const scaleIndex =
      typeof parsed.scaleIndex === 'number' &&
      Number.isInteger(parsed.scaleIndex) &&
      parsed.scaleIndex >= 0 &&
      parsed.scaleIndex < READER_FONT_SCALES.length
        ? parsed.scaleIndex
        : READER_SCALE_DEFAULT;

    return { scaleIndex };
  } catch {
    return fallback;
  }
}

export function saveReaderSettings(settings: ReaderSettings): void {
  try {
    window.localStorage.setItem(READER_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}
