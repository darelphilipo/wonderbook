/**
 * Saved level state (T-LEVEL1a) and one-time level-up celebrations
 * (T-LEVEL1c): `wonderbook.level.v1` keeps the highest level reached and the
 * last celebrated level. Old stores without the version marker start with the
 * current level already celebrated, so levels earned before this shipped never
 * pop up. Every access is guarded through `kidProgress.ts`.
 */

import {
  loadReadIds,
  loadScholarReadIds,
  loadStarIds,
} from '../content/explore';
import {
  calculateLevel,
  cleanLevel,
  MAX_LEVEL,
  xpFromRecords,
  type LevelProgress,
} from '../content/levels';
import { loadStoredJson, saveStoredJson } from './kidProgress';

export const LEVEL_KEY = 'wonderbook.level.v1';

/** Version marker for stores that track uncelebrated level-ups (T-LEVEL1c). */
const LEVEL_VERSION = 2;

export type SavedLevel = {
  highest: number;
  celebrated: number;
};

type TrackedLevel = SavedLevel & { version: number };

function cleanCelebrated(value: unknown, fallback: number): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(number)));
}

/**
 * Read only stores written with the T-LEVEL1c version marker. A missing store
 * or an older T-LEVEL1a store returns null so its progress can be marked as
 * already celebrated once.
 */
function readTrackedLevel(raw: unknown): TrackedLevel | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  if (record.version !== LEVEL_VERSION) return null;
  const highest = cleanLevel(record.highest);
  return {
    version: LEVEL_VERSION,
    highest,
    celebrated: cleanCelebrated(record.celebrated, highest),
  };
}

/** Highest level floor saved by an older T-LEVEL1a store, if any. */
function readLegacyHighest(raw: unknown): number {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 1;
  const record = raw as Record<string, unknown>;
  return cleanLevel(record.highest);
}

/** Read `{ highest, celebrated }`, falling back to Level 1 for bad data. */
export function loadSavedLevel(): SavedLevel {
  const tracked = readTrackedLevel(loadStoredJson(LEVEL_KEY));
  if (!tracked) return { highest: 1, celebrated: 1 };
  return { highest: tracked.highest, celebrated: tracked.celebrated };
}

/** Save `{ highest, celebrated }` clamped into the valid level range. */
export function saveSavedLevel(state: SavedLevel): boolean {
  const highest = cleanLevel(state.highest);
  return saveStoredJson(LEVEL_KEY, {
    version: LEVEL_VERSION,
    highest,
    celebrated: cleanCelebrated(state.celebrated, highest),
  });
}

/**
 * Compute the shown level from saved story records and keep the highest level
 * saved. A kid with progress but no T-LEVEL1c store (including one who used
 * the earlier level store) starts with their current level already celebrated,
 * so old levels never pop up later.
 */
export function loadLevelProgress(): LevelProgress {
  const raw = loadStoredJson(LEVEL_KEY);
  const tracked = readTrackedLevel(raw);
  const records = {
    readIds: loadReadIds(),
    starIds: loadStarIds(),
    scholarReadIds: loadScholarReadIds(),
  };
  const xp = xpFromRecords(records);
  if (!tracked) {
    const progress = calculateLevel(xp, readLegacyHighest(raw), records);
    saveSavedLevel({ highest: progress.level, celebrated: progress.level });
    return progress;
  }
  const progress = calculateLevel(xp, tracked.highest, records);
  if (progress.level > tracked.highest) {
    saveSavedLevel({
      highest: progress.level,
      celebrated: tracked.celebrated,
    });
  }
  return progress;
}

/**
 * Current level plus the highest uncelebrated level waiting for its one-time
 * card (null when every reached level has already been celebrated).
 */
export function loadLevelState(): {
  progress: LevelProgress;
  pendingCelebration: number | null;
} {
  const progress = loadLevelProgress();
  const saved = loadSavedLevel();
  return {
    progress,
    pendingCelebration:
      progress.level > saved.celebrated ? progress.level : null,
  };
}

/**
 * Remember that the level-up card was shown, saving `celebrated` so the same
 * level never shows again. The highest earned level stays untouched.
 */
export function markLevelCelebrated(level: number): boolean {
  const tracked = readTrackedLevel(loadStoredJson(LEVEL_KEY));
  if (!tracked) return false;
  const shown = Math.min(tracked.highest, cleanLevel(level));
  return saveSavedLevel({
    highest: tracked.highest,
    celebrated: Math.max(tracked.celebrated, shown),
  });
}
