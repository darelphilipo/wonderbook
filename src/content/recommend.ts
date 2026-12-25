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
  type ExploreCategory,
  type StoryIndexEntry,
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
  article: StoryIndexEntry;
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

function linked(source: StoryIndexEntry, candidate: StoryIndexEntry): boolean {
  return (
    Boolean(source.related?.includes(candidate.id)) ||
    Boolean(candidate.related?.includes(source.id))
  );
}

function scoreArticle(
  article: StoryIndexEntry,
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
      if (!(source.tags ?? []).some((tag) => articleTags.has(tag))) continue;
      // T-FIX61: never name a story from another shelf just because they
      // share a tag. Same-shelf or linked stories can still be named.
      if (source.category !== article.category && !linked(source, article)) {
        continue;
      }
      likedTagTitle = source.title;
      break;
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
    sharedLikedTags.length > 0 ||
    heartsOnShelf > 0 ||
    readsOnShelf > 0 ||
    sharedReadTags.length > 0
  ) {
    // T-FIX61: a shared tag from another shelf falls back to `More <shelf>`
    // instead of naming a story that has no real link to this one.
    reason = { kind: 'moreShelf', category: article.category };
  } else {
    reason = { kind: 'newShelf', category: article.category };
  }

  return { article, reason, score };
}

/**
 * Small deterministic PRNG (mulberry32) so tests and tools can seed tie
 * breaks without any network, storage or global state.
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function safeRandomUnit(random: () => number): number {
  const raw = random();
  return Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999) : 0;
}

/**
 * Seed a trail from the kid's saved signals so the same trail keeps the same
 * fair tie order while different trails get different tie breaks.
 */
function signalsSeed(signals: TrailSignals): number {
  const key = [
    ...uniqueKnown(signals.readIds),
    '|',
    ...uniqueKnown(signals.favoriteIds),
    '|',
    ...uniqueKnown(signals.starIds),
  ].join('\u0001');
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function defaultRandom(signals: TrailSignals): () => number {
  return createSeededRandom(signalsSeed(signals));
}

/**
 * Break equal-score ties with a seeded random source instead of always
 * picking whichever story happens to be first in the bundled list. With no
 * explicit seed the trail itself seeds the order, so the same saved records
 * stay in the same order when Explore opens again.
 */
export function scoreCandidates(
  signals: TrailSignals,
  random: () => number = defaultRandom(signals),
): TrailPick[] {
  const read = new Set(uniqueKnown(signals.readIds));
  const unread = STARTER_ARTICLES.filter((article) => !read.has(article.id));
  const pool = unread.length > 0 ? unread : STARTER_ARTICLES;
  const context = buildContext(signals);
  return pool
    .map((article) => ({
      pick: scoreArticle(article, context),
      tie: safeRandomUnit(random),
    }))
    .sort(
      (a, b) =>
        b.pick.score - a.pick.score ||
        a.tie - b.tie ||
        (ORDER.get(a.pick.article.id) ?? 0) -
          (ORDER.get(b.pick.article.id) ?? 0),
    )
    .map((item) => item.pick);
}

/**
 * Keep at least two shelves in a short row when another grounded pick is
 * available. Only the lowest-ranked pick in the row is swapped, so the
 * strongest matches stay on top.
 */
function selectDiversePicks(
  ranked: TrailPick[],
  limit: number,
  eligible: TrailPick[] = ranked,
): TrailPick[] {
  const top = ranked.slice(0, limit);
  if (top.length < 2) return top;
  const firstShelf = top[0].article.category;
  if (top.some((pick) => pick.article.category !== firstShelf)) return top;
  const topIds = new Set(top.map((pick) => pick.article.id));
  const other = eligible.find(
    (pick) =>
      pick.article.category !== firstShelf &&
      !topIds.has(pick.article.id),
  );
  if (!other) return top;
  return [...top.slice(0, top.length - 1), other];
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
  random: () => number = defaultRandom(signals),
): TrailPick[] {
  if (limit <= 0) return [];
  if (isColdStart(signals)) return coldStartPicks().slice(0, limit);
  const ranked = scoreCandidates(signals, random);
  const grounded = ranked.filter((pick) => pick.reason.kind !== 'newShelf');
  const primary = selectDiversePicks(grounded, limit, grounded);
  if (primary.length >= limit) return primary;
  const chosen = new Set(primary.map((pick) => pick.article.id));
  return [
    ...primary,
    ...ranked
      .filter((pick) => !chosen.has(pick.article.id))
      .slice(0, limit - primary.length),
  ];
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
  random: () => number = defaultRandom(signals),
): TrailPick[] {
  if (limit <= 0) return [];
  if (category === 'all') return recommendStories(signals, limit, random);

  const picks: TrailPick[] = [];
  const seen = new Set<string>();
  const add = (pick: TrailPick) => {
    if (picks.length >= limit || seen.has(pick.article.id)) return;
    seen.add(pick.article.id);
    picks.push(pick);
  };

  recommendStories(signals, limit * 4, random)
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
  random?: () => number;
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
  random,
}: ExplorePicksOptions): TrailPick[] {
  if (limit <= 0) return [];
  const readIds = uniqueKnown(signals.readIds);
  const favoriteIds = uniqueKnown(signals.favoriteIds);
  if (readIds.length === 0 && favoriteIds.length === 0) return [];

  const excluded = new Set(excludeIds);
  const ranked = scoreCandidates(
    signals,
    random ?? defaultRandom(signals),
  ).filter((pick) => !excluded.has(pick.article.id));
  const grounded = ranked.filter((pick) => pick.reason.kind !== 'newShelf');
  if (grounded.length >= limit) {
    return selectDiversePicks(grounded, limit, grounded);
  }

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
  /** T-FIX52: Today's Discovery id to skip while other stories can be shown. */
  skipId?: string;
};

function surprisePool(scope: SurpriseScope): StoryIndexEntry[] {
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
  const cycle = uniqueKnown(cycleIds);
  // T-FIX49: keep remembered stories from other shelves when a shelf or My
  // favorites is on. A fully shown shelf forgets only its own stories, so a
  // tap on Space never makes the All list forget what was already shown.
  const outsideCycle = cycle.filter((id) => !poolIds.has(id));
  const poolCycle = cycle.filter((id) => poolIds.has(id));
  let baseCycle = poolCycle;
  let lastShown: string | null = null;
  if (poolCycle.length > 0 && poolCycle.length >= pool.length) {
    lastShown = poolCycle[poolCycle.length - 1] ?? null;
    baseCycle = [];
  }

  const shown = new Set(baseCycle);
  if (lastShown) shown.add(lastShown);
  const read = new Set(uniqueKnown(signals.readIds));

  const unseen = pool.filter((article) => !shown.has(article.id));
  const unseenUnread = unseen.filter((article) => !read.has(article.id));
  // T-FIX52: never offer Today's Discovery while another story is left to
  // show in the pool. When it is the only story left, it still gets its turn.
  const skipId = scope.skipId;
  const withoutSkip = (list: StoryIndexEntry[]) =>
    skipId ? list.filter((article) => article.id !== skipId) : list;
  const unseenUnreadFit = withoutSkip(unseenUnread);
  const unseenFit = withoutSkip(unseen);
  const freshPool = withoutSkip(pool);
  let candidates: StoryIndexEntry[];
  if (unseenUnreadFit.length > 0) {
    candidates = unseenUnreadFit;
  } else if (unseenFit.length > 0) {
    candidates = unseenFit;
  } else if (unseenUnread.length > 0) {
    candidates = unseenUnread;
  } else if (unseen.length > 0) {
    candidates = unseen;
  } else {
    candidates = freshPool.length > 0 ? freshPool : pool;
  }

  const context = buildContext(signals);
  const everyFourth = pickNumber > 0 && pickNumber % 4 === 0;
  let forcedShelf: ExploreCategory | null = null;
  if (everyFourth) {
    const least = context.leastExplored;
    const shelfPool = candidates.filter(
      (article) => article.category === least,
    );
    if (shelfPool.length > 0) {
      candidates = shelfPool;
      forcedShelf = least;
    }
  }

  const chosen = candidates[safeRandomIndex(random, candidates.length)];
  const pick = scoreArticle(chosen, context);
  if (forcedShelf) {
    pick.reason = { kind: 'newShelf', category: forcedShelf };
  }

  const nextSurpriseIds = [...outsideCycle, ...baseCycle, chosen.id];
  return { pick, nextSurpriseIds };
}

/** Reads the kid's local read, heart and star signals. */
export function loadTrailSignals(): TrailSignals {
  return {
    readIds: loadReadIds(),
    favoriteIds: loadFavorites(),
    starIds: loadStarIds(),
  };
}

/** Trail picks straight from the on-device records (T-RECO2 renders them). */
export function recommendFromStorage(
  limit: number = TRAIL_PICK_LIMIT,
  random?: () => number,
): TrailPick[] {
  return recommendStories(loadTrailSignals(), limit, random);
}

export type SurpriseState = {
  cycleIds: string[];
  picks: number;
};

type SurpriseStore = {
  version: 2;
  cycle: string[];
  picks: number;
};

function cleanSavedIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = value.filter((id): id is string => typeof id === 'string');
  return uniqueKnown(ids);
}

/**
 * Reads the full Surprise Me cycle and tap count from `wonderbook.surprise.v1`.
 * Old saved lists of ids (an array) still load as the current cycle, so no
 * saved progress is lost.
 */
export function loadSurpriseState(): SurpriseState {
  const parsed = loadStoredJson(SURPRISE_KEY);
  if (Array.isArray(parsed)) {
    const cycleIds = cleanSavedIds(parsed);
    return { cycleIds, picks: cycleIds.length };
  }
  if (parsed && typeof parsed === 'object') {
    const store = parsed as { cycle?: unknown; picks?: unknown };
    const cycleIds = cleanSavedIds(store.cycle);
    const picks =
      typeof store.picks === 'number' && Number.isFinite(store.picks)
        ? Math.max(0, Math.floor(store.picks))
        : cycleIds.length;
    return { cycleIds, picks };
  }
  return { cycleIds: [], picks: 0 };
}

/** Saves the full cycle and tap count, keeping only bundled story ids. */
export function saveSurpriseState(state: SurpriseState): SurpriseState {
  const cycleIds = uniqueKnown(state.cycleIds);
  const picks = Number.isFinite(state.picks)
    ? Math.max(0, Math.floor(state.picks))
    : cycleIds.length;
  const store: SurpriseStore = { version: 2, cycle: cycleIds, picks };
  saveStoredJson(SURPRISE_KEY, store);
  return { cycleIds, picks };
}

/** Picks a Surprise Me story from storage, saving the cycle and tap count. */
export function pickSurpriseFromStorage(
  random: () => number = Math.random,
  scope: SurpriseScope = {},
): { pick: TrailPick; nextSurpriseIds: string[] } {
  const signals = loadTrailSignals();
  const state = loadSurpriseState();
  const pickNumber = state.picks + 1;
  const result = pickSurpriseRecommendation(
    signals,
    state.cycleIds,
    pickNumber,
    random,
    scope,
  );
  saveSurpriseState({ cycleIds: result.nextSurpriseIds, picks: pickNumber });
  return result;
}

/** Explains why one story fits the kid's local trail, using the same scoring. */
export function explainStory(
  article: StoryIndexEntry,
  signals: TrailSignals = loadTrailSignals(),
): TrailPick {
  return scoreArticle(article, buildContext(signals));
}

/**
 * Kid-simple reason line from `en.json` for any Trail pick. T-FIX52: when the
 * reason names the story that is open, say it goes well with this story.
 */
/**
 * T-FIX61: reason line for a Keep exploring card at the end of a story. A
 * pick listed in the open story's `related_ids` always says it goes well with
 * this story, even when the engine would otherwise name a different story.
 */
export function nextReadReasonText(
  openArticle: Pick<StoryIndexEntry, 'id' | 'title' | 'related'>,
  nextArticle: StoryIndexEntry,
  signals: TrailSignals,
): string {
  if (openArticle.related?.includes(nextArticle.id)) {
    return copy.explore.trail.reasons.goesWell;
  }
  return trailReasonText(
    explainStory(nextArticle, signals).reason,
    openArticle.title,
  );
}

export function trailReasonText(
  reason: TrailReason,
  openTitle?: string,
): string {
  switch (reason.kind) {
    case 'liked':
      if (openTitle !== undefined && reason.title === openTitle) {
        return copy.explore.trail.reasons.goesWell;
      }
      return format(copy.explore.trail.reasons.liked, { title: reason.title });
    case 'read':
      if (openTitle !== undefined && reason.title === openTitle) {
        return copy.explore.trail.reasons.goesWell;
      }
      return format(copy.explore.trail.reasons.read, { title: reason.title });
    case 'likeStory':
      if (openTitle !== undefined && reason.title === openTitle) {
        return copy.explore.trail.reasons.goesWell;
      }
      return format(copy.explore.trail.reasons.likeStory, {
        title: reason.title,
      });
    case 'moreShelf':
    case 'newShelf':
      return format(copy.explore.trail.reasons.moreShelf, {
        shelf: copy.explore.categories[reason.category].toLowerCase(),
      });
  }
}
