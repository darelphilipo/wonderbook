# PLAN REQUEST — T4

> **Why Autopilot Paused:** T4 changes the SQLite schema: moves kid progress, reading log, notebook pages/cards/stamps from localStorage/IndexedDB into @capacitor-community/sqlite on Android with IndexedDB web fallback, bulk first-launch copy, and schema-safe migrations
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Play Families). Museum / NatGeo (`#FFFDF7`).
- **Store:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook + Parents' Corner lock; live tabs only.
- **Monetization:** Free Starter + bundled Packs + Pass (Billing `>= 8.0`); buy/restore/review gated.
- **Copy & Media:** US kid English, zero em dashes in Kid; media CC0/PD/CC BY/CC BY-SA; no NC/ND/AI.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); Atkinson Hyperlegible + Phosphor.
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics 8.0.2, app 8.1.2.
- **Audio:** 9 earcons; 56px mute; lazy `SoundLab` (4 habitats, 1 clip, wave, Guess game, credits); Rex pop.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, backup off; `verify:android`.
- **Tests:** Playwright phone/tablet/wide; `reloadSettled`; saved-data fixture; smoke push, full+APK 5th; WCAG AA.
- **Gates:** `.so` 16 KB + APK/AAB; Lighthouse Perf/A11y ≥90, CLS <0.1; madge/jscpd <1%.
- **Budget:** JS <=190 KB, CSS <=21 KB gzip; build rejects story body in JS.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** per-feature; tokens; 56px; 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete }`; sets `data-text-size`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays load.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1`: finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`sound.ts`): mute (`<html data-sound>`).
  - `wonderbook.gate.v1` (tries/rest) + `pin.v1` salted SHA-256 PIN, bad = sum; 3 tries.
  - `notebook.v1` flag; drawings IndexedDB (600px, max 200); `cards.v1` Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: log, days, timer, Explore, today's.
- **Kid progress I/O (`storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON.
- **Storage boundary:** `notebookDraft.ts`; `reset.ts` clears keys + awaits drawings; smoke guards.
- **Overlays & Back (`useOverlayHistory`, `appExit`, `Modal`):** Back/layer; trap/Escape/inert; badge inert; title X; stale PIN cut.
- **Bar Repaint (`useBarRepaint.ts`):** phone topbar fixed + shell pad; repaints bars on tab/visibility, lazy ready, overlay close; 1% tint; no remount.
- **Error screens:** `ErrorBoundary` app/story/part (`resetKey`, Back); lazy parts stay small.
- **Photo Lightbox:** Hero/extra tap zooms (2.5/4x pan); 1x swipe + 56px arrows, count, credit; one Back closes.
- **Explore (`shelves.ts`):** shelf/controls/welcome/trail; 7px swipe; unread-first; favorites last until heart, active chip in view; no snap.
- **Small phones (<360px):** hide name; icon-only Surprise; 6px gap 360+; compact Discovery; 19px logo <390.
- **Reader (`ArticleReader`):** 3:2 hero ≤45vh; 14px caption; 18px gap; 2 even/1 ≤420px; flip/swap; stamp; long-tap; read color; sr-only `, read`.
- **Search:** index on first focus, 3+; 1-typo 4+ `fuzzyFields`; shelf starts; bold hits (10); glossary; restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; reasons same-shelf/linked; related say goesWell.
- **Surprise Me:** shelf/favorite pool; unread unseen first; 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears tab bar; end `I read it!` above `Play again`, hidden if read; star+Rex.
- **Notebook:** autosave 200/300; 8 colors (phone 7px, tablet 2x4, yellow ring); 375-389 keeps Size+Tools; Undo/Redo/New; Saved; stamps.
- **Notebook parts:** `notebookCanvas.ts`, `NotebookBoard/Tools/StampPicker/Actions/SavedNotice`, `useNotebookCanvas/Card/SavedNotice`; lazy.
- **My saves:** dated cards, paper; 1 col phone/2 equal tablet; empty 56px Start; keeps pages; linked delete warns.
- **Fill:** `fillRegion` marks visited; one stroke on top, replays on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` (optional PIN) -> *Hand to Kid*; PIN/sum gate, 30s rest, level/text/sound/log/timer/credits/reset.
- **Parents' panels:** `ParentPinPanel` (2-tap), `ReadingLogPanel`, `ScreenTimePanel`, `CreditsPanel`; cached; lone last.
- **Reading Log & Timer:** `forceTimeUp` over limit (tap opens next day); `useReadingTime` re-reads day; Back `TimeUp`.
- **Keep exploring:** 2 Back-aware cards with story thumbs; each hop adds a Back step; needs cross-shelf link.
- **Guess the Sound (`GuessSound.tsx`, `soundGame.ts`):** 3 tiles, calm timer, forgiving picks, no early repeats, Back first.
- **Days Old (`DaysOld.tsx`):** 56px steppers + hint, 16px values fit `September` at 360, fact, Back.
- **Progress/Trophies:** 10/all; newest first + jewels; rest closest; lone last; unique icons; confetti 48; 4-row stamps, sr-only names, See all in head.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100; `level.v1` v2 floor+card; `AppHeader` Medal; `LevelCard` first; honest goal/done bar.
- **Content:** 69 texts; checks spelling, grounding, 18w body, quotes, units, quizzes, photos, sounds, Top 10 rows (5x10); no em dashes.
- **Top 10 (`Top10.tsx`, `top10Place.ts`, `records.ts`):** lazy 5-list tab, 10 cards (phone stack; tablet row+fade, 3+ whole); scroll back, 3-level Back.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; top10/cards/search/stamps.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; `FULL_STORIES`.
- **Photos:** extra 0-2 `{file,alt,caption}`; gate reads title/desc; paleoart alt drawing; wide plates whole/blur/plain; space black.
- **Dino models:** 11 models, 2 skeletons; `<id>-2.webp`; category first; alt/focus.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T4:** Move kid progress from `localStorage` to `@capacitor-community/sqlite` on Android (IndexedDB on web): read stories, favorites, stars, quiz results, badges and their dates, the reading log, and Notebook pages, cards and stamps. Story text stays in the bundled pack JSON and search stays in MiniSearch (T-SEARCH1b), so no article tables and no FTS5. On first launch, copy the old `localStorage` data in one bulk transaction and keep the old keys until the copy is checked, so no kid ever loses progress. Schema-safe migrations that never wipe data. This changes the SQLite schema, so it goes through the Complexity Gate (`/plan`) first.
- [ ] **T5b-3a (Read Aloud Button):** Read `.autopilot/research/T5b-3.md` first. Add opt-in Android text to speech (`0.85x / 1.0x`) through a Capacitor speech plugin, with one 56px Read Aloud button in the reader bar that reads the whole story at the kid's reading level. The same button pauses it. Hide the button when no offline voice is installed. Back or closing the story stops the voice. Copy in `src/i18n/en.json`. **Complexity Gate:** the native plugin install needs `bundle-plan-context.mjs`. Playwright on phone and tablet with a fake voice: the button plays and pauses, Back stops the voice, no voice means no button. In Sound Lab (T7b), also say the animal's name before its call when a voice is there.
- [ ] **T5b-3b (Read One Section):** Do after T5b-3a. When a story has `chunk_headings`, put a 56px play button beside each section heading that reads only that section, so a 6 year old can listen in short parts. Only one thing plays at a time: starting a section stops anything already playing, and the same button pauses it. The section being read gets a soft highlight. Stories without `chunk_headings` show only the bar button. Copy in `src/i18n/en.json`. Playwright on phone and tablet: each section button reads its own section, Back or closing the story stops the voice.
- [ ] **T10a (Sibling Profiles):** Do after T4. Read `.autopilot/research/T10.md` first. Add local sibling profiles, 4 at most: kids switch on home, and Add, Edit and Delete stay locked in Parents' Corner. Each profile keeps its own reading level, progress and Notebook. The progress already saved becomes the first profile, with nothing lost, and T-QA3 still passes. **Complexity Gate:** this changes saved data tables, so ask for a plan and split it there.
- [ ] **T10b (2 Free Themes):** Do after T10a. Add 2 themes a kid can pick, free for everyone and saved per profile: **Storybook** (warm wood and parchment, the default) and **Space** (cosmic navy). Jungle and Ocean are held back for later: do not build them, name them or hint at them anywhere in the app. Themes only change color tokens in `theme.css` and the backdrop, and text contrast stays at the DESIGN_SYSTEM minimum in every theme. Keep the theme list in one place so more can be added later. Dual-viewport tests, with the contrast check run for each theme.
- [ ] **T11 [research]:** Remaining Parents' Corner extras after T11a/T11b/T11c: **"Read Myself Only"** toggle (hides Read Aloud once T5b-3a ships), Profile Manager (after T10a). (The text credits moved to T11d.)
- [ ] **T13b:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode). **Complexity Gate:** native plugin install needs `bundle-plan-context.mjs`.
- [ ] **T15 [research]:** Build **Interactive Solar System Orrery** (Space Pack centerpiece, 100% offline SVG/Canvas): animated orbiting planets with Play/Pause and speed toggle; tapping any planet opens its NASA photo, structured stats (e.g. Earths-inside scale), and full WonderBook story (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-READER4 (Guess First, After Launch):** Pick only after P1 is Done. Before the story text, show a `Guess first!` card with `guess.question` and 3 choice buttons (56px). Picking one only marks it: no right or wrong, no stars, no score. When the kid taps `I read it` (or reaches the end of the story), show `You guessed X. The answer is Y!` with a happy note either way. A `Just read` button hides the card. Save the pick per story locally so a reopened story does not ask again. Hide the card when a story has no `guess`. Copy in `src/i18n/en.json`. Playwright on phone and tablet, including Back closing the story as before.
- [ ] **T-SCHOLAR2a (Harder Scholar Question: Format & Checks, After Launch):** Pick only after P1 is Done. Scholar kids now get the same 3 questions as Explorer kids. Add an optional `scholar_quiz_swap: { index, question: { prompt, choices, answer, because } }` pack field. Check it in `scripts/validate-content.mjs` (index 0 to 2, 3 choices, answer 0 to 2, a why or how prompt, different from every quiz and guess question) and in `scripts/check-grounding.mjs` (numbers in the source). Make `mapStoryBody` in `src/content/storyLoader.ts` build `scholarQuiz` by swapping that one question in. Write the swap for `blue-whale` only, and change the e2e test `Scholar kids and Try-the-Scholar use the same quiz...` back to checking the harder question for a story that has a swap; never skip or delete a test.
- [ ] **T-SCHOLAR2b (Harder Scholar Question, 10 Stories per Run, After Launch):** Do after T-SCHOLAR2a. Each run writes the swap for the next 10 stories in pack order, grounded only in `content/sources/<id>.txt` and following the Story quality and Answer spots rules used for the Starter stories, then runs `npm run build`. Keep this task In Progress with a Handoff (`N of 60 done. Next: <id>`) until all 60 ha
... [truncated]
```

## File: `src/storage/sqliteBridge.ts`
```ts
/**
 * Native-only SQLite bridge (T1b-3).
 *
 * WonderBook stores all kid progress on the device. On Android that home is
 * `@capacitor-community/sqlite` (SQLCipher builds are 16 KB ELF aligned for
 * Android 16). On the web build there is no native bridge, so this module stays
 * a deliberate no-op and T4 layers an IndexedDB fallback on top.
 *
 * Rules this file keeps:
 *  - Never import the plugin statically: the web bundle must not ship or fetch
 *    SQLite (and `jeep-sqlite`) code just to boot.
 *  - Never touch a database on web, so Playwright runs stay a clean no-op.
 *  - Never wipe data: opening an existing database is always additive.
 */
import { Capacitor } from '@capacitor/core';

/** One database for the whole app; T4 adds the tables and migrations. */
export const NATIVE_DB_NAME = 'wonderbook';

/** Schema version handed to the plugin; T4 bumps this per migration. */
export const NATIVE_DB_VERSION = 1;

/** Which storage backend this runtime is using. Handy for E2E assertions. */
export type StorageMode = 'sqlite' | 'web';

export type NativeDb = {
  database: string;
  version: number;
  close: () => Promise<void>;
};

/**
 * True only inside the Capacitor Android (or iOS) shell where the plugin is
 * registered. Every other environment, including Playwright on localhost,
 * gets `false` even if the plugin package happens to be bundled.
 */
export function isNativeSqliteAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('CapacitorSQLite')
    );
  } catch {
    return false;
  }
}

/** Sync label for the active backend: `sqlite` in the app, `web` in a browser. */
export function storageMode(): StorageMode {
  return isNativeSqliteAvailable() ? 'sqlite' : 'web';
}

/**
 * Lazily opens (or reuses) the WonderBook database on a native device.
 *
 * Resolves `null` on web so callers can hand off to the IndexedDB fallback
 * without branching on platform themselves.
 */
export async function openNativeDb(
  dbName: string = NATIVE_DB_NAME,
): Promise<NativeDb | null> {
  if (!isNativeSqliteAvailable()) return null;

  const { CapacitorSQLite } = await import('@capacitor-community/sqlite');

  // Always ensure the native connection exists before opening. Checking the
  // database file with isDBExists skips createConnection on cold start #2+,
  // leaving open() with no handle. createConnection is idempotent here: an
  // existing connection rejects with "already exists" and is safely reused.
  try {
    await CapacitorSQLite.createConnection({
      database: dbName,
      version: NATIVE_DB_VERSION,
      encrypted: false,
      mode: 'no-encryption',
      readonly: false,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/already exists/i.test(message)) throw error;
  }

  const open = await CapacitorSQLite.isDBOpen({ database: dbName }).catch(
    () => null,
  );
  if (!open?.result) {
    await CapacitorSQLite.open({
      database: dbName,
      readonly: false,
    });
  }

  return {
    database: dbName,
    version: NATIVE_DB_VERSION,
    close: () =>
      CapacitorSQLite.closeConnection({
        database: dbName,
        readonly: false,
      }),
  };
}

/**
 * Migration hook for T4. Intentionally does nothing yet: the first schema
 * lands with the article/profile tables, and it must run inside a single bulk
 * transaction so cold start never freezes a low-end phone.
 */
export async function runPendingMigrations(): Promise<{ applied: string[] }> {
  if (!isNativeSqliteAvailable()) return { applied: [] };
  return { applied: [] };
}

```

## File: `src/storage/kidProgress.ts`
```ts
/**
 * Local kid progress records (T-ARCH1a).
 *
 * Favorites, finished reads, Scholar reads, quiz stars, Surprise Me, reader
 * text size, Welcome Back day and badge dates all read and write here. Every
 * access is guarded because private-mode WebViews can throw on localStorage,
 * so T4 can move these records into SQLite without touching content code.
 */

/** Private-mode safe JSON read; returns null when missing or malformed. */
export function loadStoredJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Private-mode safe JSON write; returns false when storage is unavailable. */
export function saveStoredJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Shared id-list reader: keeps only string ids accepted by `accept`, drops
 * duplicates, and returns an empty list for missing or corrupt data.
 */
export function loadIdList(
  key: string,
  accept: (id: string) => boolean = () => true,
): string[] {
  const parsed = loadStoredJson(key);
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  return parsed.filter((id): id is string => {
    if (typeof id !== 'string' || seen.has(id) || !accept(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Shared id-list writer; returns false when storage is unavailable. */
export function saveIdList(key: string, ids: string[]): boolean {
  return saveStoredJson(key, ids);
}

```

## File: `src/storage/readingLog.ts`
```ts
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

```

## File: `src/storage/notebookPages.ts`
```ts
/**
 * Local saved Field Notebook drawing pages (T9c-1).
 *
 * Pages live in a small IndexedDB database so big drawings never fill the
 * `localStorage` quota. Every record keeps a 600px WebP/JPEG thumbnail for the
 * My Entries grid. Reads are defensive so a corrupt record never blocks the
 * notebook, and older data in `wonderbook.notebook.v1` is migrated in (never
 * deleted) on first open.
 */
export type NotebookPoint = { x: number; y: number };

export type NotebookStroke = {
  color: string;
  width: number;
  erase: boolean;
  fill?: boolean;
  points: NotebookPoint[];
};

/** T9c-4b-2: one round story photo stamp placed on the page. */
export type NotebookStamp = {
  stamp: string;
  x: number;
  y: number;
  size: 'small' | 'medium' | 'large';
};

export type NotebookItem = NotebookStroke | NotebookStamp;

export type NotebookPageData = {
  paper: string;
  strokes: NotebookItem[];
};

export type SavedNotebookPage = NotebookPageData & {
  id: string;
  createdAt: number;
  thumbnail: string;
};

export const NOTEBOOK_DB_NAME = 'wonderbook-notebook';
export const NOTEBOOK_PAGES_STORE = 'pages';
/** T-FIX48: a kid's whole drawing collection stays; new pages wait at the cap. */
export const MAX_NOTEBOOK_PAGES = 200;

/** Marks that the old single current page has been copied into the page list. */
export const NOTEBOOK_MIGRATED_KEY = 'wonderbook.notebook.migrated.v1';

let dbPromise: Promise<IDBDatabase> | null = null;
let pageSequence = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isUnitNumber(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}

/** One shared point check used by the draft and saved page readers. */
export function isPoint(value: unknown): value is NotebookPoint {
  if (!isRecord(value)) return false;
  return isUnitNumber(value.x) && isUnitNumber(value.y);
}

/** One shared stroke check used by the draft and saved page readers. */
export function isStroke(value: unknown): value is NotebookStroke {
  if (!isRecord(value)) return false;
  return (
    typeof value.color === 'string' &&
    typeof value.width === 'number' &&
    Number.isFinite(value.width) &&
    value.width > 0 &&
    value.width <= 64 &&
    typeof value.erase === 'boolean' &&
    (typeof value.fill === 'undefined' || typeof value.fill === 'boolean') &&
    Array.isArray(value.points) &&
    value.points.length > 0 &&
    value.points.every(isPoint)
  );
}

const STAMP_SIZES = new Set(['small', 'medium', 'large']);

/** Rejects a stamp with a bad story id, spot or size. */
export function isStamp(value: unknown): value is NotebookStamp {
  if (!isRecord(value)) return false;
  const stamp = value.stamp;
  return (
    typeof stamp === 'string' &&
    /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/i.test(stamp) &&
    isUnitNumber(value.x) &&
    isUnitNumber(value.y) &&
    typeof value.size === 'string' &&
    STAMP_SIZES.has(value.size)
  );
}

export function isNotebookItem(value: unknown): value is NotebookItem {
  return isStamp(value) || isStroke(value);
}

function normalizePage(value: unknown): SavedNotebookPage | null {
  if (!isRecord(value)) return null;
  const id = typeof value.id === 'string' ? value.id.trim().slice(0, 80) : '';
  if (!id) return null;
  const createdAt =
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    value.createdAt > 0
      ? value.createdAt
      : Date.now();
  const paper =
    typeof value.paper === 'string' && value.paper
      ? value.paper.slice(0, 32)
      : '#fffdf7';
  const strokes = Array.isArray(value.strokes)
    ? value.strokes.filter(isNotebookItem)
    : [];
  const thumbnail =
    typeof value.thumbnail === 'string' ? value.thumbnail : '';
  return { id, createdAt, paper, strokes, thumbnail };
}

function openNotebookDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(NOTEBOOK_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(NOTEBOOK_PAGES_STORE)) {
        const store = db.createObjectStore(NOTEBOOK_PAGES_STORE, {
          keyPath: 'id',
        });
        store.createIndex('createdAt', 'createdAt');
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () =>
      reject(request.error ?? new Error('Could not open notebook store'));
  }).catch((error: unknown) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

function readAllPages(db: IDBDatabase): Promise<SavedNotebookPage[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readonly');
    const request = tx.objectStore(NOTEBOOK_PAGES_STORE).getAll();
    request.onsuccess = () => {
      const rows = Array.isArray(request.result) ? request.result : [];
      resolve(
        rows
          .map(normalizePage)
          .filter((page): page is SavedNotebookPage => page !== null),
      );
    };
    request.onerror = () => reject(request.error);
  });
}

function newestFirst(pages: SavedNotebookPage[]): SavedNotebookPage[] {
  return pages
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
}

/** Load every saved drawing page, newest first. Reports storage failures. */
export async function loadNotebookPages(): Promise<{
  ok: boolean;
  pages: SavedNotebookPage[];
}> {
  try {
    const db = await openNotebookDb();
    const pages = await readAllPages(db);
    return { ok: true, pages: newestFirst(pages) };
  } catch {
    return { ok: false, pages: [] };
  }
}

export type SaveNotebookPageResult = {
  page: SavedNotebookPage | null;
  /** True when the page cap is reached, so the caller avoids deleting work. */
  full: boolean;
};

/**
 * Save one drawing page. T-FIX48: older pages are never deleted. At the cap
 * the new page is refused with `full: true` and nothing changes.
 */
export async function saveNotebookPage(input: {
  paper: string;
  strokes: NotebookItem[];
  thumbnail: string;
  createdAt?: number;
}): Promise<SaveNotebookPageResult> {
  try {
    const db = await openNotebookDb();
    const createdAt = input.createdAt ?? Date.now();
    pageSequence += 1;
    const id = `page-${createdAt.toString(36)}-${pageSequence.toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const record: SavedNotebookPage = {
      id,
      createdAt,
      paper: input.paper,
      strokes: input.strokes,
      thumbnail: input.thumbnail,
    };

    let full = false;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readwrite');
      const store = tx.objectStore(NOTEBOOK_PAGES_STORE);
      const countRequest = store.count();
      countRequest.onsuccess = () => {
        if (countRequest.result >= MAX_NOTEBOOK_PAGES) {
          full = true;
          return;
        }
        store.put(record);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    return { page: full ? null : record, full };
  } catch {
    return { page: null, full: false };
  }
}

/** Remove one saved drawing page (used by two-tap delete and Keep drawing). */
export async function removeNotebookPage(id: string): Promise<boolean> {
  try {
    const db = await openNotebookDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readwrite');
      tx.objectStore(NOTEBOOK_PAGES_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

/** Used by Parents' Corner local data reset so saved drawings are cleared too. */
export async function clearNotebookPages(): Promise<boolean> {
  try {
    const db = await openNotebookDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readwrite');
      tx.objectStore(NOTEBOOK_PAGES_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export function hasMigratedCurrentPage(): boolean {
  try {
    return window.localStorage.getItem(NOTEBOOK_MIGRATED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markCurrentPageMigrated(): void {
  try {
    window.localStorage.setItem(NOTEBOOK_MIGRATED_KEY, '1');
  } catch {
    // Storage blocked: migration simply retries on the next cold start.
  }
}

```

## File: `src/storage/cards.ts`
```ts
/**
 * Local collectible Fact Cards made in the Field Notebook (T9b).
 *
 * Stored under a versioned key with defensive parsing so corrupt or older
 * WebView storage keeps every valid card and never blocks a fresh start.
 * T4 will migrate this same record into SQLite without wiping saved cards.
 */
export const NOTEBOOK_CARDS_KEY = 'wonderbook.cards.v1';

/** T-FIX48: a kid's whole card collection stays; new cards wait at the cap. */
export const MAX_NOTEBOOK_CARDS = 300;

export const CARD_STAT_MIN = 1;
export const CARD_STAT_MAX = 5;

export type NotebookCard = {
  id: string;
  title: string;
  /** T-FIX36: missing for cards from shelves with no Speed picker. */
  speed?: number;
  size: number;
  habitat: string;
  funFact: string;
  createdAt: number;
  /** T9c-2: optional saved drawing page id used as the card picture. */
  pageId?: string;
  /** T9c-3b: optional bundled story photo file used as the card picture. */
  photo?: string;
};

export type NotebookCardDraft = {
  title: string;
  speed?: number;
  size: number;
  habitat: string;
  funFact: string;
  pageId?: string;
  photo?: string;
};

type CardStore = {
  version: 1;
  cards: NotebookCard[];
};

let cardSequence = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function clampStat(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 3;
  return Math.min(
    CARD_STAT_MAX,
    Math.max(CARD_STAT_MIN, Math.round(value)),
  );
}

/** T-FIX36: keep a missing speed missing instead of making up a 3. */
function optionalSpeed(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return clampStat(value);
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().slice(0, maxLength)
    : '';
}

/** Only a plain bundled photo file name is allowed, never a path or URL. */
function cleanPhoto(value: unknown): string {
  if (typeof value !== 'string') return '';
  const file = value.trim();
  if (file.length > 120) return '';
  return /^[A-Za-z0-9_-]+\.(webp|jpg|jpeg|png)$/i.test(file) ? file : '';
}

function normalizeCard(value: unknown): NotebookCard | null {
  if (!isRecord(value)) return null;
  const id = cleanText(value.id, 80);
  const title = cleanText(value.title, 40);
  if (!id || !title) return null;
  const createdAt =
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    value.createdAt > 0
      ? value.createdAt
      : Date.now();
  const pageId = cleanText(value.pageId, 80);
  const photo = cleanPhoto(value.photo);
  const speed = optionalSpeed(value.speed);
  return {
    id,
    title,
    ...(speed !== undefined ? { speed } : {}),
    size: clampStat(value.size),
    habitat: cleanText(value.habitat, 60),
    funFact: cleanText(value.funFact, 180),
    createdAt,
    ...(pageId ? { pageId } : {}),
    ...(photo ? { photo } : {}),
  };
}

/** Read valid locally saved cards; a corrupt value falls back to an empty list. */
export function loadNotebookCards(): NotebookCard[] {
  try {
    const raw = window.localStorage.getItem(NOTEBOOK_CARDS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    // Accept both the current `{ version, cards }` shape and a bare list so
    // a future store migration never throws away a family's saved cards.
    const list = Array.isArray(parsed)
      ? parsed
      : isRecord(parsed) && Array.isArray(parsed.cards)
        ? parsed.cards
        : [];
    return list
      .map(normalizeCard)
      .filter((card): card is NotebookCard => card !== null);
  } catch {
    return [];
  }
}

/** Returns false when the WebView blocks storage, so the card form can say so. */
export function saveNotebookCards(cards: NotebookCard[]): boolean {
  const clean = cards
    .map(normalizeCard)
    .filter((card): card is NotebookCard => card !== null);
  const store: CardStore = { version: 1, cards: clean };
  try {
    window.localStorage.setItem(NOTEBOOK_CARDS_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

/** Build a clean card record from the kid's form fields (no storage write). */
export function createNotebookCard(draft: NotebookCardDraft): NotebookCard {
  const now = Date.now();
  cardSequence += 1;
  const pageId = cleanText(draft.pageId, 80);
  const photo = cleanPhoto(draft.photo);
  const speed = optionalSpeed(draft.speed);
  return {
    id: `card-${now.toString(36)}-${cardSequence.toString(36)}`,
    title: cleanText(draft.title, 40),
    ...(speed !== undefined ? { speed } : {}),
    size: clampStat(draft.size),
    habitat: cleanText(draft.habitat, 60),
    funFact: cleanText(draft.funFact, 180),
    createdAt: now,
    ...(pageId ? { pageId } : {}),
    ...(photo ? { photo } : {}),
  };
}

/**
 * Append one new card to the local store, keeping older saved cards intact.
 * T-FIX48: when the list is full the new card is refused, never swapped in.
 */
export function addNotebookCard(draft: NotebookCardDraft): {
  cards: NotebookCard[];
  saved: boolean;
  full?: boolean;
} {
  const existing = loadNotebookCards();
  const card = createNotebookCard(draft);
  if (!card.title) return { cards: existing, saved: false };
  if (existing.length >= MAX_NOTEBOOK_CARDS) {
    return { cards: existing, saved: false, full: true };
  }
  const next = [...existing, card];
  return { cards: next, saved: saveNotebookCards(next) };
}

/** Remove one card by id; callers confirm first so a kid never loses a card. */
export function removeNotebookCard(id: string): {
  cards: NotebookCard[];
  saved: boolean;
} {
  const existing = loadNotebookCards();
  const next = existing.filter((card) => card.id !== id);
  if (next.length === existing.length) {
    return { cards: existing, saved: true };
  }
  return { cards: next, saved: saveNotebookCards(next) };
}

/**
 * T-FIX41b: a drawing was deleted by the kid, so cards that used it lose their
 * page link and show their plain look instead of pointing at a missing page.
 */
export function clearCardPageLink(pageId: string): {
  cards: NotebookCard[];
  saved: boolean;
} {
  const existing = loadNotebookCards();
  let changed = false;
  const next = existing.map((card) => {
    if (card.pageId !== pageId) return card;
    changed = true;
    const copy = { ...card };
    delete copy.pageId;
    return copy;
  });
  if (!changed) return { cards: existing, saved: true };
  return { cards: next, saved: saveNotebookCards(next) };
}

```

## File: `src/storage/reset.ts`
```ts
/**
 * Local Data Reset for Parents' Corner.
 *
 * Removes every `wonderbook.*` localStorage key and awaits the saved Notebook
 * drawing pages so no leftover page can re-award First Drawing after a reset.
 * Unrelated keys stay untouched.
 */
import { clearNotebookPages } from './notebookPages';

/** Every saved WonderBook key uses this prefix; unrelated keys stay untouched. */
const LOCAL_DATA_PREFIX = 'wonderbook.';

/**
 * Removes every locally saved WonderBook record. Clears saved drawings first
 * and stops before touching anything else when that fails, so the grown-up
 * sees the error and the kid's progress is kept (T-FIX50). Collects keys first
 * so removing while walking storage never skips an entry, and reports failure
 * when the WebView blocks storage.
 */
export async function clearAllWonderBookData(): Promise<boolean> {
  if (!(await clearNotebookPages())) return false;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key !== null && key.startsWith(LOCAL_DATA_PREFIX)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
  } catch {
    return false;
  }
  return true;
}

```

## File: `src/storage/preferences.ts`
```ts
/**
 * Local-only app preferences (first-launch setup: reading level + text size).
 *
 * Stored under a versioned key so T4 can migrate it into SQLite without
 * wiping a family's chosen reading level or text size. Every access is guarded
 * because private-mode WebViews can throw on localStorage.
 */
const STORAGE_KEY = 'wonderbook.preferences.v1';

export const READING_LEVELS = ['explorer', 'scholar'] as const;

export type ReadingLevel = (typeof READING_LEVELS)[number];

/** Grown-up text-size choice; scales every rem-based size in Kid Mode. */
export const TEXT_SIZES = ['regular', 'large', 'xlarge'] as const;

export type TextSize = (typeof TEXT_SIZES)[number];

export type Preferences = {
  readingLevel: ReadingLevel;
  textSize: TextSize;
  setupComplete: boolean;
};

export const DEFAULT_PREFERENCES: Preferences = {
  readingLevel: 'explorer',
  textSize: 'regular',
  setupComplete: false,
};

function isReadingLevel(value: unknown): value is ReadingLevel {
  return READING_LEVELS.includes(value as ReadingLevel);
}

function isTextSize(value: unknown): value is TextSize {
  return TEXT_SIZES.includes(value as TextSize);
}

/**
 * Paints the text-size choice onto <html> so CSS can scale the whole app.
 * Old saves without a `textSize` simply fall back to `regular`.
 */
export function applyTextSize(textSize: TextSize): void {
  document.documentElement.dataset.textSize = textSize;
}

export function loadPreferences(): Preferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };

    const parsed = JSON.parse(raw) as Partial<Preferences> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFERENCES };

    return {
      readingLevel: isReadingLevel(parsed.readingLevel)
        ? parsed.readingLevel
        : DEFAULT_PREFERENCES.readingLevel,
      textSize: isTextSize(parsed.textSize)
        ? parsed.textSize
        : DEFAULT_PREFERENCES.textSize,
      setupComplete: parsed.setupComplete === true,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

```

## File: `src/storage/levels.ts`
```ts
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

```

## File: `src/content/progress.ts`
```ts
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
  STARTER_ARTICLES,
  loadReadIds,
  loadScholarReadIds,
  loadStarIds,
} from './explore';
import {
  SHELF_IDS,
  SHELVES,
  type ShelfDefinition,
  type ShelfId,
} from './shelves';

/** Shelves that can earn an Expert badge, read from the one shelf list. */
export const PROGRESS_SHELVES = SHELF_IDS;

export type ProgressShelf = ShelfId;

/** Versioned key so T4 migrates badge dates instead of resetting them. */
export const BADGES_KEY = 'wonderbook.badges.v1';

/** Local day the kid last opened Explore, so the Welcome Back card shows once a day. */
export const WELCOME_KEY = 'wonderbook.welcome.v1';

type WelcomeStore = {
  version: 1;
  seenDay: string;
};

/** Read the local `YYYY-MM-DD` day the Welcome Back card was last offered. */
export function loadWelcomeSeenDay(): string {
  const parsed = loadStoredJson(WELCOME_KEY) as Partial<WelcomeStore> | null;
  if (!parsed || typeof parsed !== 'object') return '';
  return cleanDate(parsed.seenDay);
}

/** Remember today locally so the card never repeats on the same day. */
export function saveWelcomeSeenDay(dateKey: string): boolean {
  const seenDay = cleanDate(dateKey);
  if (!seenDay) return false;
  const store: WelcomeStore = { version: 1, seenDay };
  return saveStoredJson(WELCOME_KEY, store);
}

/**
 * What today's first Explore open should do:
 * `first` marks a brand-new device without a card, `show` offers the card once
 * for a returning kid, and `seen` does nothing more today.
 */
export function welcomeForDay(
  seenDay: string,
  today: string,
): 'seen' | 'first' | 'show' {
  if (cleanDate(seenDay) === cleanDate(today)) return 'seen';
  if (!cleanDate(seenDay)) return 'first';
  return 'show';
}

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
export const SHELF_BADGE_GOAL = 10;

export const BADGE_IDS = [
  'first-story',
  'stories-5',
  'stories-10',
  'stories-25',
  'stories-50',
  'stories-100',
  'stories-250',
  'animals-expert',
  'space-expert',
  'history-expert',
  'dinosaurs-expert',
  'first-star',
  'stars-10',
  'deep-diver',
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
  { id: 'stories-250', metric: 'stories', goal: 250 },
];

const CORE_BADGE_RULES_AFTER_SHELVES: readonly BadgeRule[] = [
  { id: 'first-star', metric: 'stars', goal: 1 },
  { id: 'stars-10', metric: 'stars', goal: 10 },
  { id: 'deep-diver', metric: 'scholar', goal: 3 },
  { id: 'first-drawing', metric: 'drawings', goal: 1 },
  { id: 'first-card', metric: 'cards', goal: 1 },
  { id: 'days-3', metric: 'days', goal: 3 },
  { id: 'days-7', metric: 'days', goal: 7 },
  { id: 'days-14', metric: 'days', goal: 14 },
];

/** Build the badge rules from a shelf list, one Expert badge per shelf. */
export function badgeRulesForShelves(
  shelves: readonly ShelfDefinition[] = SHELVES,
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
  ];
}

/** About 15 calm milestones, ordered from first steps to long adventures. */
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
 * A shelf with fewer than 10 stories asks the kid to read all of them.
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
 * Shelf badge target: 10 stories, or every story while a shelf has fewer
 * than 10. An empty shelf asks for 0, so its badge stays hidden and unearned.
 */
export function shelfBadgeGoal(storyTotal: number): number {
  const total = cleanCount(storyTotal);
  return total > 0 ? Math.min(total, SHELF_BADGE_GOAL) : 0;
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
 * Empty shelves (a future pack) stay hidden, and a story-count badge above the
 * bundled story total stays hidden too, so a kid who read everything never
 * sees `13 more stories to go` (T-POLISH15). Earned badges always stay.
 */
function isBadgeReachable(badge: BadgeStatus, storyTotal: number): boolean {
  if (badge.earned) return true;
  if (badge.goal <= 0) return false;
  const rule = BADGE_RULES.find((item) => item.id === badge.id);
  if (rule?.metric === 'stories' && storyTotal < badge.goal) return false;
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
 
... [truncated]
```
