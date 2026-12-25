/**
 * Local Screen-Time Timer (T11b).
 *
 * Stores the grown-up's daily limit plus seconds used today under a versioned
 * localStorage key. Keeping used time (not just an in-memory countdown) means
 * closing, force-stopping or rebooting never resets the limit. Day rollover
 * compares local date keys: a newer day starts fresh, and a stored future day
 * (clock set ahead, then fixed) falls back to a fresh today so the timer can
 * never stay stuck.
 */
import { getItem, setItem } from './localStore';
import { localDateKey } from './readingLog';

const STORAGE_KEY = 'wonderbook.screentime.v1';

export const SCREEN_TIME_LIMITS = [0, 15, 30, 45] as const;

export type ScreenTimeLimit = (typeof SCREEN_TIME_LIMITS)[number];

/** Friendly grace window so a kid can finish the sentence they are reading. */
export const READING_GRACE_SECONDS = 60;

export type ScreenTimeState = {
  version: 1;
  limitMinutes: ScreenTimeLimit;
  dateKey: string;
  usedSeconds: number;
};

function isLimit(value: unknown): value is ScreenTimeLimit {
  return SCREEN_TIME_LIMITS.includes(value as ScreenTimeLimit);
}

function isNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function overReadingLimit(
  usedSeconds: number,
  limitMinutes: ScreenTimeLimit,
): boolean {
  if (limitMinutes <= 0) return false;
  return usedSeconds >= limitMinutes * 60 + READING_GRACE_SECONDS;
}

export function loadScreenTime(now: Date = new Date()): ScreenTimeState {
  const todayKey = localDateKey(now);
  const fallback: ScreenTimeState = {
    version: 1,
    limitMinutes: 0,
    dateKey: todayKey,
    usedSeconds: 0,
  };

  try {
    const raw = getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ScreenTimeState> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const limitMinutes = isLimit(parsed.limitMinutes) ? parsed.limitMinutes : 0;
    const storedKey =
      typeof parsed.dateKey === 'string' && parsed.dateKey.length > 0
        ? parsed.dateKey
        : todayKey;
    const usedSeconds = isNonNegative(parsed.usedSeconds)
      ? parsed.usedSeconds
      : 0;

    // Newer local day starts fresh.
    if (todayKey > storedKey) {
      return {
        version: 1,
        limitMinutes,
        dateKey: todayKey,
        usedSeconds: 0,
      };
    }
    // A stored day in the future means the device clock was set ahead and then
    // fixed. A future day cannot be trusted, so treat today as a fresh day and
    // switch the key to today. Otherwise the timer would stay stuck until that
    // date arrives and the kid would hit Time's Up straight away every day.
    if (storedKey > todayKey) {
      return {
        version: 1,
        limitMinutes,
        dateKey: todayKey,
        usedSeconds: 0,
      };
    }
    return {
      version: 1,
      limitMinutes,
      dateKey: storedKey,
      usedSeconds,
    };
  } catch {
    return fallback;
  }
}

export function saveScreenTime(state: ScreenTimeState): void {
  try {
    setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

export function saveScreenTimeLimit(
  limitMinutes: ScreenTimeLimit,
  now: Date = new Date(),
): ScreenTimeState {
  const current = loadScreenTime(now);
  const next: ScreenTimeState = { ...current, limitMinutes };
  saveScreenTime(next);
  return next;
}

/** Adds reading seconds to today's used total and persists the new state. */
export function recordScreenTime(
  seconds: number,
  limitMinutes: ScreenTimeLimit,
  now: Date = new Date(),
): ScreenTimeState {
  const current = loadScreenTime(now);
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const next: ScreenTimeState = {
    ...current,
    limitMinutes,
    usedSeconds: current.usedSeconds + safeSeconds,
  };
  saveScreenTime(next);
  return next;
}
