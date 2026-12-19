/**
 * Local Daily Reading Log (T11b).
 *
 * Counts seconds read while a story is open, grouped by local day and local
 * profile id. Profiles are not live yet (T10), so everything lands under the
 * `default` profile today while keeping the shape ready for sibling profiles.
 * Versioned localStorage key so T4 can migrate it into SQLite later.
 */
const STORAGE_KEY = 'wonderbook.readinglog.v1';

/**
 * Every local day the kid ever read (T-FIX27). The Daily Reading Log trims to
 * 30 days, so `Days explored` and the 3/7/14 day badges count from this tiny
 * permanent list instead: one `YYYY-MM-DD` entry per day, never trimmed.
 */
const DAYS_KEY = 'wonderbook.days.v1';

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

/** Today's wins are kept only for the current local day, never as a streak. */
export type TodayWins = {
  day: string;
  storyIds: string[];
  starIds: string[];
};

const TODAY_KEY = 'wonderbook.today.v1';

type TodayStore = {
  version: 1;
  day: string;
  storyIds: string[];
  starIds: string[];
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

type DaysStore = {
  version: 1;
  days: string[];
};

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function cleanDayKey(value: unknown): string {
  if (typeof value !== 'string') return '';
  const day = value.trim();
  return DAY_KEY_PATTERN.test(day) ? day : '';
}

/** Deduplicate and sort day keys so the permanent list stays tiny and stable. */
function cleanDayKeys(values: unknown[]): string[] {
  const days = new Set<string>();
  for (const value of values) {
    const day = cleanDayKey(value);
    if (day) days.add(day);
  }
  return [...days].sort();
}

function saveExploreDays(days: string[]): void {
  try {
    const store: DaysStore = { version: 1, days };
    window.localStorage.setItem(DAYS_KEY, JSON.stringify(store));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

/** Every day already kept in the trimmed Daily Reading Log, for the one-time copy. */
function readingLogDayKeys(): string[] {
  const keys: string[] = [];
  for (const profile of Object.values(loadReadingLog().profiles)) {
    keys.push(...Object.keys(profile));
  }
  return cleanDayKeys(keys);
}

/**
 * The permanent explored-day list. On first load (or after older versions of
 * the app only kept the reading log) any days already in the log are copied in,
 * so nobody loses a day when the 30 day trim runs later.
 */
export function loadExploreDays(): string[] {
  try {
    const raw = window.localStorage.getItem(DAYS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DaysStore> | null;
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.days)) {
        return cleanDayKeys(parsed.days);
      }
    }
  } catch {
    // Fall through and rebuild from the reading log below.
  }
  const days = readingLogDayKeys();
  // A brand-new kid has no old days, so never write an empty key for nothing.
  if (days.length > 0) saveExploreDays(days);
  return days;
}

/** Remember one explored day forever. Does nothing when it is already saved. */
export function addExploreDay(dateKey: string): void {
  const day = cleanDayKey(dateKey);
  if (!day) return;
  const days = loadExploreDays();
  if (days.includes(day)) return;
  saveExploreDays(cleanDayKeys([...days, day]));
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

  // Copy any pre-T-FIX27 days and add today before the trim below, so an
  // upgrade can never lose older explored days.
  addExploreDay(today);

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

function cleanWinIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const id = item.trim().slice(0, 80);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    clean.push(id);
  }
  return clean;
}

function readTodayStore(now: Date): TodayWins {
  const today = localDateKey(now);
  const empty: TodayWins = { day: today, storyIds: [], starIds: [] };
  try {
    const raw = window.localStorage.getItem(TODAY_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<TodayStore> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.day !== today) {
      return empty;
    }
    return {
      day: today,
      storyIds: cleanWinIds(parsed.storyIds),
      starIds: cleanWinIds(parsed.starIds),
    };
  } catch {
    return empty;
  }
}

/**
 * Today's distinct stories read and stars earned. A new local day starts at
 * zero, while the permanent read and star records stay untouched.
 */
export function loadTodayWins(now: Date = new Date()): TodayWins {
  return readTodayStore(now);
}

function recordTodayId(
  field: 'storyIds' | 'starIds',
  id: string,
  now: Date,
): void {
  const cleanId = id.trim().slice(0, 80);
  if (!cleanId) return;
  const current = readTodayStore(now);
  if (current[field].includes(cleanId)) return;
  const next: TodayWins = {
    ...current,
    [field]: [...current[field], cleanId],
  };
  try {
    const store: TodayStore = { version: 1, ...next };
    window.localStorage.setItem(TODAY_KEY, JSON.stringify(store));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

/** Remember that this story was finished today. */
export function recordTodayStory(id: string, now: Date = new Date()): void {
  recordTodayId('storyIds', id, now);
}

/** Remember that this story's quiz star was earned today. */
export function recordTodayStar(id: string, now: Date = new Date()): void {
  recordTodayId('starIds', id, now);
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
