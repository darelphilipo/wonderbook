/**
 * Local progress model and badges (T-PROG1).
 *
 * Everything here reads the kid's existing on-device records: opened stories,
 * Quick Quiz stars, Fact Cards, Field Notebook drawings and the Daily Reading
 * Log. No network, no accounts, no new tracking. Earned badge dates live under
 * `wonderbook.badges.v1`, so T4 can migrate this key into SQLite later without
 * ever taking a badge away when content changes.
 */

import { format, copy } from '../i18n';
import { loadNotebookCards } from '../storage/cards';
import { loadStoredJson, saveStoredJson } from '../storage/kidProgress';
import {
  loadNotebookPages,
  type SavedNotebookPage,
} from '../storage/notebookPages';
import { loadExploreDays, localDateKey } from '../storage/readingLog';
import {
  EXPLORE_CATEGORIES,
  STARTER_ARTICLES,
  loadReadIds,
  loadScholarReadIds,
  loadStarIds,
} from './explore';
import {
  MIN_SHELF_STORIES,
  SHELF_IDS,
  SHELVES,
  shelfIsOpen,
  type ShelfDefinition,
  type ShelfId,
} from './shelves';

/** Shelves that can earn an Expert badge, read from the one shelf list. */
export const PROGRESS_SHELVES = SHELF_IDS;

export type ProgressShelf = ShelfId;

/** Versioned key so T4 migrates badge dates instead of resetting them. */
export const BADGES_KEY = 'wonderbook.badges.v1';

/** One local progress record used to calculate counts and badges. */
export type ProgressSnapshot = {
  /** Story ids opened from `wonderbook.read.v1`. */
  readIds: string[];
  /** Quiz star story ids from `wonderbook.stars.v1`. */
  starIds: string[];
  /** Scholar-version reads from `wonderbook.scholar.v1` (T-SCHOLAR1b). */
  scholarReadIds?: string[];
  /** Saved Fact Cards from `wonderbook.cards.v1`. */
  factCards: number;
  /** Saved drawing pages from the Field Notebook IndexedDB store. */
  drawings: number;
  /** Local calendar days with reading time, from `wonderbook.days.v1` (never trimmed). */
  readingDays: string[];
};

export type ShelfCounts = Record<ProgressShelf, number> &
  Record<string, number>;

export type ProgressStats = {
  stories: {
    total: number;
    byShelf: ShelfCounts;
    shelfTotals: ShelfCounts;
  };
  quizStars: number;
  scholarStories: number;
  factCards: number;
  drawings: number;
  daysExplored: number;
};

export type BadgeMetric =
  | 'stories'
  | 'stars'
  | 'scholar'
  | 'cards'
  | 'drawings'
  | 'days'
  | 'shelf';

type BadgeRule = {
  id: BadgeId;
  metric: BadgeMetric;
  /** Goal for every metric except a shelf Expert badge. */
  goal?: number;
  /** Shelf used by an Expert badge; goal is 10 stories or the shelf total if smaller. */
  shelf?: ProgressShelf;
};

/** T-SCALE4a: shelf badges stay reachable when a shelf grows past 10 stories. */
export const SHELF_BADGE_GOAL = MIN_SHELF_STORIES;

export const BADGE_IDS = [
  'first-story',
  'stories-5',
  'stories-10',
  'stories-25',
  'stories-50',
  'stories-100',
  'stories-150',
  'stories-200',
  'stories-250',
  'animals-expert',
  'space-expert',
  'history-expert',
  'dinosaurs-expert',
  'body-expert',
  'earth-expert',
  'machines-expert',
  'world-expert',
  'first-star',
  'stars-10',
  'stars-25',
  'stars-50',
  'stars-100',
  'deep-diver',
  'longer-10',
  'longer-25',
  'longer-50',
  'first-drawing',
  'first-card',
  'days-3',
  'days-7',
  'days-14',
] as const;

export type BadgeId = (typeof BADGE_IDS)[number];

const CORE_BADGE_RULES_BEFORE_SHELVES: readonly BadgeRule[] = [
  { id: 'first-story', metric: 'stories', goal: 1 },
  { id: 'stories-5', metric: 'stories', goal: 5 },
  { id: 'stories-10', metric: 'stories', goal: 10 },
  { id: 'stories-25', metric: 'stories', goal: 25 },
  { id: 'stories-50', metric: 'stories', goal: 50 },
  { id: 'stories-100', metric: 'stories', goal: 100 },
  { id: 'stories-150', metric: 'stories', goal: 150 },
  { id: 'stories-200', metric: 'stories', goal: 200 },
  { id: 'stories-250', metric: 'stories', goal: 250 },
];

const CORE_BADGE_RULES_AFTER_SHELVES: readonly BadgeRule[] = [
  { id: 'first-star', metric: 'stars', goal: 1 },
  { id: 'stars-10', metric: 'stars', goal: 10 },
  { id: 'stars-25', metric: 'stars', goal: 25 },
  { id: 'stars-50', metric: 'stars', goal: 50 },
  { id: 'stars-100', metric: 'stars', goal: 100 },
  { id: 'deep-diver', metric: 'scholar', goal: 3 },
  { id: 'longer-10', metric: 'scholar', goal: 10 },
  { id: 'longer-25', metric: 'scholar', goal: 25 },
  { id: 'longer-50', metric: 'scholar', goal: 50 },
  { id: 'first-drawing', metric: 'drawings', goal: 1 },
  { id: 'first-card', metric: 'cards', goal: 1 },
  { id: 'days-3', metric: 'days', goal: 3 },
  { id: 'days-7', metric: 'days', goal: 7 },
  { id: 'days-14', metric: 'days', goal: 14 },
];

/** Badges the app makes by itself once it has enough stories. */
const GROWING_BADGES = [
  { prefix: 'stories', metric: 'stories', after: 250 },
  { prefix: 'stars', metric: 'stars', after: 100 },
  { prefix: 'longer', metric: 'scholar', after: 50 },
] as const;

/**
 * One more badge at every full 100 the bundled stories reach, so a kid never
 * runs out as the library grows: 300 stories bring `stories-300`, 200 bring
 * `stars-200`. Their words come from `progress.growingBadges`.
 */
export function growingBadgeRules(storyTotal: number): BadgeRule[] {
  return GROWING_BADGES.flatMap(({ prefix, metric, after }) => {
    const rules: BadgeRule[] = [];
    for (let goal = 100; goal <= storyTotal; goal += 100) {
      if (goal <= after) continue;
      rules.push({ id: `${prefix}-${goal}` as BadgeId, metric, goal });
    }
    return rules;
  });
}

/** Build the badge rules: one Expert badge per shelf, more as stories grow. */
export function badgeRulesForShelves(
  shelves: readonly ShelfDefinition[] = SHELVES,
  storyTotal: number = STARTER_ARTICLES.length,
): BadgeRule[] {
  const shelfRules: BadgeRule[] = shelves.map((shelf) => ({
    id: `${shelf.id}-expert` as BadgeId,
    metric: 'shelf',
    shelf: shelf.id as ProgressShelf,
  }));
  return [
    ...CORE_BADGE_RULES_BEFORE_SHELVES,
    ...shelfRules,
    ...CORE_BADGE_RULES_AFTER_SHELVES,
    ...growingBadgeRules(storyTotal),
  ];
}

/** Calm milestones, ordered from first steps to long adventures. */
export const BADGE_RULES: readonly BadgeRule[] = badgeRulesForShelves();

export type BadgeStatus = {
  id: BadgeId;
  title: string;
  hint: string;
  current: number;
  goal: number;
  remaining: number;
  earned: boolean;
  /** Local `YYYY-MM-DD` the badge was first earned, or null. */
  earnedDate: string | null;
};

export type NextBadge = BadgeStatus & { message: string };

export type ProgressReport = {
  stats: ProgressStats;
  badges: BadgeStatus[];
  newlyEarned: BadgeId[];
  nextBadge: NextBadge | null;
};

type BadgeStore = {
  version: 1;
  earned: Record<string, string>;
  /** Badge ids that already showed their one-time celebration card. */
  celebrated: string[];
};

type BadgeState = {
  earned: Record<string, string>;
  celebrated: string[];
};

type BadgeCopy = {
  title: string;
  hint: string;
  praise: string;
  unitOne: string;
  unitMany: string;
};

const KNOWN_BADGE_COPY: Record<string, BadgeCopy> = copy.progress.badges;

function shelfLabel(shelf: ShelfDefinition): string {
  const categoryLabels: Record<string, string> = copy.explore.categories;
  return categoryLabels[shelf.labelKey] ?? shelf.labelKey;
}

/**
 * Badge words for any shelf list. Saved shelves use their `en.json` copy; a
 * new test shelf gets calm words built from its label with no en.json edit.
 * Shelves below the 10-story visibility rule stay hidden through goal 0.
 */
function badgeCopyFor(
  id: string,
  shelf?: ShelfDefinition,
  goal?: number,
): BadgeCopy {
  const known = KNOWN_BADGE_COPY[id];
  if (known) {
    if (!shelf || goal === undefined || goal >= SHELF_BADGE_GOAL) return known;
    const lower = shelfLabel(shelf).toLowerCase();
    return {
      ...known,
      hint: format(copy.progress.shelfBadges.allHint, { shelf: lower }),
      praise: format(copy.progress.shelfBadges.allPraise, { shelf: lower }),
    };
  }
  const growing = /^(stories|stars|longer)-(\d+)$/.exec(id);
  if (growing) {
    const words =
      copy.progress.growingBadges[growing[1] as 'stories' | 'stars' | 'longer'];
    const count = { count: growing[2] };
    return {
      ...words,
      title: format(words.title, count),
      hint: format(words.hint, count),
      praise: format(words.praise, count),
    };
  }
  const label = shelf ? shelfLabel(shelf) : id;
  const lower = label.toLowerCase();
  const ten = (goal ?? 0) >= SHELF_BADGE_GOAL;
  return {
    title: `${label} Expert`,
    hint: format(
      ten
        ? copy.progress.shelfBadges.tenHint
        : copy.progress.shelfBadges.allHint,
      { shelf: lower },
    ),
    praise: format(
      ten
        ? copy.progress.shelfBadges.tenPraise
        : copy.progress.shelfBadges.allPraise,
      { shelf: lower },
    ),
    unitOne: 'story',
    unitMany: 'stories',
  };
}

/**
 * Words for any badge id, for screens. A new shelf or a growing badge with no
 * words of its own in `en.json` still gets a title and never breaks a screen.
 */
export function badgeWords(id: string): BadgeCopy {
  return badgeCopyFor(
    id,
    SHELVES.find((shelf) => `${shelf.id}-expert` === id),
    SHELF_BADGE_GOAL,
  );
}

function shelfForRule(
  rule: BadgeRule,
  shelves: readonly ShelfDefinition[],
): ShelfDefinition | undefined {
  if (!rule.shelf) return undefined;
  return shelves.find((shelf) => shelf.id === rule.shelf);
}

function emptyShelfCounts(
  shelves: readonly ShelfDefinition[] = SHELVES,
): ShelfCounts {
  const counts: Record<string, number> = {};
  for (const shelf of shelves) counts[shelf.id] = 0;
  return counts as ShelfCounts;
}

function cleanCount(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function cleanIds(ids: unknown[]): string[] {
  const seen = new Set<string>();
  return ids.filter((id): id is string => {
    if (typeof id !== 'string' || !id.trim() || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/**
 * Shelf badge target: 10 stories. T-CU1: a shelf with fewer than 10 stories
 * is hidden, so its badge asks for 0 and can never be earned.
 */
export function shelfBadgeGoal(storyTotal: number): number {
  const total = cleanCount(storyTotal);
  return shelfIsOpen(total) ? SHELF_BADGE_GOAL : 0;
}

/** Count every shelf total from the bundled stories, so a shelf badge is fair. */
function shelfTotals(
  shelves: readonly ShelfDefinition[] = SHELVES,
): ShelfCounts {
  const totals = emptyShelfCounts(shelves);
  for (const article of STARTER_ARTICLES) {
    totals[article.category] = (totals[article.category] ?? 0) + 1;
  }
  return totals;
}

/** Pure calculation from a snapshot, so tests and T-PROG2 can reuse it. */
export function calculateProgress(
  snapshot: ProgressSnapshot,
  shelves: readonly ShelfDefinition[] = SHELVES,
): ProgressStats {
  const articleIds = new Set(STARTER_ARTICLES.map((article) => article.id));
  const read = new Set(
    cleanIds(snapshot.readIds).filter((id) => articleIds.has(id)),
  );
  const starIds = cleanIds(snapshot.starIds).filter((id) =>
    articleIds.has(id),
  );
  const scholar = new Set(
    cleanIds(snapshot.scholarReadIds ?? []).filter((id) => articleIds.has(id)),
  );
  const byShelf = emptyShelfCounts(shelves);

  for (const article of STARTER_ARTICLES) {
    if (read.has(article.id)) {
      byShelf[article.category] = (byShelf[article.category] ?? 0) + 1;
    }
  }

  return {
    stories: {
      total: read.size,
      byShelf,
      shelfTotals: shelfTotals(shelves),
    },
    quizStars: starIds.length,
    scholarStories: scholar.size,
    factCards: cleanCount(snapshot.factCards),
    drawings: cleanCount(snapshot.drawings),
    daysExplored: cleanIds(snapshot.readingDays).length,
  };
}

function badgeNumbers(rule: BadgeRule, stats: ProgressStats): {
  current: number;
  goal: number;
} {
  if (rule.metric === 'shelf' && rule.shelf) {
    return {
      current: stats.stories.byShelf[rule.shelf] ?? 0,
      goal: shelfBadgeGoal(stats.stories.shelfTotals[rule.shelf] ?? 0),
    };
  }

  const goal = cleanCount(rule.goal ?? 0);
  switch (rule.metric) {
    case 'stories':
      return { current: stats.stories.total, goal };
    case 'stars':
      return { current: stats.quizStars, goal };
    case 'scholar':
      return { current: stats.scholarStories, goal };
    case 'cards':
      return { current: stats.factCards, goal };
    case 'drawings':
      return { current: stats.drawings, goal };
    case 'days':
      return { current: stats.daysExplored, goal };
    default:
      return { current: 0, goal };
  }
}

/**
 * Evaluate every badge against the counts. A date saved in the badge store
 * keeps a badge earned forever, even if a pack changes or a story is removed.
 */
export function evaluateBadges(
  stats: ProgressStats,
  earnedDates: Record<string, string> = {},
  shelves: readonly ShelfDefinition[] = SHELVES,
): BadgeStatus[] {
  const rules =
    shelves === SHELVES ? BADGE_RULES : badgeRulesForShelves(shelves);
  return rules.map((rule) => {
    const { current, goal } = badgeNumbers(rule, stats);
    const savedDate = earnedDates[rule.id] ?? null;
    const earned =
      Boolean(savedDate) || (goal > 0 && current >= goal);
    const badgeCopy = badgeCopyFor(
      rule.id,
      shelfForRule(rule, shelves),
      goal,
    );

    return {
      id: rule.id as BadgeId,
      title: badgeCopy.title,
      hint: badgeCopy.hint,
      current,
      goal,
      remaining: earned ? 0 : Math.max(0, goal - current),
      earned,
      earnedDate: savedDate,
    };
  });
}

export type VisibleBadges = {
  badges: BadgeStatus[];
  earned: number;
  total: number;
};

/**
 * A badge the kid can actually reach with the stories the app ships today.
 * Empty shelves (a future pack) stay hidden, and a badge that counts stories,
 * quiz stars or longer stories above the bundled total stays hidden too, so a kid who read everything never
 * sees `13 more stories to go` (T-POLISH15). Earned badges always stay.
 */
function isBadgeReachable(badge: BadgeStatus, storyTotal: number): boolean {
  if (badge.earned) return true;
  if (badge.goal <= 0) return false;
  const rule = BADGE_RULES.find((item) => item.id === badge.id);
  const oncePerStory =
    rule?.metric === 'stories' ||
    rule?.metric === 'stars' ||
    rule?.metric === 'scholar';
  if (oncePerStory && storyTotal < badge.goal) return false;
  return true;
}

/**
 * Shared badge list and count for My Trophies and Parents' Corner (T-FIX23),
 * so both screens always show the same `X of Y`. Unreachable badges are
 * hidden by the same rule in both places.
 */
export function visibleBadges(
  badges: BadgeStatus[],
  storyTotal: number = STARTER_ARTICLES.length,
): VisibleBadges {
  const visible = badges.filter((badge) =>
    isBadgeReachable(badge, storyTotal),
  );
  return {
    badges: visible,
    earned: visible.filter((badge) => badge.earned).length,
    total: visible.length,
  };
}

/**
 * The nearest badge still to earn, named in a short kid line such as
 * `Next: First Star. 1 more star to go.` Unreachable badges are skipped so a
 * future pack never shows a badge the kid cannot reach yet.
 */
export function nextBadge(
  badges: BadgeStatus[],
  storyTotal: number = STARTER_ARTICLES.length,
  rules: readonly BadgeRule[] = BADGE_RULES,
): NextBadge | null {
  const order = (id: string) => {
    const index = rules.findIndex((rule) => rule.id === id);
    return index === -1 ? rules.length : index;
  };
  const candidates = badges
    .filter((badge) => !badge.earned && isBadgeReachable(badge, storyTotal))
    .sort((a, b) => {
      if (a.remaining !== b.remaining) return a.remaining - b.remaining;
      return order(a.id) - order(b.id);
    });
  const badge = candidates[0];
  if (!badge) return null;

  const badgeCopy = badgeCopyFor(badge.id);
  const unit =
    badge.remaining === 1 ? badgeCopy.unitOne : badgeCopy.unitMany;
  return {
    ...badge,
    message: format(copy.progress.nextUp, {
      title: badge.title,
      message: format(copy.progress.moreToGo, {
        count: badge.remaining,
        unit,
      }),
    }),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanDate(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 20) : '';
}

function cleanEarnedDates(
  earned: Record<string, unknown>,
): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [id, date] of Object.entries(earned)) {
    const badgeId = id.trim().slice(0, 60);
    const dateKey = cleanDate(date);
    if (badgeId && dateKey) clean[badgeId] = dateKey;
  }
  return clean;
}

function cleanCelebratedIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const value of ids) {
    if (typeof value !== 'string') continue;
    const badgeId = value.trim().slice(0, 60);
    if (!badgeId || seen.has(badgeId)) continue;
    seen.add(badgeId);
    clean.push(badgeId);
  }
  return clean;
}

/**
 * Read the whole badge store in one pass so saving dates never drops the
 * one-time celebration list (and vice versa). Unknown badge ids are kept
 * untouched so a future pack can add badges without wiping saved dates.
 */
function readBadgeState(): BadgeState {
  const parsed = loadStoredJson(BADGES_KEY);
  if (!parsed) return { earned: {}, celebrated: [] };
  const earnedSource =
    isRecord(parsed) && isRecord(parsed.earned)
      ? parsed.earned
      : isRecord(parsed)
        ? parsed
        : {};
  return {
    earned: cleanEarnedDates(earnedSource),
    celebrated:
      isRecord(parsed) && Array.isArray(parsed.celebrated)
        ? cleanCelebratedIds(parsed.celebrated)
        : [],
  };
}

function writeBadgeState(state: BadgeState): boolean {
  const store: BadgeStore = {
    version: 1,
    earned: state.earned,
    celebrated: state.celebrated,
  };
  return saveStoredJson(BADGES_KEY, store);
}

/** Read saved badge dates. */
export function loadBadgeDates(): Record<string, string> {
  return readBadgeState().earned;
}

export function saveBadgeDates(earned: Record<string, string>): boolean {
  return writeBadgeState({
    earned: cleanEarnedDates(earned),
    celebrated: readBadgeState().celebrated,
  });
}

/** Badge ids whose one-time celebration card was already shown. */
export function loadCelebratedBadges(): string[] {
  return readBadgeState().celebrated;
}

/** Remember that these badge cards were shown so they never appear twice. */
export function markBadgesCelebrated(ids: string[]): boolean {
  const state = readBadgeState();
  return writeBadgeState({
    earned: state.earned,
    celebrated: cleanCelebratedIds([...state.celebrated, ...ids]),
  });
}

/** Earned badges still waiting for their one-time celebration card. */
export function uncelebratedBadges(
  badges: BadgeStatus[],
  celebrated: string[],
): BadgeStatus[] {
  const shown = new Set(celebrated);
  return badges.filter((badge) => badge.earned && !shown.has(badge.id));
}

/**
 * Look for newly earned badges without touching the badge store yet. The
 * celebration card records its badge date when the kid dismisses it, so a
 * passive check on app open never consumes `newlyEarned` from My Trophies.
 */
export async function findUncelebratedBadges(): Promise<BadgeStatus[]> {
  const stats = calculateProgress(await loadProgressSnapshot());
  const badges = evaluateBadges(stats, loadBadgeDates());
  return uncelebratedBadges(badges, loadCelebratedBadges());
}

/** Save today's local date for celebrated badge ids that have none yet. */
export function recordBadgeEarnedDates(
  ids: string[],
  now: Date = new Date(),
): boolean {
  const state = readBadgeState();
  const today = localDateKey(now);
  let changed = false;
  for (const value of ids) {
    const badgeId = value.trim().slice(0, 60);
    if (!badgeId || state.earned[badgeId]) continue;
    state.earned[badgeId] = today;
    changed = true;
  }
  if (!changed) return true;
  return writeBadgeState(state);
}

/** Save today's local date for every badge newly reached, never removing one. */
export function syncEarnedBadges(
  stats: ProgressStats,
  now: Date = new Date(),
): ProgressReport {
  const earned = { ...loadBadgeDates() };
  const today = localDateKey(now);
  const newlyEarned: BadgeId[] = [];

  for (const rule of BADGE_RULES) {
    if (earned[rule.id]) continue;
    const { current, goal } = badgeNumbers(rule, stats);
    if (goal > 0 && current >= goal) {
      earned[rule.id] = today;
      newlyEarned.push(rule.id as BadgeId);
    }
  }

  if (newlyEarned.length > 0) saveBadgeDates(earned);

  const badges = evaluateBadges(stats, earned);
  return {
    stats,
    badges,
    newlyEarned,
    nextBadge: nextBadge(badges),
  };
}

/** Gather the kid's local records into one snapshot for the progress model. */
export async function loadProgressSnapshot(): Promise<ProgressSnapshot> {
  const pages: SavedNotebookPage[] = (await loadNotebookPages()).pages;
  return {
    readIds: loadReadIds(),
    starIds: loadStarIds(),
    scholarReadIds: loadScholarReadIds(),
    factCards: loadNotebookCards().length,
    drawings: pages.length,
    // The permanent explored-day list (T-FIX27) so trims never lower the count.
    readingDays: loadExploreDays(),
  };
}

/**
 * Load, calculate and save any newly earned badges in one call. T-PROG2 uses
 * this to show My Trophies; the pure helpers above stay easy to test.
 */
export async function loadProgress(
  now: Date = new Date(),
): Promise<ProgressReport> {
  return syncEarnedBadges(calculateProgress(await loadProgressSnapshot()), now);
}

/** Shelves that ship open today; hidden shelves below 10 stories stay out. */
export const ACTIVE_PROGRESS_SHELVES: readonly ProgressShelf[] =
  EXPLORE_CATEGORIES;
