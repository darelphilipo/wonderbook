# PLAN REQUEST — T9c-4b

> **Why Autopilot Paused:** Adds a new Notebook stamp item type to saved page data, needs a Stamps picker tool, earned-stamp source, preview/render/Fact Card updates, and FieldNotebook.tsx is over 600 lines (needs split) - touches >5 core files and stored page format.
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo (`#FFFDF7`).
- **Store:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Field Notebook + Parents' Corner lock; live tabs only.
- **Monetization:** Free Starter + bundled Packs + Pass (Play Billing `>= 8.0`); buys/restores/reviews gated.
- **Copy & Media:** US kid English, zero em dashes in Kid Mode; media CC0/PD/CC BY/CC BY-SA; no NC/ND/AI.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); local Atkinson Hyperlegible + Phosphor icons.
- **Native:** Capacitor 8.4.0 (compile/targetSdk 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics 8.0.2, app 8.1.2.
- **Audio & Mascot:** `sound.ts` preloads 9 MP3 earcons (60ms throttle); 56px `.sound-toggle`; `RexMascot.tsx` `rex-pop`.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, backup off; `verify:android`.
- **Testing:** Playwright phone/tablet/wide; `reloadSettled`; saved-data fixture; smoke push, full+APK 5th; WCAG AA.
- **Gates:** `verify:artifacts` `.so` 16 KB + APK/AAB; Lighthouse Perf/A11y ≥90, CLS <0.1; `madge`/`jscpd` <1%.
- **Budget:** `size-limit` JS <=190 KB, CSS <=21 KB gzip; build rejects story body in JS.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** per-feature; `--text-*`; 56px; 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete }`; sets `data-text-size`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays still load.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1`: finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`storage/sound.ts`): mute (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (tries/rest) + `pin.v1` salted SHA-256 PIN, bad = sum; 3 tries shared.
  - `notebook.v1` flag; drawings IndexedDB (600px, max 200); `cards.v1` Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: 30-day log, explored days, screen limit/used, last Explore, today's.
- **Kid progress I/O (`storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON helpers.
- **Storage boundary:** `notebookDraft.ts`; `reset.ts` clears keys + awaits drawings; smoke guards APIs/sizes.
- **Overlays & Back (`useOverlayHistory.ts`, `appExit.ts`, `Modal.tsx`):** one Back/layer; trap/Escape/inert; badge waits on dialog.
- **Bar Repaint (`useBarRepaint.ts`):** flips `data-repaint` on both bars after tab switch + visibility; 1% tint CSS; no remount.
- **Error screens:** `ErrorBoundary` wraps `App` and reader (`resetKey`, Back).
- **Photo Lightbox:** Hero/extra tap zooms (2.5x/4x pan); 1x swipe + 56px arrows, count, own credit; one Back closes.
- **Explore (`shelves.ts`):** shelf/controls/search/welcome/trail; order held per start, unread-first; phone favorites last until a heart; plain `Read story`.
- **Small phones (<360px):** hides name; icon-only Surprise me; 6px gap at 360+; compact Discovery.
- **Reader (`ArticleReader`):** 3:2 hero ≤45vh; 14px photo caption; 18px chunk gap; photos 2 even, 1 ≤420px; flip/swap; read cards; plain size_it_up fact; stamp.
- **Read Stamp:** `Read` check keeps card color; sr-only `, read`.
- **Search:** index on first focus, 3+; 1-typo 4+ `fuzzyFields`; shelf starts; bold hits (10); restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; reasons name only same-shelf/linked stories; related cards say goesWell.
- **Surprise Me:** shelf/favorites pool; unread unseen first; every 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears tab bar; retry; star on 3 + Rex.
- **Notebook:** autosave 200/300; phone Undo+New above 35vh page; Saved row placement per viewport; saves check cards.
- **Notebook parts:** `notebookCanvas.ts` (draw/fill/thumb), `NotebookTools/Actions/SavedNotice.tsx`; state.
- **My saves:** dated cards, paper; 1 col phone / 2 equal tablet (even one); empty 56px Start; keeps pages; linked delete warns.
- **Fill:** `fillRegion` marks visited; one stroke draws on top, replay only on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` (+ optional PIN) -> *Hand to Kid*; gate PIN/sum, 30s rest, prefs/log/timer/credits/privacy/reset; policy popups 1 pinned X.
- **Parents' panels:** `ParentPinPanel`, `ReadingLogPanel`, `ScreenTimePanel`, `CreditsPanel`; cached.
- **Reading Log & Timer:** `forceTimeUp` only over limit (tap opens next day); `useReadingTime` re-reads day; Back-aware `TimeUp`.
- **Keep exploring:** 2 Back-aware cards with small story thumbs; each hop adds a Back step; needs 1 cross-shelf link.
- **Days Old (`DaysOld.tsx`):** 56px steppers + hint, 16px values fit `September` at 360, birthday fact, Back-aware.
- **Progress/Trophies:** goal 10/all; earned newest first + jewel colors; rest closest first; lone last centered; unearned opens; confetti 48; StoryStamps.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100; `level.v1` v2 floor+card; `LevelCard` first.
- **Content:** 69 texts; build checks spelling, grounding, 18-word body, straight quotes, spelled units, fair quiz lengths, photos; no em dashes.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; cards/Picked/search/stamps use `articleThumbSrc`; reader full.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; e2e `FULL_STORIES`; no `articles.json` in `src/`.
- **More photos:** 0-2 `{file,alt,caption}`; render gate reads title/desc; paleoart alt says drawing; reject list; all 69 tried (68x2, chicxulub 1).
- **Photo plates (`photo-render.mjs`):** animal/dino >1.6 whole; blur/plain fill; space black.
- **Dino models:** 11 models, 2 skeletons; `<id>-2.webp`; category first; alt/focus.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T9c-4b (Place Explorer Stamps):** Do after T-STAMP1. Kids expect to put the story stamps they earned on a drawing. Add a `Stamps` tool to the Notebook that shows only earned stamps to pick from (the full collection stays in My Trophies). Picking one goes back to the page, and tapping the page puts it down at one of 3 sizes (no two-finger resize). With no stamps yet the tool says `Read a story to get a stamp.` Undo removes it. Save a stamp as a new kind of item in the page (`{ stamp: storyId, x, y, size }`), so old pages open unchanged and a stamp whose story is gone is skipped. Stamps show after a reload, in the My saves preview and in a Fact Card picture. Tests on phone and tablet: put a stamp down, undo, reload, open an old page, and Back closes the stamp picker in one step.
- [ ] **T7a (Sound Lab: Recordings):** Read `.autopilot/research/T7.md` and the sound rules in `CONTENT_RULES.md` first. Bundle real recordings for Blue Whale, Orca, Tiger, Cheetah, Howler Monkey, Cicada, Kookaburra and Owl (no toddler farm animals): 4 to 10 seconds each, same loudness, `.ogg` Opus, with a data file holding animal, habitat, photo, one sourced sound fact and the credit. Skip an animal when no recording passes the license rules, and never lower them. `scripts/validate-content.mjs` fails on a missing file, credit or allowed license. `npm run build` passes.
- [ ] **T7b (Sound Lab: Tab):** Do after T7a. Build the Sound Lab tab: tiles grouped by habitat with photo, name and fact. Tap plays the sound with an animated soundwave ring (still with reduced motion), tap again stops, one sound at a time, and leaving the tab stops all sound. Load the tab with `React.lazy` so it stays out of the main JS file. Sound credits show in Parents' Corner. Copy in `src/i18n/en.json`. Dual-viewport tests.
- [ ] **T7c (Sound Lab: Guess the Sound):** Do after T7b. A `Guess the Sound` game: play a sound, pick from 3 photo tiles, with a calm timer and no penalty for a wrong pick. Random picks follow the AGENTS random rule (no early repeats). Back closes the game first, then the tab as usual. Copy in `src/i18n/en.json`. Dual-viewport tests with a `page.goBack()` check.
- [ ] **T8 [research]:** Build **Top 10** Record-Breakers tab: 5 curated lists (*Fastest*, *Biggest*, *Deepest*, *Hottest*, *Strangest*) where every ranked card opens its full offline article (vertical stack on Phone, horizontal record carousel on Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.
- [ ] **T4:** Move kid progress from `localStorage` to `@capacitor-community/sqlite` on Android (IndexedDB on web): read stories, favorites, stars, quiz results, badges and their dates, the reading log, and Notebook pages, cards and stamps. Story text stays in the bundled pack JSON and search stays in MiniSearch (T-SEARCH1b), so no article tables and no FTS5. On first launch, copy the old `localStorage` data in one bulk transaction and keep the old keys until the copy is checked, so no kid ever loses progress. Schema-safe migrations that never wipe data. This changes the SQLite schema, so it goes through the Complexity Gate (`/plan`) first.
- [ ] **T5b-3a (Read Aloud Button):** Read `.autopilot/research/T5b-3.md` first. Add opt-in Android text to speech (`0.85x / 1.0x`) through a Capacitor speech plugin, with one 56px Read Aloud button in the reader bar that reads the whole story at the kid's reading level. The same button pauses it. Hide the button when no offline voice is installed. Back or closing the story stops the voice. Copy in `src/i18n/en.json`. **Complexity Gate:** the native plugin install needs `bundle-plan-context.mjs`. Playwright on phone and tablet with a fake voice: the button plays and pauses, Back stops the voice, no voice means no button. In Sound Lab (T7b), also say the animal's name before its call when a voice is there.
- [ ] **T5b-3b (Read One Section):** Do after T5b-3a. When a story has `chunk_headings`, put a 56px play button beside each section heading that reads only that section, so a 6 year old can listen in short parts. Only one thing plays at a time: starting a section stops anything already playing, and the same button pauses it. The section being read gets a soft highlight. Stories without `chunk_headings` show only the bar button. Copy in `src/i18n/en.json`. Playwright on phone and tablet: each section button reads its own section, Back or closing the story stops the voice.
- [ ] **T10a (Sibling Profiles):** Do after T4. Read `.autopilot/research/T10.md` first. Add local sibling profiles, 4 at most: kids switch on home, and Add, Edit and Delete stay locked in Parents' Corner. Each profile keeps its own reading level, progress and Notebook. The progress already saved becomes the first profile, with nothing lost, and T-QA3 still passes. **Complexity Gate:** this changes saved data tables, so ask for a plan and split it there.
- [ ] **T10b (2 Free Themes):** Do after T10a. Add 2 themes a kid can pick, free for everyone and saved per profile: **Storybook** (warm wood and parchment, the default) and **Space** (cosmic navy). Jungle and Ocean are held back for later: do not build them, name them or hint at them anywhere in the app. Themes only change color tokens in `theme.css` and the backdrop, and text contrast stays at the DESIGN_SYSTEM minimum in every theme. Keep the theme list in one place so more can be added later. Dual-viewport tests, with the contrast check run for each theme.
- [ ] **T11 [research]:** Remaining Parents' Corner extras after T11a/T11b/T11c: **"Read Myself Only"** toggle (hides Read Aloud once T5b-3a ships), Profile Manager (after T10a). (The text credits moved to T11d.)
- [ ] **T13b:** Wire native Google Play In-App Review prompt (**strictly triggered inside P
... [truncated]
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

export type NotebookPageData = {
  paper: string;
  strokes: NotebookStroke[];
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

function isPoint(value: unknown): value is NotebookPoint {
  if (!isRecord(value)) return false;
  return (
    typeof value.x === 'number' &&
    Number.isFinite(value.x) &&
    value.x >= 0 &&
    value.x <= 1 &&
    typeof value.y === 'number' &&
    Number.isFinite(value.y) &&
    value.y >= 0 &&
    value.y <= 1
  );
}

function isStroke(value: unknown): value is NotebookStroke {
  if (!isRecord(value)) return false;
  if (
    typeof value.color !== 'string' ||
    typeof value.width !== 'number' ||
    !Number.isFinite(value.width) ||
    value.width <= 0 ||
    value.width > 64 ||
    typeof value.erase !== 'boolean' ||
    (typeof value.fill !== 'undefined' && typeof value.fill !== 'boolean') ||
    !Array.isArray(value.points) ||
    value.points.length === 0 ||
    !value.points.every(isPoint)
  ) {
    return false;
  }
  return true;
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
    ? value.strokes.filter(isStroke)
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
  strokes: NotebookStroke[];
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

## File: `src/storage/notebookDraft.ts`
```ts
/**
 * Current Field Notebook page draft storage.
 *
 * This is the old single-page notebook record kept in localStorage. Saved
 * drawing pages live in IndexedDB (`notebookPages.ts`); the migration copies
 * this draft into the page list. Keeping the read, compact and write helpers
 * here means only `src/storage/` touches browser storage.
 */
import type { NotebookPageData, NotebookPoint } from './notebookPages';

/** Local page key. T4 will move this into SQLite without wiping saved art. */
export const NOTEBOOK_KEY = 'wonderbook.notebook.v1';

/** Saved points are rounded and tiny moves dropped so pages stay small. */
const POINT_DECIMALS = 4;
const MIN_POINT_DISTANCE = 0.002;

export const PAPERS = [
  { id: 'cream', value: '#fffdf7' },
  { id: 'sand', value: '#f7e8c6' },
  { id: 'sky', value: '#e4f0fb' },
  { id: 'mint', value: '#e4f5e9' },
] as const;

export type PaperId = (typeof PAPERS)[number]['id'];

type Point = NotebookPoint;

type Stroke = NotebookPageData['strokes'][number];

function isPoint(value: unknown): value is Point {
  if (!value || typeof value !== 'object') return false;
  const point = value as Record<string, unknown>;
  return (
    typeof point.x === 'number' &&
    Number.isFinite(point.x) &&
    point.x >= 0 &&
    point.x <= 1 &&
    typeof point.y === 'number' &&
    Number.isFinite(point.y) &&
    point.y >= 0 &&
    point.y <= 1
  );
}

function isStroke(value: unknown): value is Stroke {
  if (!value || typeof value !== 'object') return false;
  const stroke = value as Record<string, unknown>;
  return (
    typeof stroke.color === 'string' &&
    typeof stroke.width === 'number' &&
    Number.isFinite(stroke.width) &&
    stroke.width > 0 &&
    stroke.width <= 64 &&
    typeof stroke.erase === 'boolean' &&
    (typeof stroke.fill === 'undefined' || typeof stroke.fill === 'boolean') &&
    Array.isArray(stroke.points) &&
    stroke.points.length > 0 &&
    stroke.points.every(isPoint)
  );
}

/** Read the saved page defensively; a corrupt value falls back to a blank page. */
export function readPage(): NotebookPageData {
  const blank: NotebookPageData = { paper: PAPERS[0].value, strokes: [] };
  try {
    const raw = window.localStorage.getItem(NOTEBOOK_KEY);
    if (!raw) return blank;
    const parsed = JSON.parse(raw) as Partial<NotebookPageData> | null;
    const paper = PAPERS.some((entry) => entry.value === parsed?.paper)
      ? (parsed!.paper as string)
      : blank.paper;
    const strokes = Array.isArray(parsed?.strokes)
      ? parsed!.strokes.filter(isStroke)
      : [];
    return { paper, strokes };
  } catch {
    return blank;
  }
}

function roundPoint(value: number): number {
  const factor = 10 ** POINT_DECIMALS;
  return Math.round(value * factor) / factor;
}

/** Round saved points and drop near-duplicate ones without capping strokes. */
export function compactPage(page: NotebookPageData): NotebookPageData {
  return {
    paper: page.paper,
    strokes: page.strokes.map((stroke) => {
      const points: Point[] = [];
      for (const point of stroke.points) {
        const rounded = { x: roundPoint(point.x), y: roundPoint(point.y) };
        const last = points[points.length - 1];
        if (
          last &&
          Math.hypot(rounded.x - last.x, rounded.y - last.y) <
            MIN_POINT_DISTANCE
        ) {
          continue;
        }
        points.push(rounded);
      }
      return { ...stroke, points };
    }),
  };
}

export type WriteResult = 'ok' | 'full' | 'unavailable';

export function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: string; code?: number };
  return (
    candidate.name === 'QuotaExceededError' ||
    candidate.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    candidate.code === 22 ||
    candidate.code === 1014
  );
}

/** Only a full storage quota should show the save-failed message. */
export function writePage(page: NotebookPageData): WriteResult {
  try {
    window.localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(compactPage(page)));
    return 'ok';
  } catch (error) {
    return isQuotaError(error) ? 'full' : 'unavailable';
  }
}

```

## File: `src/components/notebookCanvas.ts`
```ts
/**
 * T-ARCH3a: the Field Notebook drawing engine, kept as plain functions with no
 * React so it can be reasoned about (and tested) on its own. `FieldNotebook`
 * keeps the state, the pointer handlers and the wiring.
 */
import type {
  NotebookPageData,
  NotebookPoint,
  NotebookStroke,
} from '../storage/notebookPages';
import { fillRegion } from './floodFill';

export type Point = NotebookPoint;

export type Stroke = NotebookStroke;

export type Page = NotebookPageData;

/** The light gray pencil for a first sketch before final lines. */
export const SKETCH_INK = '#a99f91';

export function toPixels(point: Point, width: number, height: number) {
  return { x: point.x * width, y: point.y * height };
}

/**
 * Flood the connected paper region under a normalized point with one color.
 * Runs on the bitmap pixels directly so it works at any device pixel ratio;
 * the T-FIX39 core keeps the walk bounded with a visited list.
 */
function floodFill(
  ctx: CanvasRenderingContext2D,
  point: Point,
  fillColor: string,
): void {
  const { width, height } = ctx.canvas;
  if (width === 0 || height === 0) return;

  let image: ImageData;
  try {
    image = ctx.getImageData(0, 0, width, height);
  } catch {
    return;
  }
  const filled = fillRegion(
    image,
    { x: point.x * (width - 1), y: point.y * (height - 1) },
    fillColor,
  );
  if (filled > 0) ctx.putImageData(image, 0, 0);
}

export function drawStroke(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stroke: Stroke,
  paper: string,
  onFill?: () => void,
): void {
  const { points } = stroke;
  if (points.length === 0) return;

  if (stroke.fill) {
    onFill?.();
    floodFill(ctx, points[0], stroke.color);
    return;
  }

  ctx.strokeStyle = stroke.erase ? paper : stroke.color;
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (points.length === 1) {
    const dot = toPixels(points[0], width, height);
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  const first = toPixels(points[0], width, height);
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < points.length; i += 1) {
    const next = toPixels(points[i], width, height);
    ctx.lineTo(next.x, next.y);
  }
  ctx.stroke();
}

export function paintPage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  page: Page,
  onFill?: () => void,
): void {
  ctx.save();
  ctx.fillStyle = page.paper;
  ctx.fillRect(0, 0, width, height);
  for (const stroke of page.strokes) {
    drawStroke(ctx, width, height, stroke, page.paper, onFill);
  }
  ctx.restore();
}

export function pixelRatio(): number {
  return Math.min(window.devicePixelRatio || 1, 2.5);
}

/** Render a 600px-wide WebP (JPEG fallback) preview of a saved page. */
export function makeThumbnail(page: Page, width: number, height: number): string {
  try {
    const thumbWidth = 600;
    const ratio = width > 0 ? height / width : 0.75;
    const thumbHeight = Math.max(1, Math.round(thumbWidth * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = thumbWidth;
    canvas.height = thumbHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    paintPage(ctx, thumbWidth, thumbHeight, page);
    const webp = canvas.toDataURL('image/webp', 0.82);
    if (webp.startsWith('data:image/webp')) return webp;
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    return '';
  }
}

```

## File: `src/components/NotebookTools.tsx`
```tsx
/**
 * T-ARCH3a: the Field Notebook tool rail (colors, brush sizes, eraser, fill
 * bucket and paper tones). `FieldNotebook` owns the state; this panel only
 * draws it and reports taps back. T-FIX60 keeps the action buttons in
 * `NotebookActions`.
 */
import type { CSSProperties } from 'react';
import { Eraser, PaintBucket } from '@phosphor-icons/react';
import { copy } from '../i18n';
import { PAPERS, type PaperId } from '../storage/notebookDraft';
import { SKETCH_INK } from './notebookCanvas';

export type Tool = 'sketch' | 'thin' | 'medium' | 'thick' | 'eraser' | 'fill';

export const COLORS = [
  { id: 'charcoal', value: '#2b2118' },
  { id: 'red', value: '#c81d3a' },
  { id: 'blue', value: '#1d4ed8' },
  { id: 'green', value: '#15803d' },
  { id: 'orange', value: '#d9531e' },
  { id: 'purple', value: '#6d28d9' },
] as const;

export type ColorId = (typeof COLORS)[number]['id'];

export const BRUSHES: ReadonlyArray<{
  id: Exclude<Tool, 'eraser' | 'fill'>;
  width: number;
  label: string;
}> = [
  { id: 'sketch', width: 2.5, label: copy.notebook.brushSketch },
  { id: 'thin', width: 5, label: copy.notebook.brushThin },
  { id: 'medium', width: 11, label: copy.notebook.brushMedium },
  { id: 'thick', width: 20, label: copy.notebook.brushThick },
];

const PAPER_LABELS: Record<PaperId, string> = {
  cream: copy.notebook.paperCream,
  sand: copy.notebook.paperSand,
  sky: copy.notebook.paperSky,
  mint: copy.notebook.paperMint,
};

type NotebookToolsProps = {
  tool: Tool;
  color: string;
  paper: string;
  onPickColor: (value: string) => void;
  onPickTool: (tool: Tool) => void;
  onPickPaper: (value: string) => void;
};

export function NotebookTools({
  tool,
  color,
  paper,
  onPickColor,
  onPickTool,
  onPickPaper,
}: NotebookToolsProps) {
  return (
    <div
      className="notebook__rail"
      role="group"
      aria-label={copy.notebook.toolsLabel}
      data-notebook-tools
    >
      <div className="notebook__field">
        <span className="notebook__label">{copy.notebook.groupColor}</span>
        <div
          className="notebook__group"
          role="group"
          aria-label={copy.notebook.colorsLabel}
          data-notebook-colors
        >
          {COLORS.map((entry) => {
            const isActive =
              tool !== 'eraser' && tool !== 'sketch' && color === entry.value;
            return (
              <button
                key={entry.id}
                type="button"
                className="notebook__swatch wb-btn wb-btn--ghost"
                style={{ '--swatch': entry.value } as CSSProperties}
                data-notebook-color={entry.id}
                aria-pressed={isActive}
                aria-label={copy.notebook.colors[entry.id as ColorId]}
                onClick={() => onPickColor(entry.value)}
              >
                <span className="notebook__swatch-dot" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>

      <div className="notebook__field">
        <span className="notebook__label">{copy.notebook.groupSize}</span>
        <div
          className="notebook__group"
          role="group"
          aria-label={copy.notebook.brushesLabel}
          data-notebook-brushes
        >
          {BRUSHES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="notebook__tool wb-btn wb-btn--ghost"
              data-notebook-brush={entry.id}
              aria-pressed={tool === entry.id}
              aria-label={entry.label}
              onClick={() => onPickTool(entry.id)}
            >
              <span
                className="notebook__brush-dot"
                style={{
                  width: Math.max(4, Math.min(22, entry.width)),
                  height: Math.max(4, Math.min(22, entry.width)),
                  background: entry.id === 'sketch' ? SKETCH_INK : color,
                }}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </div>

      <div className="notebook__field">
        <span className="notebook__label">{copy.notebook.groupTools}</span>
        <div
          className="notebook__group"
          role="group"
          aria-label={copy.notebook.groupTools}
          data-notebook-tool-group
        >
          <button
            type="button"
            className="notebook__tool wb-btn wb-btn--ghost"
            data-notebook-brush="eraser"
            aria-pressed={tool === 'eraser'}
            aria-label={copy.notebook.eraser}
            onClick={() => onPickTool('eraser')}
          >
            <Eraser weight="duotone" aria-hidden="true" focusable="false" />
          </button>
          <button
            type="button"
            className="notebook__tool wb-btn wb-btn--ghost"
            data-notebook-brush="fill"
            data-notebook-fill
            aria-pressed={tool === 'fill'}
            aria-label={copy.notebook.fillBucket}
            onClick={() => onPickTool('fill')}
          >
            <PaintBucket weight="duotone" aria-hidden="true" focusable="false" />
          </button>
        </div>
      </div>

      <div className="notebook__field">
        <span className="notebook__label">{copy.notebook.groupPaper}</span>
        <div
          className="notebook__group"
          role="group"
          aria-label={copy.notebook.paperLabel}
          data-notebook-papers
        >
          {PAPERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="notebook__swatch notebook__swatch--paper wb-btn wb-btn--ghost"
              style={{ '--swatch': entry.value } as CSSProperties}
              data-notebook-paper-swatch={entry.id}
              aria-pressed={paper === entry.value}
              aria-label={PAPER_LABELS[entry.id]}
              onClick={() => onPickPaper(entry.value)}
            >
              <span className="notebook__swatch-dot" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

```

## File: `src/components/FieldNotebook.tsx`
```tsx
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  hasMigratedCurrentPage,
  markCurrentPageMigrated,
  removeNotebookPage,
  saveNotebookPage,
  type SavedNotebookPage,
  type SaveNotebookPageResult,
} from '../storage/notebookPages';
import { loadNotebookCards } from '../storage/cards';
import {
  compactPage,
  PAPERS,
  readPage,
  writePage,
  type WriteResult,
} from '../storage/notebookDraft';
import { FactCardForm } from './FactCardForm';
import { MyEntries } from './MyEntries';
import { NotebookActions } from './NotebookActions';
import { NotebookSavedNotice } from './NotebookSavedNotice';
import {
  BRUSHES,
  COLORS,
  NotebookTools,
  type Tool,
} from './NotebookTools';
import {
  drawStroke,
  makeThumbnail,
  paintPage,
  pixelRatio,
  SKETCH_INK,
  toPixels,
  type Page,
  type Point,
  type Stroke,
} from './notebookCanvas';

/** Wait until the finger lifts and pauses before writing the page. */
const SAVE_DELAY_MS = 350;

/** T-POLISH13: how long the "Saved to My saves" note stays near the canvas. */
const SAVED_NOTICE_MS = 6000;

const ERASER_WIDTH = 26;

type SaveState = 'saved' | 'saving' | 'error' | 'full';

/** T-FIX47: a blocked or full storage is never shown as saved. */
function saveStateForWrite(result: WriteResult): SaveState {
  return result === 'ok' ? 'saved' : 'error';
}

type Size = { width: number; height: number };

/**
 * T9c-1: The Field Notebook drawing page. One autosaved current page with six
 * colors, a light sketch pencil, three brush sizes, an eraser and four paper
 * tones. "New page" saves the drawing to the local IndexedDB page list and
 * hands over a blank page, so nothing is ever erased by accident.
 */
type FieldNotebookProps = {
  /** T-FIX26: called right after a drawing or fact card is saved. */
  onProgressChange?: () => void;
  /** T-FIX59: true while a celebration card is on screen, so the saved note waits. */
  celebrationOpen?: boolean;
  /** T-FIX59: tells App when the kid is touching the drawing canvas. */
  onDrawingChange?: (drawing: boolean) => void;
};

export function FieldNotebook({
  onProgressChange,
  celebrationOpen = false,
  onDrawingChange,
}: FieldNotebookProps) {
  const [page, setPage] = useState<Page>(readPage);
  const [tool, setTool] = useState<Tool>('medium');
  const [color, setColor] = useState<string>(COLORS[0].value);
  const [pagesMigrated, setPagesMigrated] = useState(hasMigratedCurrentPage);
  const [cardOpen, setCardOpen] = useState(false);
  const [entriesOpen, setEntriesOpen] = useState(false);
  const [cardSaved, setCardSaved] = useState(false);
  const [cardPreview, setCardPreview] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [savedNotice, setSavedNotice] = useState(false);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastBrushRef = useRef<'thin' | 'medium' | 'thick'>('medium');
  const draftRef = useRef<Stroke | null>(null);
  const firstSaveRef = useRef(true);
  const pageRef = useRef(page);
  pageRef.current = page;
  const pendingSaveRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const migratingRef = useRef(false);
  const savingPageRef = useRef(false);
  const savedNoticeTimerRef = useRef<number | null>(null);
  const savedNoticePendingRef = useRef(false);
  const celebrationOpenRef = useRef(celebrationOpen);
  /** T-FIX42: what the canvas shows now, so one added stroke draws on top. */
  const paintedRef = useRef<{
    width: number;
    height: number;
    pixelWidth: number;
    pixelHeight: number;
    paper: string;
    strokes: Stroke[];
  } | null>(null);
  const fullPaintCountRef = useRef(0);
  const fillRunCountRef = useRef(0);

  /** Hide the "Saved to My saves" note and drop its timer. */
  const clearSavedNotice = useCallback(() => {
    savedNoticePendingRef.current = false;
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
      savedNoticeTimerRef.current = null;
    }
    setSavedNotice(false);
  }, []);

  /** Start the full 6 seconds again for the saved note. */
  const armSavedNoticeTimer = useCallback(() => {
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
    }
    savedNoticeTimerRef.current = window.setTimeout(() => {
      savedNoticeTimerRef.current = null;
      savedNoticePendingRef.current = false;
      setSavedNotice(false);
    }, SAVED_NOTICE_MS);
  }, []);

  /** T-POLISH13: tell the kid where the drawing went, then let it fade away. */
  const showSavedNotice = useCallback(() => {
    savedNoticePendingRef.current = true;
    // T-FIX59: the First Drawing card takes the same phone spot, so the saved
    // note waits and then gets its full 6 seconds after the card closes.
    if (celebrationOpenRef.current) {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
      setSavedNotice(false);
      return;
    }
    setSavedNotice(true);
    armSavedNoticeTimer();
  }, [armSavedNoticeTimer]);

  // T-FIX59: pause the saved note while a celebration card is open and start
  // its full time again once the card closes.
  useEffect(() => {
    celebrationOpenRef.current = celebrationOpen;
    if (celebrationOpen) {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
      setSavedNotice(false);
      return;
    }
    if (savedNoticePendingRef.current) {
      setSavedNotice(true);
      armSavedNoticeTimer();
    }
  }, [celebrationOpen, armSavedNoticeTimer]);

  useEffect(
    () => () => {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
    },
    [],
  );

  // T-FIX59: leaving the Notebook always clears the active drawing flag.
  useEffect(
    () => () => {
      onDrawingChange?.(false);
    },
    [onDrawingChange],
  );

  const closeCard = useCallback(() => setCardOpen(false), []);
  const closeEntries = useCallback(() => setEntriesOpen(false), []);

  /** Drop a queued autosave so the next write starts from a clean slate. */
  const clearPendingSave = useCallback(() => {
    pendingSaveRef.current = false;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const flushPendingSave = useCallback((updateState: boolean) => {
    const hadPending = pendingSaveRef.current;
    clearPendingSave();
    if (!hadPending) return;
    const result = writePage(pageRef.current);
    if (updateState) setSaveState(saveStateForWrite(result));
  }, [clearPendingSave]);

  // Autosave after each stroke or paper change, debounced.
  useEffect(() => {
    if (firstSaveRef.current) {
      firstSaveRef.current = false;
      return;
    }
    pendingSaveRef.current = true;
    setSaveState('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      pendingSaveRef.current = false;
      const result = writePage(page);
      setSaveState(saveStateForWrite(result));
    }, SAVE_DELAY_MS);
  }, [page]);

  // Never lose a stroke drawn just before switching tabs or hiding the app.
  useEffect(() => {
    const handlePageHide = () => flushPendingSave(true);
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingSave(true);
    };
    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      flushPendingSave(false);
    };
  }, [flushPendingSave]);

  // Track the CSS box so the bitmap stays sharp on every screen size.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const measure = () => {
      const rect = canvas.getBoundingClientRect();
      setSize((prev) =>
        Math.abs(prev.width - rect.width) < 1 &&
        Math.abs(prev.height - rect.height) < 1
          ? prev
          : { width: rect.width, height: rect.height },
      );
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Repaint the whole page when the paper or canvas size changes, Undo or a
  // saved page loads; when one stroke was added at the end, draw just that
  // stroke on top so earlier fills do not run again (T-FIX42).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;

    const ratio = pixelRatio();
    const pixelWidth = Math.round(size.width * ratio);
    const pixelHeight = Math.round(size.height * ratio);
    const resized = canvas.width !== pixelWidth || canvas.height !== pixelHeight;
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const previous = paintedRef.current;
    const onlyAddedOne =
      !resized &&
      previous !== null &&
      previous.width === size.width &&
      previous.height === size.height &&
      previous.pixelWidth === pixelWidth &&
      previous.pixelHeight === pixelHeight &&
      previous.paper === page.paper &&
      page.strokes.length === previous.strokes.length + 1 &&
      previous.strokes.every((stroke, index) => page.strokes[index] === stroke);

    const countFill = () => {
      fillRunCountRef.current += 1;
    };

    if (onlyAddedOne) {
      drawStroke(
        ctx,
        size.width,
        size.height,
        page.strokes[page.strokes.length - 1],
        page.paper,
        countFill,
      );
    } else {
      fullPaintCountRef.current += 1;
      paintPage(ctx, size.width, size.height, page, countFill);
    }

    paintedRef.current = {
      width: size.width,
      height: size.height,
      pixelWidth,
      pixelHeight,
      paper: page.paper,
      strokes: page.strokes,
    };
    canvas.dataset.notebookPaints = String(fullPaintCountRef.current);
    canvas.dataset.notebookFills = String(fillRunCountRef.current);
  }, [page, size]);

  // First run copies the old autosaved page into the saved pages list once.
  useEffect(() => {
    if (pagesMigrated || migratingRef.current) return;
    if (size.width <= 0 || size.height <= 0) return;
    migratingRef.current = true;
    const current = pageRef.current;
    if (current.strokes.length === 0) {
      markCurrentPageMigrated();
      setPagesMigrated(true);
      return;
    }
    const thumbnail = makeThumbnail(current, size.width, size.height);
    const snapshot = compactPage(current);
    void saveNotebookPage({
      paper: snapshot.paper,
      strokes: snapshot.strokes,
      thumbnail,
    }).then(({ page: saved }) => {
      if (saved) {
        markCurrentPageMigrated();
        setPagesMigrated(true);
      } else {
        migratingRef.current = false;
      }
    });
  }, [pagesMigrated, size.height, size.width]);

  const drawLive = useCallback((draw: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const ratio = pixelRatio();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(ctx);
  }, []);

  const activeStroke = (): Pick<Stroke, 'color' | 'width' | 'erase'> => {
    if (tool === 'eraser') {
      return { color: color, width: ERASER_WIDTH, erase: true };
    }
    const brush = BRUSHES.find((entry) => entry.id === tool) ?? BRUSHES[2];
    return {
      color: tool === 'sketch' ? SKETCH_INK : color,
      width: brush.width,
      erase: false,
    };
  };


  const pointFromEvent = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.width === 0 ? 0 : (event.clientX - rect.left) / rect.width;
    const y = rect.height === 0 ? 0 : (event.clientY - rect.top) / rect.height;
    return {
      x: Math.min(1, Math.max(0, x)),
      y: Math.min(1, Math.max(0, y)),
    };
  };

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (size.width === 0 || size.height === 0) return;

    const point = pointFromEvent(event);
    if (tool === 'fill') {
      playSound('tap');
      void hapticTap();
      const fillStroke: Stroke = {
        color,
        width: 1,
        erase: false,
        fill: true,
        points: [point],
      };
      setPage((prev) => ({
        ...prev,
        strokes: [...prev.strokes, fillStroke],
      }));
      return;
    }

    const canvas = event.currentTarget;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Older WebViews may skip capture; drawing still follows pointer moves.
    }

    const stroke: Stroke = {
      ...activeStroke(),
      points: [point],
    };
    draftRef.current = stroke;
    onDrawingChange?.(true);

    // Show the first dot right away so a tap leaves a mark.
    drawLive((ctx) => {
      drawStroke(
        ctx,
        size.width,
        size.height,
        stroke,
        page.paper,
      );
    });
  };

  const handlePointerMove = (
    event: ReactPointerEvent<HTMLCanvasElement>,
  ) => {
    const draft = draftRef.current;
    if (!draft) return;
    const next = pointFromEvent(event);
    const prev = draft.points[draft.points.length - 1];
    if (
      prev &&
      Math.abs(prev.x - next.x) < 0.0008 &&
      Math.abs(prev.y - next.y) < 0.0008
    ) {
      return;
    }
    draft.points.push(next);

    // Draw just the new segment for smooth, low-cost live ink.
    drawLive((ctx) => {
      ctx.strokeStyle = draft.erase ? page.paper : draft.color;
      ctx.lineWidth = draft.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const from = toPixels(prev, size.width, size.height);
      const to = toPixels(next, size.width, size.height);
   
... [truncated]
```

## File: `src/components/StoryStamps.tsx`
```tsx
import { useState } from 'react';
import { ArrowLeft, Stamp } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { playSound } from '../platform/sound';
import {
  articleThumbSrc,
  loadReadIds,
  STARTER_ARTICLES,
  type StoryIndexEntry,
} from '../content/explore';
import { SHELVES } from '../content/shelves';
import { Modal } from './Modal';

/** T-STAMP1: up to `limit` newest earned stamps, from the read list order. */
export function newestStamps(
  readIds: string[],
  limit: number,
): StoryIndexEntry[] {
  const byId = new Map(STARTER_ARTICLES.map((article) => [article.id, article]));
  const seen = new Set<string>();
  const newest: StoryIndexEntry[] = [];
  for (let index = readIds.length - 1; index >= 0 && newest.length < limit; index -= 1) {
    const id = readIds[index];
    if (seen.has(id)) continue;
    seen.add(id);
    const article = byId.get(id);
    if (article) newest.push(article);
  }
  return newest;
}

/**
 * T9c-4a / T-STAMP1: My Stamps shows one round photo stamp per Starter story
 * the kid finished. The stamp is cut from the story photo, so it needs no new
 * assets. Unearned stamps stay a soft outline with the story name, never a
 * padlock. Every stamp opens its story, earned or not.
 * T-SCALE4b: Stamps are grouped by shelf with a shelf count. Only the first
 * shelf loads photos at once; later shelves use lazy loading while scrolling.
 * Back steps out one level through Modal + useOverlayHistory.
 */
export function StoryStamps({
  onClose,
  onOpenStory,
}: {
  onClose: () => void;
  onOpenStory: (storyId: string) => void;
}) {
  const [readIds] = useState(() => new Set(loadReadIds()));
  const earnedCount = STARTER_ARTICLES.filter((article) =>
    readIds.has(article.id),
  ).length;
  const shelfGroups = SHELVES.map((shelf, index) => {
    const articles = STARTER_ARTICLES.filter(
      (article) => article.category === shelf.id,
    );
    const earned = articles.filter((article) =>
      readIds.has(article.id),
    ).length;
    return { shelf, articles, earned, eager: index === 0 };
  });

  const close = () => {
    playSound('tap');
    onClose();
  };

  return (
    <Modal
      variant="fullscreen"
      labelledBy="story-stamps-title"
      onClose={close}
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-story-stamps-back
            onClick={close}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.trophies.back}</span>
          </button>
        </div>
      }
    >
      <div className="stamps" data-story-stamps-panel>
        <p className="overlay__eyebrow">{copy.trophies.title}</p>
        <h2 className="overlay__title" id="story-stamps-title">
          {copy.trophies.stampsTitle}
        </h2>
        <p className="stamps__count" data-story-stamps-count>
          {format(copy.trophies.stampsCount, {
            earned: earnedCount,
            total: STARTER_ARTICLES.length,
          })}
        </p>
        <p className="stamps__hint">{copy.trophies.stampsHint}</p>

        <div className="stamps__groups">
          {shelfGroups.map(({ shelf, articles, earned: shelfEarned, eager }) => {
            const label = copy.explore.categories[shelf.labelKey];
            const headingId = `stamps-shelf-${shelf.id}`;
            return (
              <section
                key={shelf.id}
                className="stamps__shelf"
                data-stamp-shelf={shelf.id}
                aria-labelledby={headingId}
              >
                <div className="stamps__shelf-head">
                  <h3 className="stamps__shelf-title" id={headingId}>
                    {label}
                  </h3>
                  <span className="stamps__shelf-count" data-stamp-shelf-count>
                    {format(copy.explore.shelfReadProgress, {
                      current: shelfEarned,
                      total: articles.length,
                    })}
                  </span>
                </div>
                <ul className="stamps__list" aria-labelledby={headingId}>
                  {articles.map((article) => {
                    const earned = readIds.has(article.id);
                    return (
                      <li
                        key={article.id}
                        className="stamps__item"
                        data-stamp-id={article.id}
                        data-stamp-earned={earned ? 'true' : 'false'}
                      >
                        <button
                          type="button"
                          className="stamps__open"
                          data-stamp-open={article.id}
                          onClick={() => onOpenStory(article.id)}
                        >
                          <span className="stamps__ring" aria-hidden="true">
                            {earned ? (
                              <img
                                className="stamps__photo"
                                src={articleThumbSrc(article)}
                                alt=""
                                decoding="async"
                                loading={eager ? undefined : 'lazy'}
                                width={96}
                                height={96}
                              />
                            ) : (
                              <Stamp
                                className="stamps__outline"
                                weight="duotone"
                                aria-hidden="true"
                                focusable="false"
                              />
                            )}
                          </span>
                          <span className="stamps__name">{article.title}</span>
                        </button>
                        <span className="sr-only">
                          {earned
                            ? format(copy.trophies.stampsAlt, {
                                title: article.title,
                              })
                            : `${article.title}. ${copy.trophies.stampsLocked}`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

```

## File: `src/components/MyEntries.tsx`
```tsx
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useState } from 'react';
import { ArrowLeft, NotePencil, Trash } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  CARD_STAT_MAX,
  clearCardPageLink,
  loadNotebookCards,
  removeNotebookCard,
  type NotebookCard,
} from '../storage/cards';
import {
  loadNotebookPages,
  removeNotebookPage,
  type SavedNotebookPage,
} from '../storage/notebookPages';
import {
  categoryHasSpeed,
  storyCategoryForPhoto,
  storyPhotoSrc,
} from '../content/explore';
import { Modal } from './Modal';

/**
 * T-FIX36: Speed shows only for cards that actually saved a speed and, for
 * cards made before the speed fix, only when their story photo is an Animals
 * or Dinosaurs photo (Space and History cards never had a Speed picker).
 */
function cardSpeedValue(card: NotebookCard): number | undefined {
  if (card.speed == null) return undefined;
  if (!card.photo) return card.speed;
  const category = storyCategoryForPhoto(card.photo);
  if (!category) return card.speed;
  return categoryHasSpeed(category) ? card.speed : undefined;
}

type Entry =
  | { kind: 'card'; id: string; createdAt: number; card: NotebookCard }
  | { kind: 'drawing'; id: string; createdAt: number; page: SavedNotebookPage };

function sortEntries(entries: Entry[]): Entry[] {
  // Newest first across both drawings and Fact Cards. Equal timestamps keep
  // stored order, where the later entry is the newer one.
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort(
      (a, b) =>
        b.entry.createdAt - a.entry.createdAt || b.index - a.index,
    )
    .map(({ entry }) => entry);
}

function savedDate(createdAt: number): string {
  try {
    const date = new Date(createdAt);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

/**
 * T9b-2 / T9c-1: My Entries shows saved drawings and Fact Cards together,
 * newest first. Drawings open big with Keep drawing and a two-tap delete.
 * Every panel is Back-aware through Modal and useOverlayHistory.
 */
export function MyEntries({
  onClose,
  onKeepDrawing,
}: {
  onClose: () => void;
  /** T-FIX47: the notebook owns the whole keep step; true means it worked. */
  onKeepDrawing: (page: SavedNotebookPage) => Promise<boolean>;
}) {
  const [cards, setCards] = useState<NotebookCard[]>(() =>
    loadNotebookCards(),
  );
  const [pages, setPages] = useState<SavedNotebookPage[]>([]);
  const [pagesStatus, setPagesStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [armedId, setArmedId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState(false);
  const [viewerPage, setViewerPage] = useState<SavedNotebookPage | null>(null);
  const [viewerArmed, setViewerArmed] = useState(false);
  const [viewerError, setViewerError] = useState<'delete' | 'keep' | null>(
    null,
  );

  // T-MOTION1: deleting a card or drawing lets the list glide closed.
  // The library turns this off by itself under prefers-reduced-motion.
  const [entriesRef] = useAutoAnimate<HTMLUListElement>({
    duration: 220,
    easing: 'ease-out',
  });

  useEffect(() => {
    let active = true;
    void loadNotebookPages().then((result) => {
      if (!active) return;
      setPages(result.pages);
      setPagesStatus(result.ok ? 'ready' : 'error');
    });
    return () => {
      active = false;
    };
  }, []);

  const close = () => {
    playSound('tap');
    onClose();
  };

  const deleteCard = (card: NotebookCard) => {
    playSound('tap');
    void hapticTap();
    setDeleteError(false);
    if (armedId !== card.id) {
      setArmedId(card.id);
      return;
    }
    const result = removeNotebookCard(card.id);
    if (!result.saved) {
      setDeleteError(true);
      return;
    }
    setCards(result.cards);
    setArmedId(null);
  };

  const openDrawing = (page: SavedNotebookPage) => {
    playSound('tap');
    void hapticTap();
    setViewerArmed(false);
    setViewerError(null);
    setViewerPage(page);
  };

  const closeViewer = () => {
    setViewerPage(null);
    setViewerArmed(false);
    setViewerError(null);
  };

  const deleteDrawing = async () => {
    const page = viewerPage;
    if (!page) return;
    playSound('tap');
    void hapticTap();
    setViewerError(null);
    if (!viewerArmed) {
      setViewerArmed(true);
      return;
    }
    const removed = await removeNotebookPage(page.id);
    if (!removed) {
      setViewerError('delete');
      return;
    }
    // T-FIX41b: cards that used this drawing lose their link and plain look.
    setCards(clearCardPageLink(page.id).cards);
    setPages((prev) => prev.filter((item) => item.id !== page.id));
    setViewerPage(null);
    setViewerArmed(false);
  };

  /**
   * T-FIX47: the notebook does the saving and the removing. This panel only
   * asks, then closes on success or keeps the drawing open with a short error.
   */
  const keepDrawing = async () => {
    const page = viewerPage;
    if (!page) return;
    playSound('tap');
    void hapticTap();
    setViewerError(null);
    const kept = await onKeepDrawing(page);
    if (!kept) {
      setViewerError('keep');
      return;
    }
    setViewerArmed(false);
    setViewerPage(null);
  };

  const entries = sortEntries([
    ...cards.map((card) => ({
      kind: 'card' as const,
      id: card.id,
      createdAt: card.createdAt,
      card,
    })),
    ...pages.map((page) => ({
      kind: 'drawing' as const,
      id: page.id,
      createdAt: page.createdAt,
      page,
    })),
  ]);

  const viewerDate = viewerPage ? savedDate(viewerPage.createdAt) : '';
  const viewerLinked = viewerPage
    ? cards.some((card) => card.pageId === viewerPage.id)
    : false;

  return (
    <>
      <Modal
        variant="fullscreen"
        labelledBy="notebook-entries-title"
        onClose={close}
        barClassName="reader__bar"
        panelClassName="overlay__panel--reader"
        topBar={
          <div className="reader__nav">
            <button
              type="button"
              className="wb-btn wb-btn--ghost reader__back"
              data-notebook-entries-back
              onClick={close}
            >
              <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
              <span>{copy.notebook.entriesBack}</span>
            </button>
          </div>
        }
      >
        <div className="entries" data-notebook-entries-panel>
          <p className="overlay__eyebrow">{copy.tabs.notebook.label}</p>
          <h2 className="overlay__title" id="notebook-entries-title">
            {copy.notebook.entriesTitle}
          </h2>

          {deleteError && (
            <p
              className="notebook__card-error"
              role="alert"
              data-notebook-entries-error
            >
              {copy.notebook.cardDeleteFailed}
            </p>
          )}

          {pagesStatus === 'error' && (
            <p
              className="notebook__card-error"
              role="alert"
              data-notebook-pages-error
            >
              {copy.notebook.entriesLoadFailed}
            </p>
          )}

          {pagesStatus === 'loading' ? (
            <p className="entries__empty" data-notebook-entries-loading>
              {copy.notebook.entriesLoading}
            </p>
          ) : entries.length === 0 ? (
            <div className="entries__blank">
              <p className="entries__empty" data-notebook-entries-empty>
                {copy.notebook.entriesEmpty}
              </p>
              <button
                type="button"
                className="wb-btn entries__start"
                data-notebook-entries-start
                onClick={close}
              >
                {copy.notebook.entriesStart}
              </button>
            </div>
          ) : (
            <ul className="entries__list" ref={entriesRef}>
              {entries.map((entry) => {
                if (entry.kind === 'drawing') {
                  const { page } = entry;
                  const date = savedDate(page.createdAt);
                  return (
                    <li
                      key={entry.id}
                      className="entries__card"
                      data-entry-drawing={page.id}
                    >
                      <button
                        type="button"
                        className="entries__drawing-open"
                        data-entry-drawing-open={page.id}
                        aria-label={format(copy.notebook.drawingOpen, {
                          date,
                        })}
                        onClick={() => openDrawing(page)}
                      >
                        {page.thumbnail ? (
                          <img
                            className="entries__thumb"
                            data-entry-drawing-thumb={page.id}
                            src={page.thumbnail}
                            alt={copy.notebook.drawingAlt}
                            style={{ background: page.paper }}
                          />
                        ) : (
                          <span
                            className="entries__thumb entries__thumb--blank"
                            aria-hidden="true"
                          />
                        )}
                        <span className="entries__card-meta">
                          <span className="entries__card-title">
                            {copy.notebook.drawingTitle}
                          </span>
                          <span className="entries__card-date">
                            {date}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                }

                const { card } = entry;
                const cardDate = savedDate(card.createdAt);
                const armed = armedId === card.id;
                const cardSpeed = cardSpeedValue(card);
                const picturePage = card.pageId
                  ? pages.find((page) => page.id === card.pageId)
                  : undefined;
                const drawingPicture = picturePage?.thumbnail ?? '';
                const storyPhoto = !drawingPicture ? (card.photo ?? '') : '';
                const picture =
                  drawingPicture || (storyPhoto ? storyPhotoSrc(storyPhoto) : '');
                return (
                  <li
                    key={card.id}
                    className="entries__card"
                    data-entry-card={card.id}
                  >
                    <div className="entries__card-meta">
                      <h3 className="entries__card-title">{card.title}</h3>
                      <span
                        className="entries__card-date"
                        data-entry-card-date={card.id}
                      >
                        {cardDate}
                      </span>
                    </div>

                    {picture ? (
                      <img
                        className="entries__card-picture"
                        data-entry-card-picture={card.id}
                        data-card-photo={storyPhoto ? 'true' : undefined}
                        src={picture}
                        alt={
                          storyPhoto
                            ? copy.notebook.cardStoryPhotoAlt
                            : copy.notebook.cardPictureAlt
                        }
                        style={
                          drawingPicture && picturePage
                            ? { background: picturePage.paper }
                            : undefined
                        }
                      />
                    ) : (
                      <span
                        className="wb-medallion entries__card-medallion"
                        data-entry-card-medallion={card.id}
                        aria-hidden="true"
                      >
                        <NotePencil weight="duotone" focusable="false" />
                      </span>
                    )}

                    <div className="entries__stats">
                      {cardSpeed != null && (
                        <div
                          className="entries__stat"
                          data-entry-card-speed={card.id}
                        >
                          <span className="entries__stat-label">
                            {copy.notebook.cardSpeed}
                          </span>
                          <span
                            className="entries__pips"
                            role="img"
                            aria-label={format(copy.notebook.cardStatValue, {
                              stat: copy.notebook.cardSpeed,
                              value: cardSpeed,
                            })}
                          >
                            {Array.from(
                              { length: CARD_STAT_MAX },
                              (_, i) => i + 1,
                            ).map((level) => (
                              <span
                                key={level}
                                className="entries__pip"
                                data-filled={level <= cardSpeed}
                                aria-hidden="true"
                              />
                            ))}
                          </span>
                        </div>
                      )}

                      <div className="entries__stat">
                        <span className="entries__stat-label">
                          {copy.notebook.cardSize}
                        </span>
                        <span
                          className="entries__pips"
                          role="img"
                          aria-label={format(copy.notebook.cardStatValue, {
                            stat: copy.notebook.cardSize,
                            value: card.size,
                          })}
                        >
                          {Array.from(
                            { length: CARD_STAT_MAX },
                            (_, i) => i + 1,
                          ).map((level) => (
                            <span
                              key={level}
                              className="entries__pip"
                              data-filled={level <= card.size}
                              aria-hidden="true"
                            />
                          ))}
                        </span>
                      </div>
                    </div>

                    {card.habitat && (
                      <p className="entries__line">
   
... [truncated]
```

## File: `src/content/shelves.ts`
```ts
/**
 * One shelf list for Explore, badges and progress (T-SCALE3a).
 *
 * Adding a shelf is one entry here plus its `src/i18n/en.json` labels and
 * jewel color token. Everything else reads this list, so the ids and order
 * stay in one place.
 */
import type { CSSProperties } from 'react';

export type ShelfIcon = 'PawPrint' | 'Planet' | 'Bank' | 'Footprints';

export type ShelfDefinition = {
  id: string;
  /** Key under `explore.categories` and `trophies.shelves` in `en.json`. */
  labelKey: string;
  /** Stem of the shelf jewel color tokens (`--<colorToken>-light|dark|lip`). */
  colorToken: string;
  /** Icon name mapped to a Phosphor icon by the shelf chips. */
  icon: ShelfIcon;
  /** True when fact cards on this shelf show the Speed picker. */
  speed: boolean;
  /** Words a kid can type in search to show this whole shelf. */
  searchAliases: readonly string[];
};

export const SHELVES = [
  {
    id: 'animals',
    labelKey: 'animals',
    colorToken: 'jewel-explore',
    icon: 'PawPrint',
    speed: true,
    searchAliases: ['animal', 'animals'],
  },
  {
    id: 'space',
    labelKey: 'space',
    colorToken: 'jewel-notebook',
    icon: 'Planet',
    speed: false,
    searchAliases: ['space'],
  },
  {
    id: 'history',
    labelKey: 'history',
    colorToken: 'jewel-wonders',
    icon: 'Bank',
    speed: false,
    searchAliases: ['history'],
  },
  {
    id: 'dinosaurs',
    labelKey: 'dinosaurs',
    colorToken: 'jewel-dino',
    icon: 'Footprints',
    speed: true,
    searchAliases: ['dinosaur', 'dinosaurs', 'dino', 'dinos'],
  },
] as const satisfies readonly ShelfDefinition[];

export type ShelfId = (typeof SHELVES)[number]['id'];

/** Shelf ids in display order. */
export const SHELF_IDS: readonly ShelfId[] = SHELVES.map((shelf) => shelf.id);

/** Look up one shelf's settings by id. */
export function shelfById(id: string): ShelfDefinition | undefined {
  for (const shelf of SHELVES) {
    if (shelf.id === id) return shelf;
  }
  return undefined;
}

/** The `All subjects` chip borrows the Dinosaurs jewel, as it always has. */
const ALL_CATEGORY_COLOR_TOKEN = 'jewel-dino';

export type ShelfColorStyle = CSSProperties & {
  '--cat-light': string;
  '--cat-dark': string;
  '--cat-lip': string;
};

/**
 * T-SCALE3b: inline shelf color variables for a shelf chip, card, trail card,
 * reader eyebrow or next badge. Colors come from the shelf's token in
 * `tokens.css`, so one CSS rule per part covers every shelf.
 */
export function shelfColorStyle(category: string): ShelfColorStyle {
  const token = shelfById(category)?.colorToken ?? ALL_CATEGORY_COLOR_TOKEN;
  return {
    '--cat-light': `var(--${token}-light)`,
    '--cat-dark': `var(--${token}-dark)`,
    '--cat-lip': `var(--${token}-lip)`,
  };
}

/** Search alias to shelf id map built from the one shelf list. */
export function shelfSearchAliases(): Record<string, ShelfId> {
  const aliases: Record<string, ShelfId> = {};
  for (const shelf of SHELVES) {
    for (const alias of shelf.searchAliases) {
      aliases[alias] = shelf.id;
    }
  }
  return aliases;
}

```
