/**
 * Learning level math (T-LEVEL1a).
 *
 * XP comes only from learning: a finished story, a quiz star and a longer
 * story read. Every story counts at most once for each kind, and ids for
 * stories no longer bundled are skipped so removed content never counts. The
 * level never goes down: the saved highest level in `wonderbook.level.v1`
 * floors the level shown (T-LEVEL1a/T-LEVEL1b).
 */

import { copy } from '../i18n';
import { STARTER_ARTICLES } from './explore';

export const MAX_LEVEL = 100;
export const XP_PER_STORY = 10;
export const XP_PER_STAR = 5;
export const XP_PER_LONGER_STORY = 5;
/** Short enough that the stories in the app today can reach every title. */
export const LEVELS_PER_TITLE = 5;

const STARTER_IDS = new Set(STARTER_ARTICLES.map((article) => article.id));

export type LevelRecords = {
  readIds?: readonly unknown[];
  starIds?: readonly unknown[];
  scholarReadIds?: readonly unknown[];
};

export type LevelGoal = 'stories' | 'more' | 'finished';

export type RemainingLearning = {
  /** Bundled stories with no finished read yet. */
  unreadStories: number;
  /** Bundled stories whose quiz star is not earned yet. */
  unearnedStars: number;
  /** Bundled stories with no longer read yet. */
  unreadLongerStories: number;
  /** XP still available from all three kinds of learning. */
  remainingXp: number;
};

export type LevelProgress = {
  level: number;
  title: string;
  xp: number;
  xpIntoLevel: number;
  /** Total XP needed to reach the next level (capped at Level 100). */
  xpForNextLevel: number;
  /** XP still needed to reach the next level (0 at Level 100). */
  xpToNextLevel: number;
  /** Remaining XP divided by 10, rounded up (0 at Level 100). */
  storiesToNext: number;
  /** What is really left to learn from the bundled stories right now. */
  remainingXp: number;
  unreadStories: number;
  unearnedStars: number;
  unreadLongerStories: number;
  /**
   * `stories` when the child can reach the next level by reading unread
   * stories alone, `more` when quiz stars or longer reads are also needed,
   * and `finished` when nothing bundled is left to do.
   */
  nextGoal: LevelGoal;
};

/** A whole number of XP; bad or negative input counts as 0. */
function cleanXp(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
}

/** Clamp any saved or computed level into 1..MAX_LEVEL. */
export function cleanLevel(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(number)));
}

/**
 * Total XP needed to reach `level`. Level 1 starts at 0 XP; Level 10 is
 * 325 XP and Level 100 (the cap) is 9,332 XP.
 */
export function xpForLevel(level: number): number {
  const clamped = cleanLevel(level);
  return Math.round(15 * (clamped - 1) ** 1.4);
}

/** The level reached at a total XP amount (never below 1 or above 100). */
export function levelForXp(xp: number): number {
  const total = cleanXp(xp);
  let level = 1;
  while (level < MAX_LEVEL && xpForLevel(level + 1) <= total) {
    level += 1;
  }
  return level;
}

/** How full the level ring is, from 0 to 100. Full at the top level or done. */
export function levelPercent(progress: LevelProgress): number {
  const maxed = progress.level >= MAX_LEVEL;
  const finished = progress.nextGoal === 'finished';
  if (maxed || finished) return 100;
  const start = xpForLevel(progress.level);
  const span = Math.max(1, progress.xpForNextLevel - start);
  return Math.max(
    0,
    Math.min(100, Math.round((progress.xpIntoLevel / span) * 100)),
  );
}

/** Which of the ten titles a level has, from 0. */
function titleBand(level: number): number {
  return Math.min(
    copy.levels.titles.length - 1,
    Math.floor((cleanLevel(level) - 1) / LEVELS_PER_TITLE),
  );
}

/** One of ten kid titles, one for every five levels. */
export function levelTitle(level: number): string {
  const titles = copy.levels.titles;
  return titles[titleBand(level)] ?? titles[0];
}

/** The mascot dressed for that title, in `public/media/mascot/`. */
export function levelMascotFile(level: number): string {
  return `rex-level-${String(titleBand(level) + 1).padStart(2, '0')}.webp`;
}

function countUniqueExisting(
  ids: readonly unknown[] | undefined,
  existing: ReadonlySet<string>,
): number {
  if (!Array.isArray(ids)) return 0;
  const seen = new Set<string>();
  let count = 0;
  for (const id of ids) {
    if (typeof id !== 'string' || !existing.has(id) || seen.has(id)) continue;
    seen.add(id);
    count += 1;
  }
  return count;
}

function existingSet(existingIds: Iterable<string>): ReadonlySet<string> {
  return existingIds instanceof Set
    ? (existingIds as ReadonlySet<string>)
    : new Set(existingIds);
}

/**
 * Counts what is still left to learn from the bundled stories: 10 XP per
 * unread story, 5 per unearned quiz star and 5 per unread longer story.
 */
export function remainingFromRecords(
  records: LevelRecords,
  existingIds: Iterable<string> = STARTER_IDS,
): RemainingLearning {
  const existing = existingSet(existingIds);
  const total = existing.size;
  const unreadStories = Math.max(
    0,
    total - countUniqueExisting(records.readIds, existing),
  );
  const unearnedStars = Math.max(
    0,
    total - countUniqueExisting(records.starIds, existing),
  );
  const unreadLongerStories = Math.max(
    0,
    total - countUniqueExisting(records.scholarReadIds, existing),
  );
  return {
    unreadStories,
    unearnedStars,
    unreadLongerStories,
    remainingXp:
      unreadStories * XP_PER_STORY +
      unearnedStars * XP_PER_STAR +
      unreadLongerStories * XP_PER_LONGER_STORY,
  };
}

/**
 * Total learning XP from the saved story id lists. Each kind counts once per
 * story that still exists: 10 for a read, 5 for a quiz star and 5 for a longer
 * story read. Unknown or duplicate ids are ignored.
 */
export function xpFromRecords(
  records: LevelRecords,
  existingIds: Iterable<string> = STARTER_IDS,
): number {
  const existing = existingSet(existingIds);
  const read = countUniqueExisting(records.readIds, existing);
  const stars = countUniqueExisting(records.starIds, existing);
  const longer = countUniqueExisting(records.scholarReadIds, existing);
  return (
    read * XP_PER_STORY +
    stars * XP_PER_STAR +
    longer * XP_PER_LONGER_STORY
  );
}

/**
 * Level details from total XP, floored by a saved highest level so removing
 * a story never lowers the level a kid already reached. At Level 100 the
 * progress is complete: `xpToNextLevel` and `storiesToNext` are 0.
 */
export function calculateLevel(
  xp: number,
  savedHighest: number = 1,
  records: LevelRecords = {},
  existingIds: Iterable<string> = STARTER_IDS,
): LevelProgress {
  const total = cleanXp(xp);
  const computed = levelForXp(total);
  const level = Math.max(computed, cleanLevel(savedHighest));
  const levelStartXp = xpForLevel(level);
  const xpForNextLevel = xpForLevel(level + 1);
  const xpIntoLevel = Math.max(0, total - levelStartXp);
  const remaining =
    level >= MAX_LEVEL
      ? 0
      : Math.max(0, xpForNextLevel - Math.max(total, levelStartXp));
  const left = remainingFromRecords(records, existingIds);
  const nextGoal: LevelGoal =
    level >= MAX_LEVEL || left.remainingXp === 0
      ? 'finished'
      : left.unreadStories * XP_PER_STORY >= remaining
        ? 'stories'
        : 'more';
  return {
    level,
    title: levelTitle(level),
    xp: total,
    xpIntoLevel,
    xpForNextLevel,
    xpToNextLevel: remaining,
    storiesToNext: Math.ceil(remaining / XP_PER_STORY),
    remainingXp: left.remainingXp,
    unreadStories: left.unreadStories,
    unearnedStars: left.unearnedStars,
    unreadLongerStories: left.unreadLongerStories,
    nextGoal,
  };
}
