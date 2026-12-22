/**
 * Saved level state (T-LEVEL1a): `wonderbook.level.v1` keeps the highest
 * level reached and the last celebrated level. No migration is needed; kids
 * with saved reads, stars and longer reads get their level straight from
 * those ids. Every access is guarded through `kidProgress.ts`.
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

export type SavedLevel = {
  highest: number;
  celebrated: number;
};

function cleanCelebrated(value: unknown, fallback: number): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(number)));
}

function readSavedLevel(raw: unknown): SavedLevel {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { highest: 1, celebrated: 1 };
  }
  const record = raw as Record<string, unknown>;
  const highest = cleanLevel(record.highest);
  return {
    highest,
    celebrated: cleanCelebrated(record.celebrated, highest),
  };
}

/** Read `{ highest, celebrated }`, falling back to Level 1 for bad data. */
export function loadSavedLevel(): SavedLevel {
  return readSavedLevel(loadStoredJson(LEVEL_KEY));
}

/** Save `{ highest, celebrated }` clamped into the valid level range. */
export function saveSavedLevel(state: SavedLevel): boolean {
  const highest = cleanLevel(state.highest);
  return saveStoredJson(LEVEL_KEY, {
    highest,
    celebrated: cleanCelebrated(state.celebrated, highest),
  });
}

/**
 * Compute the shown level from saved story records and keep the highest level
 * saved. A kid with progress but no level record starts with their current
 * level already celebrated, so old levels never pop up later (T-LEVEL1c).
 */
export function loadLevelProgress(): LevelProgress {
  const raw = loadStoredJson(LEVEL_KEY);
  const hasStore = Boolean(
    raw && typeof raw === 'object' && !Array.isArray(raw),
  );
  const saved = readSavedLevel(raw);
  const xp = xpFromRecords({
    readIds: loadReadIds(),
    starIds: loadStarIds(),
    scholarReadIds: loadScholarReadIds(),
  });
  const progress = calculateLevel(xp, saved.highest);
  if (!hasStore) {
    saveSavedLevel({ highest: progress.level, celebrated: progress.level });
  } else if (progress.level > saved.highest) {
    saveSavedLevel({
      highest: progress.level,
      celebrated: saved.celebrated,
    });
  }
  return progress;
}
