/**
 * Local Daily Reading Log (T11b).
 *
 * Counts seconds read while a story is open, grouped by local day and local
 * profile id. Profiles are not live yet (T10), so everything lands under the
 * `default` profile today while keeping the shape ready for sibling profiles.
 * Versioned localStorage key so T4 can migrate it into SQLite later.
 */
const STORAGE_KEY = 'wonderbook.readinglog.v1';

export const DEFAULT_PROFILE_ID = 'default';

/** Keep roughly a month of history so storage never grows without bound. */
const KEEP_DAYS = 30;

export type ReadingLog = {
  version: 1;
  profiles: Record<string, Record<string, number>>;
};

export type ReadingLogDay = {
  dateKey: string;
  dayIndex: number;
  seconds: number;
  minutes: number;
};

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local calendar day key (never UTC, so evenings stay on the right day). */
export function localDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

function emptyLog(): ReadingLog {
  return { version: 1, profiles: {} };
}

export function loadReadingLog(): ReadingLog {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyLog();
    const parsed = JSON.parse(raw) as Partial<ReadingLog> | null;
    if (!parsed || typeof parsed !== 'object') return emptyLog();

    const profiles: Record<string, Record<string, number>> = {};
    const rawProfiles = parsed.profiles;
    if (rawProfiles && typeof rawProfiles === 'object') {
      for (const [profileId, days] of Object.entries(rawProfiles)) {
        if (!days || typeof days !== 'object') continue;
        const cleanDays: Record<string, number> = {};
        for (const [dateKey, seconds] of Object.entries(days)) {
          if (
            typeof seconds === 'number' &&
            Number.isFinite(seconds) &&
            seconds > 0
          ) {
            cleanDays[dateKey] = seconds;
          }
        }
        profiles[profileId] = cleanDays;
      }
    }
    return { version: 1, profiles };
  } catch {
    return emptyLog();
  }
}

function saveReadingLog(log: ReadingLog): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(log));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

/** Adds reading seconds to today's log and returns the saved log. */
export function addReadingSeconds(
  seconds: number,
  profileId: string = DEFAULT_PROFILE_ID,
  now: Date = new Date(),
): ReadingLog {
  const log = loadReadingLog();
  if (!Number.isFinite(seconds) || seconds <= 0) return log;

  const days = { ...(log.profiles[profileId] ?? {}) };
  const today = localDateKey(now);
  days[today] = (days[today] ?? 0) + seconds;

  // Prune older days so the local log stays small forever.
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - KEEP_DAYS);
  const cutoffKey = localDateKey(cutoff);
  for (const key of Object.keys(days)) {
    if (key < cutoffKey) delete days[key];
  }

  log.profiles[profileId] = days;
  saveReadingLog(log);
  return log;
}

/** Last `count` local days ending today, oldest first for the 7-bar chart. */
export function readingLogLastDays(
  count = 7,
  profileId: string = DEFAULT_PROFILE_ID,
  now: Date = new Date(),
): ReadingLogDay[] {
  const log = loadReadingLog();
  const days = log.profiles[profileId] ?? {};
  const result: ReadingLogDay[] = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(now);
    date.setDate(date.getDate() - offset);
    const dateKey = localDateKey(date);
    const seconds = days[dateKey] ?? 0;
    result.push({
      dateKey,
      dayIndex: date.getDay(),
      seconds,
      minutes: Math.floor(seconds / 60),
    });
  }
  return result;
}
