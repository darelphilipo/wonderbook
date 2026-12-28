# PLAN REQUEST — T-SFX1

> **Why Autopilot Paused:** Touches more than 5 core files: shared sound player, App celebration/tab/back wiring, Overlay close/X and Modal, QuickQuiz, GuessSound, Orrery/Solar System, en.json and tests, plus overlapping/ducking rules and onAppHidden
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Play Families). Pale blue Day (`#EEF2FA`), white cards, dark header.
- **Store:** `Ad-Free Offline Kids Encyclopedia`.
- **4 Tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook + Parents' Corner lock; live tabs only.
- **Monetization:** Free Starter + bundled Packs + Pass (Billing `>= 8.0`); buy/restore/rate (Play page) gated.
- **Copy & Media:** US kid English, zero em dashes in Kid; media CC0/PD/CC BY/CC BY-SA; no NC/ND/AI.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); Lexend 700 titles/buttons/tabs + Atkinson Hyperlegible body with plain 0; Phosphor.
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics 8.0.2, app 8.1.2, tts 8.0.2.
- **Audio:** 9 earcons; 56px mute; lazy `SoundLab` (4 habitats + shelf groups, 1 clip, wave, fair Guess, credits); Rex pop.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID`, keeps `INTERNET`, backup off.
- **Tests:** Playwright phone/tablet/wide; reloadSettled; saved-data; contrast; smoke/full/APK.
- **Gates:** .so 16 KB + APK/AAB; Lighthouse ≥90, CLS <0.1; madge/jscpd <1%; dist <=150 MB.
- **Budget:** JS <=215 KB, CSS <=28 KB gzip; no story body in JS

## Active Architecture & State Keys
- **New look:** T-PREP1/2 + T-NEW1–5 (palettes, bars, Lexend, pills, yellow tabs, photo cards); see `design/redesign/`.
- **Styles:** Day pale blue/white + Space navy, flat pills, 0 edge, scale press; 56px; tabs 64x34 phone / 68x44 rail yellow pill, 200ms grow, 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete, theme }`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays load.
  - `wonderbook.read.v1` / `scholar.v1`: finished/Scholar read IDs, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`sound.ts`): mute; `wonderbook.voice.v1` (`voice.ts`): `{ speed, voiceURI }`.
  - `wonderbook.gate.v1` (tries/rest) + `pin.v1` salted SHA-256 PIN, bad = sum; 3 tries.
  - `notebook.v1` flag; drawings IndexedDB (600px, max 200); `cards.v1` Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,today}.v1`: log, days, timer, today's.
- **Kid progress I/O (`storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON.
- **Storage & readers:** `localStore.ts` door, per reader (`profiles.ts`, `p2~`); SQLite copy; switch reloads; gated `ReadersPanel` (4 max).
- **Overlays & Back (`useOverlayHistory`, `Modal`):** Back/layer; trap/Escape/inert; title X; stale PIN cut.
- **Bar Repaint (`useBarRepaint.ts`):** fixed phone topbar + shell pad; repaint on tab/visibility, lazy, overlay close.
- **Error screens:** `ErrorBoundary` app/story/part (`resetKey`, Back); lazy parts stay small.
- **Photo Lightbox:** tap zoom (2.5/4x pan), 1x swipe + 56px arrows, count/credit; one Back closes.
- **Explore:** 24 photo cards + Show more; 8 shelves (hide <10); 4:3+ photo fill, dark fade text, white heart top-right, yellow Read mark; reasons.
- **Small phones (<360px):** hide name; icon-only Surprise; 6px gap 360+; compact Discovery; 19px logo <390.
- **Reader (`ArticleReader`):** 3:2 hero ≤45vh; 14px caption; 18px gap; 2 even/1 ≤420px; swap; stamp; sr `, read`.
- **Read Aloud:** offline English; highlight/follow; bar + section play/pause; Parents' speed/voice; Read Myself Only hides it.
- **Search:** index on focus, 3+; 1-typo 4+ fuzzyFields; shelf starts; title-start leads; bold hits; glossary; restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; seeded ties; top 3 span 2+ shelves; same/linked reasons; related goesWell.
- **Surprise Me:** shelf/favorite pool; unread unseen first; 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears bar; end `I read it!` above `Play again` (read hides); star+Rex.
- **Notebook:** autosave 200/300; 8 colors (phone 7px, tablet 2x4, yellow ring); 375-389 Size+Tools; Undo/Redo/New; stamps; smooth strokes.
- **Notebook parts:** `notebookCanvas.ts`, board/tools/stamps/actions/saved-notice, hooks; lazy; layout paint.
- **My saves:** dated cards; 1/2 equal cols; empty 56px Start; keeps pages; linked delete warns.
- **Fill:** `fillRegion` marks visited; one stroke on top, replays Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` (optional PIN) -> *Hand to Kid*; PIN/sum gate, 30s rest, level/text/sound/log/timer/reset; lazy panels; privacy matched.
- **Reading Log & Timer:** `forceTimeUp` over limit (tap opens next day); `useReadingTime` re-reads day; Back `TimeUp`.
- **Keep exploring:** 2 Back-aware cards with story thumbs; each hop adds a Back step; cross-shelf link.
- **Guess the Sound (`GuessSound.tsx`, `soundGame.ts`):** 3 tiles, calm timer, forgiving picks, no repeats, Back first.
- **Days Old (`DaysOld.tsx`):** 56px steppers + hint, 16px values fit `September` at 360, Back.
- **Progress/Trophies:** 10/all; jewels; closest; lone last; confetti 48; stamps; looks: Storybook/Space free.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100; `level.v1` floor+card; header Medal; `LevelCard` first; goal/done bar.
- **Content:** 198 stories + Orrery; My Body 30, Wild Earth 29, How It Works 30, World 40; grounding/quiz/photo/sound/Top10 gates.
- **Prefetch:** 4m T-CU2 photos (5 topics, 8 choices); picker 1 req, Retry-After, 1920w, safe wait.
- **Top 10 (`Top10.tsx`, `top10Place.ts`, `records.ts`):** lazy 9 lists (incl. inventions); cards (phone/tablet); scroll/Back.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; top10/cards/search/stamps.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; `FULL_STORIES`.
- **Photos:** extra 0-2 `{file,alt,caption}`; gate title/desc; paleoart alt; wide whole/blur; space black; clear PNG on white.
- **Dino models:** 11 models, 2 skeletons; `<id>-2.webp`; category first; alt/focus.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-SFX1 (New Tap and Win Sounds):** After T-NEW5. Read `Sounds` in `design/redesign/PLAN.md`. Copy the 15 files from `design/redesign/sounds/` to `public/media/sfx/` as they are (never make or change a sound), delete `celebration.mp3`, and update `SOUND_IDS` in `src/platform/sound.ts`. `rex-pop`, `discovery-twinkle` and `gate-unlock` stay. **Where each one plays:** `tap`, `tap-2` and `tap-3` take turns inside `playSound('tap')`, starting with `tap`, so callers stay the same. `tab` in `changeTab`. `back` on Back and close buttons on the screen. `right` for a right answer in the quiz and in Guess the sound. `star` when the quiz star is earned. `badge` or `level-up` in the effect in `App.tsx` that played `celebration`, by the kind of card, still with `force`. `space-open` when the Solar System opens, in place of the tap. `planet` when a planet is tapped. **One at a time:** `badge`, `level-up`, `star` and `space-open` stop each other. A small tap never cuts off a win. `space-open` also stops on a planet tap and when the Solar System closes, by its button or by Android Back. All four stop when sound is turned off and through `onAppHidden`. While a story is read aloud or a Sound Lab sound plays, only `star`, `badge` and `level-up` may play, at volume 0.35, and `tap` stays silent. In `en.json` the credits line `All sounds are real recordings` becomes `All Sound Lab sounds are real recordings. The tap and win sounds were made for WonderBook.` Tests: update the ones that look for `celebration.mp3` in `explore.spec.ts`, and in `sound.spec.ts` check that the three taps take turns, a badge and a level play their own sound once, the Solar System sound stops on Android Back and on mute, and that the `sfx` folder stays under 200 KB with each file under 40 KB.
- [ ] **T-PREP5a (Get Ready: Split My Trophies):** After T-SFX1. Nothing a kid sees, hears or taps may change: every class, `data-` name, label, tab order, saved key and effect order stays, and no new behavior is added. `MyTrophies.tsx` is 634 lines. Move the Pick a look part to `TrophyLooks.tsx` and the badge grid, with its icons, order, `badgeTarget`, `badgeKind`, `badgeShelf` and `friendlyDate`, to `TrophyBadges.tsx`. `TrophyTarget` stays exported from `MyTrophies.tsx`, or its imports are updated. `MyTrophies.tsx` keeps loading the progress and opening My stamps and Days Old, and passes plain props down. Tests by name on both viewports (narrow with `-g`): `Pick a look`, and the My Trophies tests that open a not-yet badge. Then `node scripts/affected-tests.mjs`: its first list must be empty.
- [ ] **T-PREP5b (Get Ready: Styles for Stamps and Days Old):** After T-PREP5a. Nothing a kid sees, hears or taps may change: every class, `data-` name, label, tab order, saved key and effect order stays, and no new behavior is added. Move the Days Old block of `trophies.css` to `days-old.css` and the two My stamps blocks to `stamps.css`, with their media queries and Space rules, without changing a rule. Import both in `main.tsx` right after `trophies.css`, `days-old.css` first, and check that no moved class is also styled in a file loaded later in a way that now wins or loses. The total CSS size after the build stays within 0.2 KB. Tests by name on both viewports (narrow with `-g`): `Days Old`, `Stamps`. Then `node scripts/affected-tests.mjs`: its first list must be empty.
- [ ] **T-PREP3a (Get Ready: Split the Explore List):** After T-PREP5b. Nothing a kid sees, hears or taps may change: every class, `data-` name, label, tab order, saved key and effect order stays, and no new behavior is added. `ExploreShelf.tsx` is over 850 lines. Move the list rules to `src/hooks/useExploreList.ts`: the search index, the filtered results, the matching sentences for the first 10 text matches, and how many cards show. The hook gets the query, shelf, favorites and reading level and gives back the shown results, the total, the matching lines, whether it is still loading, and a Show more function. Scroll keeping, story opening and history stay in `ExploreShelf.tsx`, untouched. Tests by name on both viewports (narrow with `-g`): `Show more`, `matching`, and one test that comes back from a story to the same scroll place. Then `node scripts/affected-tests.mjs`: its first list must be empty.
- [ ] **T-PREP3b (Get Ready: Split the Explore Grid):** After T-PREP3a. Nothing a kid sees, hears or taps may change: every class, `data-` name, label, tab order, saved key and effect order stays, and no new behavior is added. Move the story grid (the `shelf__grid` list, its gliding My favorites motion and the Show more button) from `ExploreShelf.tsx` to `StoryGrid.tsx`. It gets what it needs through props and uses the shared `StoryCard`. The layout effect that turns the motion off before the list swaps moves with it. Do not move any styles in this run. Tests by name on both viewports (narrow with `-g`): `Show more`, `heart`, and the My favorites motion test. Then `node scripts/affected-tests.mjs`: its first list must be empty.
- [ ] **T-PREP4a (Get Ready: Split Read Aloud Out of the Story):** After T-PREP3b. Nothing a kid sees, hears or taps may change: every class, `data-` name, label, tab order, saved key and effect order stays, and no new behavior is added. `ArticleReader.tsx` is over 870 lines. Move read aloud to `src/hooks/useStorySpeech.ts`: the speech items, the state that follows the voice, following the sentence on the page, the sound notice, and `toggleReadAloud`. Only `src/platform/readAloud.ts` still talks to the speech plugin, and the voice still stops when the story closes or changes, when the longer story opens and when the app is left. `I read it!` and the stamp stay where they are. Tests by name on both viewports (narrow with `-g`): the Read Aloud
... [truncated]
```

## File: `src/platform/sound.ts`
```ts
/**
 * Tiny offline earcon player (T-SOUND1a).
 *
 * Every sound is a bundled ~1-6 KB MP3 in `public/media/sfx/`. We keep one
 * preloaded HTMLAudioElement per sound so a tap starts with no decode delay,
 * throttle rapid taps to avoid a noisy pile-up, and swallow every error (or
 * browser autoplay block) so audio can never break a kid's tap.
 */
import { loadSoundMuted } from '../storage/sound';

export const SOUND_IDS = [
  'tap',
  'story-open',
  'favorite-on',
  'favorite-off',
  'rex-pop',
  'discovery-twinkle',
  'celebration',
  'gentle-try-again',
  'gate-unlock',
] as const;

export type SoundId = (typeof SOUND_IDS)[number];

/** Minimum gap between two earcons so button-mashing stays calm. */
const THROTTLE_MS = 60;

const audioCache = new Map<SoundId, HTMLAudioElement>();
let lastPlayedAt = -Infinity;

function soundUrl(id: SoundId): string {
  const base = import.meta.env.BASE_URL || './';
  return `${base}media/sfx/${id}.mp3`;
}

function getAudio(id: SoundId): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;

  const cached = audioCache.get(id);
  if (cached) return cached;

  try {
    const audio = new Audio(soundUrl(id));
    audio.preload = 'auto';
    audio.volume = 0.7;
    audio.addEventListener('error', () => {
      // A missing/unsupported clip stays silent; kid taps still work.
    });
    audioCache.set(id, audio);
    return audio;
  } catch {
    return null;
  }
}

/** Warm all nine clips once so the first tap plays with zero decode delay. */
export function preloadSounds(): void {
  if (typeof window === 'undefined') return;
  for (const id of SOUND_IDS) getAudio(id);
}

function isMuted(): boolean {
  try {
    return loadSoundMuted();
  } catch {
    return false;
  }
}

/**
 * Play one bundled earcon. Never throws and never awaits. Milestone sounds
 * such as a new-badge card pass `force` so an earlier tap never swallows them.
 */
export function playSound(id: SoundId, options: { force?: boolean } = {}): void {
  if (isMuted()) return;

  const now =
    typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!options.force && now - lastPlayedAt < THROTTLE_MS) return;

  const audio = getAudio(id);
  if (!audio) return;

  lastPlayedAt = now;
  try {
    audio.pause();
    audio.currentTime = 0;
    const result = audio.play();
    if (result && typeof result.catch === 'function') {
      result.catch(() => {
        // Autoplay policies or a missing audio sink are non-fatal.
      });
    }
  } catch {
    // Audio is optional feedback; never surface an error to a kid.
  }
}

```

## File: `src/platform/appHidden.ts`
```ts
/**
 * One place that says "the app left the screen" (Home button, screen lock or
 * another app). Everything that makes a sound listens here, so nothing keeps
 * talking or calling in the background. Android can miss the page event, so
 * the native app state is used too. A callback may run twice for one exit.
 */
import { Capacitor } from '@capacitor/core';

const callbacks = new Set<() => void>();
let installed = false;

function notify(): void {
  for (const callback of [...callbacks]) callback();
}

function install(): void {
  if (installed) return;
  installed = true;
  try {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') notify();
    });
    if (Capacitor.isNativePlatform()) {
      void import('@capacitor/app')
        .then(({ App }) =>
          App.addListener('appStateChange', ({ isActive }) => {
            if (!isActive) notify();
          }),
        )
        .catch(() => undefined);
    }
  } catch {
    // Best effort: a missing event must never break a tap.
  }
}

export function onAppHidden(callback: () => void): void {
  callbacks.add(callback);
  install();
}

```

## File: `src/App.tsx`
```tsx
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AppHeader } from './components/AppHeader';
import { BadgeCelebration } from './components/BadgeCelebration';
import { crashIfRequested, ErrorBoundary } from './components/ErrorBoundary';
import { DiscoveryHero } from './components/DiscoveryHero';
import {
  celebrationKey,
  mergeCelebrations,
  pickCelebration,
  removeCelebration,
  type Celebration,
} from './content/celebrations';
import { todaysDiscovery } from './content/explore';
import {
  findUncelebratedBadges,
  markBadgesCelebrated,
  recordBadgeEarnedDates,
  type BadgeId,
} from './content/progress';
import { ExploreShelf } from './components/ExploreShelf';
import {
  forgetExplorePlace,
  rememberExploreFilters,
  rememberExploreScroll,
} from './components/explorePlace';
import {
  forgetTop10Place,
  rememberTop10Scroll,
} from './components/top10Place';
import {
  hasBlockingOverlay,
  subscribeOverlayChange,
} from './components/Modal';
import type { TrophyTarget } from './components/MyTrophies';
import { ParentSetup } from './components/ParentSetup';
import { ParentsGate, type PreferencePatch } from './components/ParentsGate';
import { ReaderSwitcher } from './components/ReaderSwitcher';
import { TabBar } from './components/TabBar';
import { TimeUp } from './components/TimeUp';
import { useBarRepaint } from './hooks/useBarRepaint';
import { useBackExitGuard } from './hooks/useOverlayHistory';
import { useReadingTime } from './hooks/useReadingTime';
import { copy } from './i18n';
import {
  installNativeBackButton,
  requestAppExit,
} from './platform/appExit';
import { hapticTap } from './platform/haptics';
import { playSound, preloadSounds } from './platform/sound';
import { stopSoundLab } from './platform/soundLab';
import {
  loadLevelProgress,
  loadLevelState,
  markLevelCelebrated,
} from './storage/levels';
import { applyTheme, type ThemeId } from './content/themes';
import { matchSystemBars } from './platform/systemBars';
import {
  DEFAULT_PREFERENCES,
  applyTextSize,
  loadPreferences,
  savePreferences,
  type Preferences,
  type ReadingLevel,
  type TextSize,
} from './storage/preferences';
import {
  applySoundMuted,
  loadSoundMuted,
  saveSoundMuted,
} from './storage/sound';
import {
  loadProfiles,
  type ProfileState,
} from './storage/profiles';
import { lazyPart } from './platform/lazyPart';
import { storageMode } from './storage/sqliteBridge';
import { isTabReady, type TabId } from './tabs';

const loadFieldNotebook = () =>
  import('./components/FieldNotebook').then((module) => ({
    default: module.FieldNotebook,
  }));

// T9c-4b-1: the Notebook stays out of the main JS file and loads when idle.
const FieldNotebook = lazyPart(loadFieldNotebook);

// T7b: the Sound Lab tab loads on its own so it stays out of the main JS file.
const loadSoundLab = () =>
  import('./components/SoundLab').then((module) => ({
    default: module.SoundLab,
  }));
const SoundLab = lazyPart(loadSoundLab);

// T8b: the Top 10 tab loads on its own so it stays out of the main JS file.
const loadTop10 = () =>
  import('./components/Top10').then((module) => ({
    default: module.Top10,
  }));
const Top10 = lazyPart(loadTop10);

// T10b-2: My Trophies (with the theme picker) loads when the kid opens it.
const loadMyTrophies = () =>
  import('./components/MyTrophies').then((module) => ({
    default: module.MyTrophies,
  }));
const MyTrophies = lazyPart(loadMyTrophies);

/** How long the root "press Back again" hint stays on screen. */
const BACK_HINT_MS = 2000;

export default function App() {
  crashIfRequested('app');
  const [preferences, setPreferences] =
    useState<Preferences>(loadPreferences);
  const [activeTab, setActiveTab] = useState<TabId>('explore');
  const { requestRepaint } = useBarRepaint(activeTab);
  const [parentsOpen, setParentsOpen] = useState(false);
  const [readerList, setReaderList] = useState<ProfileState>(() =>
    loadProfiles(),
  );
  const [readersOpen, setReadersOpen] = useState(false);
  const [discoveryRequest, setDiscoveryRequest] = useState<string | null>(null);
  const [shelfReading, setShelfReading] = useState(false);
  // T-POLISH16b: Today's Discovery hides while the kid types a search.
  const [exploreSearching, setExploreSearching] = useState(false);
  const [storyCloseRequest, setStoryCloseRequest] = useState(0);
  const [trophiesOpen, setTrophiesOpen] = useState(false);
  const [notebookDrawing, setNotebookDrawing] = useState(false);
  // T-LEVEL1d: remount Explore on a fresh shelf when a badge sends the kid there.
  const [exploreResetKey, setExploreResetKey] = useState(0);
  const [levelNumber, setLevelNumber] = useState(() => (preferences.setupComplete ? loadLevelProgress().level : 1));
  const [soundMuted, setSoundMuted] = useState<boolean>(loadSoundMuted);
  const [discovery, setDiscovery] = useState(() => todaysDiscovery());
  const [backHint, setBackHint] = useState(false);
  const backHintTimer = useRef<number | null>(null);
  const [celebrationQueue, setCelebrationQueue] = useState<Celebration[]>([]);
  const celebrationCheckRef = useRef(0);
  const announcedCelebrationsRef = useRef<Set<string>>(new Set());
  const wasSetupCompleteRef = useRef(preferences.setupComplete);

  // T-POLISH25: swapping between the tall grown-up setup and Kid Mode keeps
  // the old window scroll place, so each new screen always starts at the top.
  useLayoutEffect(() => {
    if (wasSetupCompleteRef.current === preferences.setupComplete) return;
    wasSetupCompleteRef.current = preferences.setupComplete;
    window.scrollTo(0, 0);
  }, [preferences.setupComplete]);

  // Check local progress for uncelebrated earned badges and levels without
  // blocking the current screen or saving badge dates yet. A newer check
  // cancels an older in-flight one.
  const refreshCelebrations = useCallback(() => {
    if (!preferences.setupComplete) return;
    const ticket = celebrationCheckRef.current + 1;
    celebrationCheckRef.current = ticket;
    const { progress, pendingCelebration } = loadLevelState();
    setLevelNumber(progress.level);
    const applyBadges = (pendingIds: BadgeId[]) => {
      if (ticket !== celebrationCheckRef.current) return;
      setCelebrationQueue((current) =>
        mergeCelebrations(current, pendingIds, pendingCelebration),
      );
    };
    void findUncelebratedBadges()
      .then((pending) => applyBadges(pending.map((badge) => badge.id)))
      .catch(() => {
        // Badges are a calm extra; a storage hiccup never interrupts Explore.
        applyBadges([]);
      });
  }, [preferences.setupComplete]);

  const dismissCelebration = useCallback((item: Celebration) => {
    // T-FIX40: a card counts as seen only when the kid closes it, so a card
    // hidden by a pop-up or lost to an app restart comes back next time.
    const key = celebrationKey(item);
    if (item.kind === 'badge') {
      markBadgesCelebrated([item.badgeId]);
      recordBadgeEarnedDates([item.badgeId]);
    } else {
      markLevelCelebrated(item.level);
    }
    const ticket = celebrationCheckRef.current + 1;
    celebrationCheckRef.current = ticket;
    const { progress, pendingCelebration } = loadLevelState();
    setLevelNumber(progress.level);
    const applyNext = (pendingIds: BadgeId[]) => {
      const fresh = ticket === celebrationCheckRef.current;
      setCelebrationQueue((current) =>
        removeCelebration(
          current,
          key,
          fresh ? pendingIds : [],
          fresh ? pendingCelebration : null,
        ),
      );
    };
    // T-FIX35: check for the next card before removing the last one so cards
    // swap in place without adding a Back step over a story.
    void findUncelebratedBadges()
      .then((pending) => applyNext(pending.map((badge) => badge.id)))
      .catch(() => applyNext([]));
  }, []);

  const closeParents = useCallback(() => setParentsOpen(false), []);
  const syncLevelNumber = useCallback(() => setLevelNumber(loadLevelProgress().level), []);
  const closeTrophies = useCallback(() => {
    setTrophiesOpen(false);
    refreshCelebrations();
  }, [refreshCelebrations]);
  const handleShelfReading = useCallback((open: boolean) => {
    setShelfReading(open);
    if (!open) refreshCelebrations();
  }, [refreshCelebrations]);
  const readingTime = useReadingTime(shelfReading);
  const {
    overLimit: readingOverLimit,
    forceTimeUp,
    dismissTimeUp,
    resetReadingTime,
  } = readingTime;

  // One obvious sound switch for the whole app, remembered on device. The
  // header button and Parents' Corner both use this same saved state.
  const changeSoundMuted = useCallback(
    (next: boolean) => {
      if (next === soundMuted) return;
      saveSoundMuted(next);
      applySoundMuted(next);
      setSoundMuted(next);
      // Turning sound off also silences the Sound Lab right away.
      if (next) stopSoundLab();
      // Turning sound back on plays a small confirmation tap.
      if (!next) playSound('tap');
      void hapticTap();
    },
    [soundMuted],
  );

  const toggleSound = useCallback(() => {
    changeSoundMuted(!soundMuted);
  }, [changeSoundMuted, soundMuted]);

  const changeTab = useCallback((next: TabId) => {
    // Tabs still on placeholder copy stay shut, so a kid never opens an
    // empty room. They appear once their tab flag flips (T7/T8/T9).
    if (!isTabReady(next)) return;
    playSound('tap');
    void hapticTap();
    // T-FIX38b: remember where the kid was on Explore before leaving the tab.
    if (activeTab === 'explore' && next !== 'explore') {
      rememberExploreScroll();
    }
    if (activeTab === 'top10' && next !== 'top10') {
      rememberTop10Scroll();
    }
    // A tab tap closes an open story through the overlay history first, so a
    // hidden story never reopens on Back (T-FIX20).
    setStoryCloseRequest((request) => request + 1);
    // T7b: leaving Sound Lab stops any animal call that is still playing.
    if (activeTab === 'sounds' && next !== 'sounds') {
      stopSoundLab();
    }
    setActiveTab(next);
    refreshCelebrations();
  }, [activeTab, refreshCelebrations]);

  // T-LEVEL1d: a not-yet badge closes My Trophies and opens its shelf, All, or
  // the Field Notebook. Explore starts fresh on the target shelf so old search
  // words or scroll never hide where the badge was pointing.
  const openTrophyTarget = useCallback(
    (target: TrophyTarget) => {
      setTrophiesOpen(false);
      if (target.tab === 'explore') {
        forgetExplorePlace();
        rememberExploreFilters({
          category: target.shelf,
          favoritesOnly: false,
          query: '',
        });
        setExploreResetKey((key) => key + 1);
        window.scrollTo(0, 0);
      }
      changeTab(target.tab);
    },
    [changeTab],
  );

  // T-STAMP1: a stamp closes My Trophies and asks Explore for its story, so
  // the reading timer check matches Today's Discovery.
  const openTrophyStory = useCallback(
    (storyId: string) => {
      closeTrophies();
      if (readingOverLimit && forceTimeUp()) return;
      if (activeTab !== 'explore') {
        changeTab('explore');
      } else {
        playSound('tap');
        void hapticTap();
      }
      setDiscoveryRequest(storyId);
    },
    [
      activeTab,
      changeTab,
      closeTrophies,
      forceTimeUp,
      readingOverLimit,
    ],
  );

  const openDiscovery = useCallback(() => {
    if (readingOverLimit && forceTimeUp()) return;
    playSound('discovery-twinkle');
    void hapticTap();
    setDiscoveryRequest(discovery.id);
  }, [discovery.id, readingOverLimit, forceTimeUp]);

  const clearDiscoveryRequest = useCallback(() => setDiscoveryRequest(null), []);

  const openParents = useCallback(() => {
    playSound('tap');
    void hapticTap();
    setParentsOpen(true);
  }, []);

  const openReaders = useCallback(() => {
    playSound('tap');
    void hapticTap();
    setReadersOpen(true);
  }, []);
  const closeReaders = useCallback(() => setReadersOpen(false), []);
  const refreshReaders = useCallback(() => setReaderList(loadProfiles()), []);

  const openTrophies = useCallback(() => {
    playSound('tap');
    void hapticTap();
    setLevelNumber(loadLevelProgress().level);
    setTrophiesOpen(true);
  }, []);

  const hideBackHint = useCallback(() => {
    if (backHintTimer.current !== null) {
      window.clearTimeout(backHintTimer.current);
      backHintTimer.current = null;
    }
    setBackHint(false);
  }, []);

  // First root Back press keeps the app open and shows a short, kid-simple hint.
  const showBackHint = useCallback(() => {
    setBackHint(true);
    void hapticTap();
    if (backHintTimer.current !== null) {
      window.clearTimeout(backHintTimer.current);
    }
    backHintTimer.current = window.setTimeout(() => {
      backHintTimer.current = null;
      setBackHint(false);
    }, BACK_HINT_MS);
  }, []);

  // Second root Back inside the window: leave on Android instead of asking
  // for a third press. Web records the request for Playwright only.
  const exitApp = useCallback(() => {
    hideBackHint();
    void requestAppExit();
  }, [hideBackHint]);

  useBackExitGuard(preferences.setupComplete, {
    onFirstBack: showBackHint,
    onExit: exitApp,
  });

  // T-FIX43: Android hardware Back also goes through one native listener, so
  // even a trimmed history at the first entry can never close the app while
  // an overlay is open.
  useEffect(() => {
    if (!preferences.setupComplete) return;
    return installNativeBackButton({
      onFirstBack: showBackHint,
      onExit: exitApp,
    });
  }, [preferences.setupComplete, showBackHint, exitApp]);

  useEffect(
    () => () => {
      if (backHintTimer.current !== null) {
        window.clearTimeout(backHintTimer.current);
      }
    },
    [],
  );

  // Warm the bundled earcons once so the first kid tap is instant.
  useEffect(() => {
    preloadSounds();
  }, []);

  // Warm every screen once the app is idle, so each one opens with no blank page.
  useEffect(() => {
    if (!preferences.setupComplete) return;
    let timer: number | null = null;
    let idleId: number | null = null;
    const warm = () => {
      for (const part of [SoundLab, Top10, FieldNotebook, MyTrophies]) part.warm();
    };
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(warm, { timeout: 2000 });
    } else {
      timer = window.setTimeout(warm, 1200);
    }
    return () => {
      if (idleId !== null) window.cancelIdleCallback(idleId);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [preferences.setupComplete]);

  // T-FIX38b: Explore puts itself back in place when a story closes, so stop
  // the browser's default history scroll restoration from racing that move.
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 
... [truncated]
```

## File: `src/components/QuickQuiz.tsx`
```tsx
/**
 * T-ARCH3b: Quick Quiz at the end of a story, moved out of ExploreShelf
 * without changing copy, markup or behavior.
 */
import { useEffect, useRef, useState } from 'react';
import {
  ArrowClockwise,
  ArrowRight,
  CheckCircle,
  CursorClick,
  Star,
} from '@phosphor-icons/react';
import {
  earnStar,
  hasEarnedStar,
  type QuizQuestion,
} from '../content/explore';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { RexMascot } from './RexMascot';

/** One retry always changes the order so a kid never just replays positions. */
export function shuffleChoices(previous: number[]): number[] {
  const next = [...previous];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [next[index], next[swap]] = [next[swap], next[index]];
  }
  if (
    next.length > 1 &&
    next.every((value, index) => value === previous[index])
  ) {
    return [...next.slice(1), next[0]];
  }
  return next;
}

/**
 * Quick Quiz at the end of a story (T6a). Three calm questions, no timer and
 * no lost stars: a wrong pick shows the right answer plus a line from the
 * story, and the story star is saved the moment the last answer is picked.
 */
export function QuickQuiz({
  articleId,
  questions,
  readDone = false,
  onReadIt,
  onStarEarned,
  onQuizFinished,
}: {
  articleId: string;
  questions: QuizQuestion[];
  /** T-POLISH27a: hide the read button once the story already has its stamp. */
  readDone?: boolean;
  /** Same mark-read handler as the story's main I read it! button. */
  onReadIt?: () => void;
  onStarEarned?: () => void;
  /** T-FIX54a: check for earned badges right after the last answer. */
  onQuizFinished?: () => void;
}) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [orders, setOrders] = useState<number[][]>(() =>
    questions.map((question) => question.choices.map((_, index) => index)),
  );
  const [earnedNow, setEarnedNow] = useState(false);
  const [starSaved, setStarSaved] = useState(() => hasEarnedStar(articleId));
  const nextRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  const total = questions.length;
  const question = questions[questionIndex];
  const isLast = questionIndex === total - 1;
  const order =
    orders[questionIndex] ?? question.choices.map((_, index) => index);
  const answered = picked !== null;
  const correctOriginal = question.answer;
  const correctText = question.choices[correctOriginal];
  const pickedCorrect = answered && picked === correctOriginal;

  const choose = (originalIndex: number) => {
    if (answered) return;
    // Save on the third pick before any state change or animation can freeze.
    if (isLast) {
      earnStar(articleId);
      // T-FIX22: refresh the header star right away, while the story is open.
      onStarEarned?.();
      // T-FIX54a: check badges right after the last answer is done.
      onQuizFinished?.();
      // T-SOUND1b: the star unlock is the one big win in a story, so play
      // the celebration earcon instead of a plain tap.
      playSound('celebration');
    } else {
      playSound(originalIndex === correctOriginal ? 'tap' : 'gentle-try-again');
    }
    void hapticTap();
    setPicked(originalIndex);
    if (isLast) {
      setStarSaved(true);
      setEarnedNow(true);
    }
  };

  // T-POLISH19: after an answer, the note and Next button can land behind the
  // phone tab bar. Keep Next above that bar, scrolling calmly unless the kid
  // asked for reduced motion.
  // T-POLISH27a: on the last answer keep the quiz end panel (with I read it!)
  // clear of the phone tab bar too.
  useEffect(() => {
    if (!answered) return;
    const frame = window.requestAnimationFrame(() => {
      const reduced = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      const target = isLast ? doneRef.current : nextRef.current;
      target?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: reduced ? 'auto' : 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [answered, isLast, questionIndex]);

  const nextQuestion = () => {
    playSound('tap');
    void hapticTap();
    setQuestionIndex((index) => Math.min(index + 1, total - 1));
    setPicked(null);
  };

  const tryAgain = () => {
    playSound('tap');
    void hapticTap();
    setOrders((current) =>
      questions.map((item, index) => {
        const previous =
          current[index] ?? item.choices.map((_, choiceIndex) => choiceIndex);
        return shuffleChoices(previous);
      }),
    );
    setQuestionIndex(0);
    setPicked(null);
    setEarnedNow(false);
  };

  return (
    <section
      className="reader__quiz"
      data-reader-quiz
      aria-labelledby="reader-quiz-title"
    >
      <div className="reader__quiz-head">
        <h3 className="reader__quiz-title" id="reader-quiz-title">
          {copy.explore.quizTitle}
        </h3>
        <p className="reader__quiz-progress" data-quiz-progress>
          {format(copy.explore.quizProgress, {
            current: questionIndex + 1,
            total,
          })}
        </p>
      </div>

      {starSaved && !earnedNow && (
        <p className="reader__quiz-saved" data-quiz-saved>
          <Star weight="fill" aria-hidden="true" focusable="false" />
          <span>{copy.explore.quizSaved}</span>
        </p>
      )}

      <p
        className="reader__quiz-question"
        id="reader-quiz-question"
        data-quiz-question
      >
        {question.prompt}
      </p>

      <div
        className="reader__quiz-choices"
        role="group"
        aria-labelledby="reader-quiz-question"
      >
        {order.map((originalIndex) => {
          const isCorrect = originalIndex === correctOriginal;
          const state = !answered
            ? 'idle'
            : isCorrect
              ? 'correct'
              : originalIndex === picked
                ? 'wrong'
                : 'idle';
          const faded = answered && !isCorrect && originalIndex !== picked;
          return (
            <button
              key={question.choices[originalIndex]}
              type="button"
              className="reader__quiz-choice"
              data-quiz-choice
              data-choice-state={state}
              data-choice-faded={faded ? 'true' : undefined}
              disabled={answered}
              onClick={() => choose(originalIndex)}
            >
              <span>{question.choices[originalIndex]}</span>
              {answered && isCorrect && (
                <CheckCircle weight="fill" aria-hidden="true" focusable="false" />
              )}
              {state === 'wrong' && (
                <span className="reader__quiz-pick" data-quiz-pick>
                  <CursorClick
                    weight="duotone"
                    aria-hidden="true"
                    focusable="false"
                  />
                  <span>{copy.explore.quizYourPick}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {answered && (
        <div
          className="reader__quiz-feedback"
          data-quiz-feedback
          role="status"
          aria-live="polite"
        >
          <p
            className="reader__quiz-result"
            data-quiz-result={pickedCorrect ? 'correct' : 'wrong'}
          >
            {pickedCorrect
              ? copy.explore.quizCorrect
              : format(copy.explore.quizWrong, { answer: correctText })}
          </p>
          <p className="reader__quiz-why">
            <strong>{copy.explore.quizWhy}</strong> {question.because}
          </p>
        </div>
      )}

      {answered && !isLast && (
        <button
          ref={nextRef}
          type="button"
          className="wb-btn wb-btn--gold reader__quiz-next"
          data-quiz-next
          onClick={nextQuestion}
        >
          <span>{copy.explore.quizNext}</span>
          <ArrowRight weight="bold" aria-hidden="true" focusable="false" />
        </button>
      )}

      {answered && isLast && (
        <div className="reader__quiz-done" data-quiz-done ref={doneRef}>
          <div className="reader__quiz-celebrate" data-quiz-celebrate>
            <div className="reader__quiz-celebrate-body">
              <p className="reader__quiz-earned" data-quiz-earned>
                <Star weight="fill" aria-hidden="true" focusable="false" />
                <span>{copy.explore.quizEarned}</span>
              </p>
            </div>
            {/* T-MASCOT1c: Rex celebrates only when the star just unlocked. */}
            {earnedNow && (
              <RexMascot pose="celebrating" className="rex--quiz" />
            )}
          </div>
          {/* T-POLISH27a: stamp the story right where the quiz ends, using the
              same gold button and handler as the one below the quiz. */}
          {!readDone && onReadIt && (
            <button
              type="button"
              className="wb-btn wb-btn--gold reader__read-it-btn reader__quiz-read-it"
              data-quiz-read-it
              onClick={onReadIt}
            >
              <CheckCircle
                className="reader__read-it-check"
                weight="bold"
                aria-hidden="true"
                focusable="false"
              />
              <span>{copy.explore.readItButton}</span>
            </button>
          )}
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__quiz-retry"
            data-quiz-retry
            onClick={tryAgain}
          >
            <ArrowClockwise weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.quizTryAgain}</span>
          </button>
        </div>
      )}
    </section>
  );
}

```

## File: `src/components/GuessSound.tsx`
```tsx
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { ArrowLeft, Check, SpeakerHigh, X } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import {
  createGuessPicker,
  GUESS_CHOICE_COUNT,
  nextGuessRound,
  type GuessPickerState,
  type GuessRound,
} from '../content/soundGame';
import { soundMediaSrc, type SoundCard } from '../content/sounds';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  getActiveSoundLabId,
  stopSoundLab,
  subscribeSoundLab,
  toggleSoundLab,
} from '../platform/soundLab';
import { Modal } from './Modal';

type GuessSoundProps = {
  sounds: SoundCard[];
  soundMuted: boolean;
  onClose: () => void;
};

type GameState = {
  picker: GuessPickerState;
  round: GuessRound | null;
  wrongIds: string[];
  solved: boolean;
  roundNumber: number;
};

type GameAction =
  | { type: 'pick'; id: string }
  | { type: 'next'; sounds: readonly SoundCard[] };

function startGame(sounds: readonly SoundCard[]): GameState {
  const draw = nextGuessRound(sounds, createGuessPicker());
  return {
    picker: draw?.next ?? createGuessPicker(),
    round: draw?.round ?? null,
    wrongIds: [],
    solved: false,
    roundNumber: 0,
  };
}

function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.type === 'pick') {
    if (
      !state.round ||
      state.solved ||
      state.wrongIds.includes(action.id)
    ) {
      return state;
    }
    if (state.round.answerId === action.id) {
      return { ...state, solved: true };
    }
    return { ...state, wrongIds: [...state.wrongIds, action.id] };
  }

  const draw = nextGuessRound(action.sounds, state.picker);
  if (!draw) return state;
  return {
    picker: draw.next,
    round: draw.round,
    wrongIds: [],
    solved: false,
    roundNumber: state.roundNumber + 1,
  };
}

/** Calm elapsed timer: counts up quietly and stops once the round is solved. */
function formatElapsed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * T7c: Guess the Sound. One mystery call plays, the kid picks from 3 photo
 * tiles, and a wrong pick only asks them to listen and try again. The calm
 * timer counts up with no limit, and every clip stops when the kid leaves.
 */
export function GuessSound({
  sounds,
  soundMuted,
  onClose,
}: GuessSoundProps) {
  const byId = useMemo(
    () => new Map(sounds.map((sound) => [sound.id, sound])),
    [sounds],
  );
  const [state, dispatch] = useReducer(gameReducer, sounds, startGame);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const roundStartRef = useRef(Date.now());
  const feedbackRef = useRef<HTMLDivElement>(null);
  const listenRef = useRef<HTMLButtonElement>(null);
  const activeId = useSyncExternalStore(
    subscribeSoundLab,
    getActiveSoundLabId,
    getActiveSoundLabId,
  );

  const round = state.round;
  const answer = round ? byId.get(round.answerId) ?? null : null;
  const choiceSounds = round
    ? round.choiceIds
        .map((id) => byId.get(id))
        .filter((sound): sound is SoundCard => Boolean(sound))
    : [];
  const isPlaying = Boolean(
    round && activeId === round.answerId && !soundMuted,
  );
  const hasFeedback = state.solved || state.wrongIds.length > 0;

  const startClip = useCallback(
    (id: string) => {
      const sound = byId.get(id);
      if (!sound) return;
      stopSoundLab();
      toggleSoundLab(sound.id, soundMediaSrc(sound.audio));
    },
    [byId],
  );

  const close = useCallback(() => {
    playSound('tap');
    onClose();
  }, [onClose]);

  // Play the new mystery call as each round opens, and stop it on solve,
  // mute, round change or leaving the screen.
  useEffect(() => {
    if (!round || soundMuted || state.solved) {
      stopSoundLab();
      return;
    }
    startClip(round.answerId);
    return () => stopSoundLab();
  }, [round, state.roundNumber, state.solved, soundMuted, startClip]);

  useEffect(() => () => stopSoundLab(), []);

  // The calm timer starts again on each new round and stops on a right pick.
  useEffect(() => {
    roundStartRef.current = Date.now();
    setElapsedSeconds(0);
  }, [state.roundNumber]);

  useEffect(() => {
    if (state.solved) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds(
        Math.floor((Date.now() - roundStartRef.current) / 1000),
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state.roundNumber, state.solved]);

  // Keep the next Listen button focused after advancing a round.
  useEffect(() => {
    if (state.roundNumber > 0) listenRef.current?.focus({ preventScroll: true });
  }, [state.roundNumber]);

  useEffect(() => {
    if (!hasFeedback) return;
    feedbackRef.current?.scrollIntoView({ block: 'nearest' });
  }, [hasFeedback, state.solved, state.wrongIds.length]);

  if (!round || !answer || choiceSounds.length < GUESS_CHOICE_COUNT) {
    return null;
  }

  const listen = () => {
    if (soundMuted) return;
    void hapticTap();
    startClip(round.answerId);
  };

  const pick = (sound: SoundCard) => {
    if (soundMuted || state.solved || state.wrongIds.includes(sound.id)) {
      return;
    }
    void hapticTap();
    if (sound.id === round.answerId) {
      playSound('favorite-on');
      stopSoundLab();
    } else {
      playSound('gentle-try-again');
    }
    dispatch({ type: 'pick', id: sound.id });
  };

  const nextRound = () => {
    playSound('tap');
    void hapticTap();
    dispatch({ type: 'next', sounds });
  };

  const spoken = state.solved
    ? format(copy.soundsGame.correct, { name: answer.name })
    : state.wrongIds.length > 0
      ? copy.soundsGame.wrong
      : '';

  return (
    <Modal
      variant="fullscreen"
      labelledBy="guess-sound-title"
      onClose={onClose}
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-guess-back
            onClick={close}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.soundsGame.back}</span>
          </button>
        </div>
      }
    >
      <div
        className="guess-sound"
        data-guess-sound
        data-guess-round={state.roundNumber}
        data-guess-solved={state.solved ? 'true' : 'false'}
      >
        <div className="guess-sound__head">
          <div className="guess-sound__heading">
            <h2
              className="overlay__title guess-sound__title"
              id="guess-sound-title"
            >
              {copy.soundsGame.title}
            </h2>
            <p className="guess-sound__intro">{copy.soundsGame.intro}</p>
          </div>
          <p className="guess-sound__timer" data-guess-timer>
            <span>{copy.soundsGame.timeLabel}</span>
            <span data-guess-time>{formatElapsed(elapsedSeconds)}</span>
          </p>
        </div>

        {soundMuted && (
          <p className="sound-lab__hint" data-guess-muted role="status">
            {copy.soundsGame.muted}
          </p>
        )}

        <div className="guess-sound__round">
          <div className="guess-sound__listen-wrap">
            <button
              ref={listenRef}
              type="button"
              className="wb-btn wb-btn--gold guess-sound__listen"
              data-guess-listen
              data-guess-playing={isPlaying ? 'true' : 'false'}
              disabled={soundMuted}
              aria-label={copy.soundsGame.listenLabel}
              onClick={listen}
            >
              <SpeakerHigh weight="fill" aria-hidden="true" focusable="false" />
              <span>{copy.soundsGame.listen}</span>
            </button>
            {isPlaying && (
              <span
                className="guess-sound__wave"
                data-guess-wave
                aria-hidden="true"
              />
            )}
          </div>

          <ul
            className="guess-sound__choices"
            aria-label={copy.soundsGame.choicesLabel}
          >
            {choiceSounds.map((sound) => {
              const isWrong = state.wrongIds.includes(sound.id);
              const isCorrect = state.solved && round.answerId === sound.id;
              return (
                <li key={sound.id}>
                  <button
                    type="button"
                    className="guess-choice"
                    data-guess-choice={sound.id}
                    data-guess-choice-state={
                      isCorrect ? 'correct' : isWrong ? 'wrong' : 'open'
                    }
                    aria-label={format(copy.soundsGame.pickLabel, {
                      name: sound.name,
                    })}
                    disabled={soundMuted || state.solved || isWrong}
                    onClick={() => pick(sound)}
                  >
                    <span className="guess-choice__media">
                      <img
                        className="guess-choice__photo"
                        src={soundMediaSrc(sound.photo)}
                        alt={sound.photoAlt}
                        width="800"
                        height="533"
                        loading="eager"
                        decoding="async"
                      />
                      {isCorrect && (
                        <span
                          className="guess-choice__mark guess-choice__mark--correct"
                          aria-hidden="true"
                        >
                          <Check weight="bold" focusable="false" />
                        </span>
                      )}
                      {isWrong && (
                        <span
                          className="guess-choice__mark guess-choice__mark--wrong"
                          aria-hidden="true"
                        >
                          <X weight="bold" focusable="false" />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <p
          className="sr-only"
          role="status"
          aria-live="polite"
          data-guess-announce
        >
          {spoken}
        </p>

        {hasFeedback && (
          <div
            className="guess-sound__feedback"
            data-guess-feedback
            ref={feedbackRef}
          >
            {state.solved ? (
              <>
                <p className="guess-sound__correct" data-guess-correct>
                  {format(copy.soundsGame.correct, { name: answer.name })}
                </p>
                <p className="guess-sound__fact">{answer.fact}</p>
                <button
                  type="button"
                  className="wb-btn wb-btn--gold guess-sound__next"
                  data-guess-next
                  onClick={nextRound}
                >
                  {copy.soundsGame.next}
                </button>
              </>
            ) : (
              <p className="guess-sound__wrong" data-guess-wrong>
                {copy.soundsGame.wrong}
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

```

## File: `src/components/Orrery.tsx`
```tsx
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import {
  ArrowLeft,
  Pause,
  Play,
} from '@phosphor-icons/react';
import {
  ORRERY_PLANETS,
  ORRERY_SPEEDS,
  nearestPlanet,
  orbitPosition,
  planetById,
  planetStyle,
  type OrreryKind,
  type OrreryPlanet,
  type OrrerySpeed,
} from '../content/orrery';
import '../styles/orrery.css';
import { storyPhotoSrc } from '../content/explore';
import { shelfColorStyle } from '../content/shelves';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';

type OrreryProps = {
  onClose: () => void;
};

/** Half of the 56px tap circle around each planet. */
const TAP_REACH = 28;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function kindLabel(kind: OrreryKind): string {
  if (kind === 'star') return copy.orrery.star;
  if (kind === 'dwarf') return copy.orrery.dwarf;
  return copy.orrery.planet;
}

/**
 * T15: the Solar System Orrery, loaded lazily from Explore so its planet
 * stories and photos stay out of the main bundle. Planets orbit the Sun on a
 * square stage; the Sun and the orbit rings never move. Tapping a planet marks it and opens its card
 * with a NASA photo, three stats and a story. Play/Pause and 1x/2x/3x speeds
 * are 56px targets, motion pauses when the tab is hidden, and the reader
 * follows reduced-motion by starting paused. Back closes the card first, then
 * leaves the orrery, through the shared overlay history stack.
 */
export function Orrery({ onClose }: OrreryProps) {
  const [playing, setPlaying] = useState(
    () => !document.hidden && !prefersReducedMotion(),
  );
  const [speed, setSpeed] = useState<OrrerySpeed>(1);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const planetRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const elapsedRef = useRef(0);

  const cardPlanet = cardId ? planetById(cardId) : undefined;

  const paint = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const size = Math.min(stage.clientWidth, stage.clientHeight);
    if (size <= 0) return;

    for (const planet of ORRERY_PLANETS) {
      const node = planetRefs.current[planet.id];
      if (!node) continue;
      const point = orbitPosition(planet, elapsedRef.current, size);
      node.style.transform = `translate(${Math.round(point.x)}px, ${Math.round(point.y)}px)`;
    }
    stage.dataset.orreryElapsed = elapsedRef.current.toFixed(3);
  }, []);

  // Put every planet in place before the first paint.
  useLayoutEffect(() => {
    paint();
  }, [paint]);

  useEffect(() => {
    if (!playing || cardId !== null) return;
    if (document.hidden) return;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      if (document.hidden) {
        setPlaying(false);
        return;
      }
      const delta = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      elapsedRef.current += delta * speed;
      paint();
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, speed, cardId, paint]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onResize = () => paint();
    window.addEventListener('resize', onResize);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize);
      observer.observe(stage);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [paint]);

  // Tap circles overlap near the Sun, so a finger tap opens the planet whose
  // center is nearest, not whichever button happens to be on top. Keyboard and
  // screen reader clicks (detail 0) already name the exact planet.
  const tapPlanet = (planet: OrreryPlanet, event: MouseEvent) => {
    if (event.detail === 0) return openPlanet(planet);
    const centers = ORRERY_PLANETS.flatMap(({ id }) => {
      const box = planetRefs.current[id]?.getBoundingClientRect();
      return box
        ? [{ id, x: box.x + box.width / 2, y: box.y + box.height / 2 }]
        : [];
    });
    const id = nearestPlanet(centers, event.clientX, event.clientY, TAP_REACH);
    openPlanet((id && planetById(id)) || planet);
  };

  const openPlanet = (planet: OrreryPlanet) => {
    playSound('tap');
    void hapticTap();
    setFocusedId(planet.id);
    setCardId(planet.id);
  };

  const closeCard = useCallback(() => {
    setCardId(null);
  }, []);

  const togglePlay = () => {
    playSound('tap');
    void hapticTap();
    setPlaying((current) => !current);
  };

  const pickSpeed = (step: OrrerySpeed) => {
    playSound('tap');
    void hapticTap();
    setSpeed(step);
  };

  const leaveOrrery = () => {
    playSound('tap');
    void hapticTap();
    onClose();
  };

  return (
    <>
      <Modal
        variant="fullscreen"
        labelledBy="orrery-title"
        onClose={onClose}
        barClassName="reader__bar"
        topBar={
          <div className="reader__nav">
            <button
              type="button"
              className="wb-btn wb-btn--ghost reader__back"
              data-orrery-back
              onClick={leaveOrrery}
            >
              <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
              <span>{copy.explore.readerBack}</span>
            </button>
          </div>
        }
      >
        <div className="orrery" data-orrery>
          <div className="story-column">
            <p
              className="overlay__eyebrow"
              style={shelfColorStyle('space')}
            >
              {copy.explore.categories.space}
            </p>
            <h2 className="overlay__title" id="orrery-title">
              {copy.orrery.title}
            </h2>
            <p className="overlay__body">{copy.orrery.intro}</p>
          </div>

          <div
            className="orrery__stage"
            ref={stageRef}
            data-orrery-stage
            data-orrery-playing={playing}
            data-orrery-speed={speed}
            data-orrery-focused={focusedId ?? 'sun'}
            role="group"
            aria-label={copy.orrery.stageLabel}
          >
            <div className="orrery__system">
              <svg
                className="orrery__orbits"
                viewBox="-200 -200 400 400"
                aria-hidden="true"
                focusable="false"
              >
                {ORRERY_PLANETS.filter((planet) => planet.orbit > 0).map(
                  (planet) => (
                    <circle
                      key={planet.id}
                      className="orrery__orbit"
                      cx="0"
                      cy="0"
                      r={200 * planet.orbit}
                    />
                  ),
                )}
              </svg>
              {ORRERY_PLANETS.map((planet) => (
                <button
                  key={planet.id}
                  type="button"
                  ref={(node) => {
                    planetRefs.current[planet.id] = node;
                  }}
                  className="orrery__planet"
                  data-orrery-planet={planet.id}
                  data-kind={planet.kind}
                  data-focused={focusedId === planet.id ? 'true' : undefined}
                  style={planetStyle(planet)}
                  aria-label={format(copy.orrery.planetAria, {
                    name: planet.name,
                  })}
                  onClick={(event) => tapPlanet(planet, event)}
                >
                  <span className="orrery__body" aria-hidden="true" />
                  {planet.ring && (
                    <span className="orrery__ring" aria-hidden="true" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div
            className="orrery__controls"
            role="group"
            aria-label={copy.orrery.controlsLabel}
          >
            <button
              type="button"
              className="wb-btn orrery__btn orrery__play"
              data-orrery-play
              aria-pressed={playing}
              onClick={togglePlay}
            >
              {playing ? (
                <Pause weight="fill" aria-hidden="true" focusable="false" />
              ) : (
                <Play weight="fill" aria-hidden="true" focusable="false" />
              )}
              <span>{playing ? copy.orrery.pause : copy.orrery.play}</span>
            </button>
            <div
              className="orrery__speeds"
              role="group"
              aria-label={copy.orrery.speedLabel}
            >
              {ORRERY_SPEEDS.map((step) => (
                <button
                  key={step}
                  type="button"
                  className="wb-btn wb-btn--ghost orrery__speed"
                  data-speed-step={step}
                  data-active={speed === step}
                  aria-pressed={speed === step}
                  aria-label={format(copy.orrery.speedAria, { step })}
                  onClick={() => pickSpeed(step)}
                >
                  {format(copy.orrery.speedText, { step })}
                </button>
              ))}
            </div>
          </div>

          <div className="orrery__names" role="group" aria-labelledby="orrery-names">
            <p className="story__facts-label" id="orrery-names">
              {copy.orrery.pickLabel}
            </p>
            {ORRERY_PLANETS.map((planet) => (
              <button
                key={planet.id}
                type="button"
                className="wb-btn wb-btn--ghost orrery__name"
                data-orrery-name={planet.id}
                style={planetStyle(planet)}
                onClick={() => openPlanet(planet)}
              >
                <span className="orrery__dot" aria-hidden="true" />
                {planet.name}
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {cardPlanet && (
        <Modal
          variant="fullscreen"
          labelledBy="orrery-planet-title"
          resetKey={cardPlanet.id}
          onClose={closeCard}
          barClassName="reader__bar"
          topBar={
            <div className="reader__nav">
              <button
                type="button"
                className="wb-btn wb-btn--ghost reader__back"
                data-orrery-card-back
                onClick={() => {
                  playSound('tap');
                  void hapticTap();
                  closeCard();
                }}
              >
                <ArrowLeft
                  weight="bold"
                  aria-hidden="true"
                  focusable="false"
                />
                <span>{copy.explore.readerBack}</span>
              </button>
            </div>
          }
        >
          <div
            className="reader orrery-card"
            data-orrery-card={cardPlanet.id}
          >
            <div className="reader__hero">
              <img
                className="reader__photo"
                src={storyPhotoSrc(cardPlanet.photo)}
                alt={cardPlanet.photoAlt}
                width="800"
                height="533"
                decoding="async"
                data-orrery-photo={cardPlanet.id}
              />
            </div>
            <p className="reader__photo-caption" aria-hidden="true">
              {cardPlanet.photoAlt}
            </p>
            <div className="story-column">
              <p
                className="overlay__eyebrow reader__eyebrow"
                data-orrery-kind={cardPlanet.kind}
                style={shelfColorStyle('space')}
              >
                {kindLabel(cardPlanet.kind)}
              </p>
              <h2
                className="overlay__title reader__title"
                id="orrery-planet-title"
              >
                {cardPlanet.name}
              </h2>
              <p className="reader__hook">{cardPlanet.hook}</p>
              <div className="reader__text">
                <p className="story__facts-label">{copy.orrery.statsLabel}</p>
                <ul className="story__facts">
                  <li className="story__fact" data-orrery-stat="size">
                    <strong>{copy.orrery.statSize}:</strong>{' '}
                    {cardPlanet.stats.size}
                  </li>
                  <li className="story__fact" data-orrery-stat="day">
                    <strong>{copy.orrery.statDay}:</strong>{' '}
                    {cardPlanet.stats.day}
                  </li>
                  <li className="story__fact" data-orrery-stat="year">
                    <strong>{copy.orrery.statYear}:</strong>{' '}
                    {cardPlanet.stats.year}
                  </li>
                </ul>
                <div
                  className="overlay__body reader__body reader__chunks orrery-card__story"
                  data-orrery-story
                >
                  {cardPlanet.story.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
                <p className="orrery-card__credit" data-orrery-credit>
                  {format(copy.explore.photoCredit, {
                    author: cardPlanet.photoAuthor,
                    license: cardPlanet.photoLicense,
                  })}
                </p>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

```

## File: `src/components/Modal.tsx`
```tsx
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBarTint } from '../hooks/barTint';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import {
  OverlayCloseButton,
  backdropDismissHandlers,
  createBackdropPressState,
} from './OverlayChrome';

export type ModalVariant = 'fullscreen' | 'dialog' | 'page';

type ModalProps = {
  variant?: ModalVariant;
  labelledBy: string;
  describedBy?: string;
  onClose: () => void;
  children: ReactNode;
  /** Controls placed on the left side of the pinned full-screen top bar. */
  topBar?: ReactNode;
  panelClassName?: string;
  barClassName?: string;
  /** Resets the body scroll and focuses the panel when this value changes. */
  resetKey?: string | number | boolean;
};

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

type OpenModal = {
  id: symbol;
  isPage: boolean;
  overlay: HTMLElement;
  panel: HTMLElement;
};

/** Counts open modals so the app shell stays inert until the last one closes. */
let openModalCount = 0;
let previousBodyOverflow = '';
/** Open modals oldest-to-newest so stacked overlays react one level at a time. */
let openModalStack: OpenModal[] = [];
const overlayListeners = new Set<() => void>();

/** True while a dimmed dialog or full-screen sheet covers the app shell. */
export function hasBlockingOverlay(): boolean {
  return openModalStack.some((modal) => !modal.isPage);
}

/** How many overlays are open right now (story, lightbox, dialog or sheet). */
export function openOverlayCount(): number {
  return openModalStack.length;
}

/** Subscribe to dialog stack changes (for delaying badge cards calmly). */
export function subscribeOverlayChange(listener: () => void): () => void {
  overlayListeners.add(listener);
  return () => {
    overlayListeners.delete(listener);
  };
}

function notifyOverlayChange(): void {
  for (const listener of overlayListeners) listener();
}

/**
 * Dimmed dialogs and full-screen sheets block the whole app shell as before.
 * A full-page story only makes the page content inert so the header controls
 * and the tab bar or rail stay live while the story is open (T-FIX20).
 */
function syncAppShellInert(): void {
  const hasBlocking = openModalStack.some((modal) => !modal.isPage);
  const hasPage = openModalStack.some((modal) => modal.isPage);
  const shell = document.querySelector<HTMLElement>('.app-shell');
  if (!shell) return;
  const content = shell.querySelector<HTMLElement>('main.content');

  if (hasBlocking) {
    shell.setAttribute('inert', '');
    content?.removeAttribute('inert');
    return;
  }
  shell.removeAttribute('inert');
  if (!content) return;
  if (hasPage) content.setAttribute('inert', '');
  else content.removeAttribute('inert');
}

/**
 * Only the topmost dialog may announce itself as modal. Covered panels are
 * hidden from the accessibility tree and made inert so TalkBack cannot land on
 * controls the kid cannot see or tap. Closing the top dialog restores the one
 * below before focus is handed back to it. A full-page story leaves the live
 * shell around it, so it never announces `aria-modal`.
 */
function syncModalAccessibility(): void {
  const topId = openModalStack[openModalStack.length - 1]?.id;
  for (const modal of openModalStack) {
    if (modal.id === topId) {
      modal.overlay.removeAttribute('inert');
      modal.overlay.removeAttribute('aria-hidden');
      if (modal.isPage) modal.panel.removeAttribute('aria-modal');
      else modal.panel.setAttribute('aria-modal', 'true');
    } else {
      modal.overlay.setAttribute('inert', '');
      modal.overlay.setAttribute('aria-hidden', 'true');
      modal.panel.removeAttribute('aria-modal');
    }
  }
}

/**
 * One shared accessible overlay for stories, the reader and Parents' Corner.
 * `fullscreen` fills the phone screen and shows a centered full-height sheet on
 * tablets, with a pinned non-scrolling top bar above a dedicated scrolling
 * body. `page` is the same layout without the dimmed backdrop, placed below
 * the header (and beside the rail on tablets) so stories read like a real page.
 * `dialog` stays a compact centered card for the parental gate.
 */
export function Modal({
  variant = 'dialog',
  labelledBy,
  describedBy,
  onClose,
  children,
  topBar,
  panelClassName,
  barClassName,
  resetKey,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const backdropPressRef = useRef(createBackdropPressState());
  const modalIdRef = useRef<symbol | null>(null);
  if (modalIdRef.current === null) modalIdRef.current = Symbol('modal');
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const tint = useBarTint();
  useOverlayHistory(true, onClose);

  useEffect(() => {
    openerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const panel = panelRef.current;
    const overlay = overlayRef.current;
    const body = bodyRef.current;
    if (body) body.scrollTop = 0;
    if (panel) panel.scrollTop = 0;

    const modalId = modalIdRef.current as symbol;
    const isPage = variant === 'page';
    if (panel && overlay) {
      openModalStack.push({ id: modalId, isPage, overlay, panel });
    }
    openModalCount += 1;
    if (openModalCount === 1) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    syncAppShellInert();
    syncModalAccessibility();
    notifyOverlayChange();
    if (panel) panel.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      // A stacked overlay (for example the photo lightbox over a story) owns
      // Escape and Tab until it closes, so one press never shuts two levels.
      const isTopModal =
        openModalStack[openModalStack.length - 1]?.id === modalIdRef.current;
      if (event.key === 'Escape') {
        if (isTopModal) onCloseRef.current();
        return;
      }
      if (!isTopModal) return;
      if (event.key !== 'Tab' || !panel) return;
      // A story page keeps the header and tabs live, so Tab may reach them.
      if (openModalStack[openModalStack.length - 1]?.isPage) return;

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((node) => node.offsetParent !== null);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || active === panel) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      openModalStack = openModalStack.filter(
        (modal) => modal.id !== modalIdRef.current,
      );
      openModalCount = Math.max(0, openModalCount - 1);
      syncAppShellInert();
      syncModalAccessibility();
      notifyOverlayChange();
      if (openModalCount === 0) {
        document.body.style.overflow = previousBodyOverflow;
        const opener = openerRef.current;
        // Explore and other screens restore their own scroll position; focusing
        // without preventScroll would yank the page back to the opener card.
        if (opener?.isConnected) opener.focus({ preventScroll: true });
      } else {
        // Another modal is still stacked below: hand focus back to its panel.
        openModalStack[openModalStack.length - 1]?.panel.focus({
          preventScroll: true,
        });
      }
    };
  }, []);

  useEffect(() => {
    if (resetKey === undefined) return;
    const panel = panelRef.current;
    const body = bodyRef.current;
    if (body) body.scrollTop = 0;
    if (panel) {
      panel.scrollTop = 0;
      panel.focus({ preventScroll: true });
    }
  }, [resetKey]);

  const isFullscreen = variant === 'fullscreen' || variant === 'page';
  const isPage = variant === 'page';
  const panelClass = [
    'overlay__panel',
    isFullscreen ? 'overlay__panel--fullscreen' : '',
    isPage ? 'overlay__panel--page' : '',
    panelClassName ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const barClass = ['modal__bar', barClassName].filter(Boolean).join(' ');
  const backdropHandlers = backdropDismissHandlers(
    backdropPressRef.current,
    onClose,
  );

  return createPortal(
    <div
      ref={overlayRef}
      className={`overlay${isFullscreen ? ' overlay--fullscreen' : ''}${
        isPage ? ' overlay--page' : ''
      }`}
      data-modal-variant={variant}
      {...backdropHandlers}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={panelClass}
        data-modal-variant={variant}
        role="dialog"
        aria-modal={isPage ? undefined : 'true'}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
      >
        {isFullscreen ? (
          <>
            <div className={barClass} data-modal-bar data-repaint={tint}>
              {topBar}
              {topBar ? null : <OverlayCloseButton onClose={onClose} />}
            </div>
            <div className="modal__body" data-modal-body ref={bodyRef}>
              {children}
            </div>
          </>
        ) : (
          <>
            <OverlayCloseButton onClose={onClose} />
            {children}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

```

## File: `src/components/TabBar.tsx`
```tsx
import { useBarTint } from '../hooks/barTint';
import { copy } from '../i18n';
import { VISIBLE_TAB_IDS, type TabId } from '../tabs';
import { TabIcon } from './TabIcon';

type TabBarProps = {
  activeTab: TabId;
  onChange: (tab: TabId) => void;
};

export function TabBar({ activeTab, onChange }: TabBarProps) {
  const tint = useBarTint();
  return (
    <nav
      className="tabbar"
      aria-label={copy.tabs.label}
      data-tab-count={VISIBLE_TAB_IDS.length}
      data-repaint={tint}
    >
      {VISIBLE_TAB_IDS.map((tabId) => {
        const tab = copy.tabs[tabId];
        const isActive = tabId === activeTab;
        return (
          <button
            key={tabId}
            type="button"
            className={`tabbar__button${isActive ? ' is-active' : ''}`}
            data-tab={tabId}
            aria-label={tab.label}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onChange(tabId)}
          >
            <TabIcon tab={tabId} active={isActive} />
            <span className="tabbar__label">{tab.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}

```

## File: `src/components/OverlayChrome.tsx`
```tsx
import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { X } from '@phosphor-icons/react';
import { copy } from '../i18n';

type BackdropPressState = {
  downOnBackdrop: boolean;
  upOnBackdrop: boolean;
};

type BackdropDismissHandlers = {
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onClick: (event: ReactMouseEvent<HTMLDivElement>) => void;
};

export function createBackdropPressState(): BackdropPressState {
  return { downOnBackdrop: false, upOnBackdrop: false };
}

/**
 * Closes a dialog only when both the pointer-down and the pointer-up landed on
 * the dimmed backdrop. A drag that starts or ends inside the panel never closes
 * a story, and Android WebView ghost-clicks after a panel tap cannot dismiss
 * the overlay underneath.
 */
export function backdropDismissHandlers(
  press: BackdropPressState,
  onClose: () => void,
): BackdropDismissHandlers {
  return {
    onPointerDown: (event) => {
      press.downOnBackdrop = event.target === event.currentTarget;
      press.upOnBackdrop = false;
    },
    onPointerUp: (event) => {
      press.upOnBackdrop = event.target === event.currentTarget;
    },
    onClick: (event) => {
      const cleanTap =
        press.downOnBackdrop &&
        press.upOnBackdrop &&
        event.target === event.currentTarget;
      press.downOnBackdrop = false;
      press.upOnBackdrop = false;
      if (cleanTap) onClose();
    },
  };
}

/**
 * 56px top-right X shared by every dialog. It lives inside the scrolling panel
 * and sticks to the top, so a kid can always leave a long story in one tap
 * without scrolling back up to the bottom button.
 */
export function OverlayCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      className="overlay__close"
      data-overlay-close
      aria-label={copy.app.closeOverlay}
      onClick={onClose}
    >
      <X weight="bold" aria-hidden="true" focusable="false" />
    </button>
  );
}

```

## File: `src/hooks/useOverlayHistory.ts`
```ts
import { useEffect, useLayoutEffect, useRef } from 'react';

const OVERLAY_KEY = 'wonderbookOverlay';
const EXIT_GUARD_KEY = 'wonderbookExitGuard';

/** How long a second root Back press still counts as the same double tap. */
const EXIT_HINT_MS = 2000;

/**
 * Module-level overlay bookkeeping shared by every overlay and the root guard.
 * Keeping it outside React avoids stale closures when two hooks react to the
 * same `popstate` event in the same tick. The stack is ordered oldest-to-newest
 * so nested overlays close one level per Back press.
 */
let overlayStack: string[] = [];
let exitGuardMounted = false;
let exitGuardEntryId = '';
/**
 * True while we walk history back over entries pushed by closed overlays.
 * Rather than trusting a counter to stay balanced, every programmatic pop
 * reconciles the top of history with the live overlay stack.
 */
let syncingHistory = false;
/** True for the duration of a `popstate` event caused by our own trim. */
let programmaticPopEvent = false;

function makeEntryId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function currentState(): Record<string, unknown> | null {
  return window.history.state as Record<string, unknown> | null;
}

function overlayEntryId(state: Record<string, unknown> | null): string | null {
  const id = state?.[OVERLAY_KEY];
  return typeof id === 'string' ? id : null;
}

function guardEntryId(state: Record<string, unknown> | null): string | null {
  const id = state?.[EXIT_GUARD_KEY];
  return typeof id === 'string' ? id : null;
}

function isStaleOverlayEntry(state: Record<string, unknown> | null): boolean {
  const id = overlayEntryId(state);
  return id !== null && !overlayStack.includes(id);
}

function pushOverlayEntry(id: string): void {
  window.history.pushState({ [OVERLAY_KEY]: id }, '');
}

function ensureGuardEntry(): void {
  if (!exitGuardMounted || !exitGuardEntryId) return;
  if (guardEntryId(currentState()) === exitGuardEntryId) return;
  window.history.pushState({ [EXIT_GUARD_KEY]: exitGuardEntryId }, '');
}

/**
 * Brings the browser history back in line after one of our own Back steps.
 *
 * Rapidly closing and reopening an overlay can leave a pending `history.back`
 * landing below the new overlay (or even truncating its freshly pushed entry).
 * We step back over stale closed-overlay entries, and otherwise rebuild only
 * the live overlay entries (plus the root guard) above where we landed.
 */
function reconcileHistoryAfterTrim(): void {
  const state = currentState();

  if (isStaleOverlayEntry(state)) {
    window.history.back();
    return;
  }

  const topId = overlayStack[overlayStack.length - 1];
  if (topId) {
    const currentOverlay = overlayEntryId(state);
    if (currentOverlay === topId) {
      syncingHistory = false;
      return;
    }

    const currentIndex =
      currentOverlay === null ? -1 : overlayStack.indexOf(currentOverlay);
    if (currentIndex === -1) {
      ensureGuardEntry();
      for (const id of overlayStack) pushOverlayEntry(id);
    } else {
      for (let i = currentIndex + 1; i < overlayStack.length; i += 1) {
        pushOverlayEntry(overlayStack[i]);
      }
    }
    syncingHistory = false;
    return;
  }

  // No overlays left: keep the exit guard on top so a later Back still only
  // asks once instead of dropping a kid out of the app.
  ensureGuardEntry();
  syncingHistory = false;
}

/**
 * Wires an overlay into browser/Android Back navigation.
 *
 * Opening pushes one history entry tagged with a unique overlay id, so a Back
 * press (hardware or browser) fires `popstate` and closes the overlay instead
 * of leaving the app. Closing through UI removes the pushed entry so history
 * stays balanced. Every modal, lightbox or sub-view must use this hook.
 */
export function useOverlayHistory(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const entryIdRef = useRef('');

  // Layout effects push and trim before paint, so a quick Back press right
  // after opening (or hopping between stories) sees the history entry.
  useLayoutEffect(() => {
    if (!isOpen) return;

    const entryId = makeEntryId(OVERLAY_KEY);
    entryIdRef.current = entryId;
    overlayStack.push(entryId);

    pushOverlayEntry(entryId);

    const handlePopState = () => {
      // Our own history trim can land below this overlay (for instance when a
      // new one opened while the programmatic Back was still in flight). Only
      // a real kid/grown-up Back press may dismiss an open overlay.
      if (programmaticPopEvent || syncingHistory) return;
      const state = currentState();
      // A programmatic Back from a child overlay landed on this overlay's own
      // history entry, so this overlay must stay open.
      if (overlayEntryId(state) === entryId) return;
      // Only the topmost overlay reacts to a single Back press.
      if (overlayStack[overlayStack.length - 1] !== entryId) return;
      // Browser/Android Back moved off the entry we pushed: dismiss this overlay.
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      overlayStack = overlayStack.filter((id) => id !== entryId);
      const state = currentState();
      // Closed from UI (not via Back): drop the entry we pushed. One trim is
      // enough even for overlapping close/open calls; reconciliation repairs
      // any entries that landed out of order once the traversal completes.
      if (overlayEntryId(state) === entryId && !syncingHistory) {
        syncingHistory = true;
        window.history.back();
      }
    };
  }, [isOpen]);
}

export type BackExitHandlers = {
  /** First root Back press: stay in the app and show a short hint. */
  onFirstBack: () => void;
  /** Second root Back press inside the window: let the app leave. */
  onExit: () => void;
};

/**
 * Double-tap-to-exit guard for the app root (T2).
 *
 * With no overlay open, Android/Browser Back would leave WonderBook. This hook
 * keeps one guard history entry so the first Back press only shows a hint, and
 * a second press within `EXIT_HINT_MS` is allowed through (on Android it asks
 * the native shell to exit). It reuses an existing guard entry after a reload
 * so cold starts never stack duplicates, and it ignores Back presses that
 * close an overlay.
 */
export function useBackExitGuard(
  enabled: boolean,
  handlers: BackExitHandlers,
): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const lastBackAtRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const { history } = window;
    const existing = currentState();
    const reusedId = guardEntryId(existing) ?? '';
    const entryId = reusedId || makeEntryId(EXIT_GUARD_KEY);

    if (!reusedId) {
      history.pushState({ [EXIT_GUARD_KEY]: entryId }, '');
    }

    exitGuardMounted = true;
    exitGuardEntryId = entryId;

    const handlePopState = () => {
      if (syncingHistory) {
        // This pop belongs to our own overlay-close trim: never show the exit
        // hint for it, and let the reconciler restore the right top entry.
        programmaticPopEvent = true;
        queueMicrotask(() => {
          programmaticPopEvent = false;
        });
        reconcileHistoryAfterTrim();
        return;
      }

      const state = currentState();
      // Landed on a guard entry: an overlay just closed, so stay quiet.
      if (guardEntryId(state) !== null) return;
      // An overlay is still open and owns this Back press.
      if (overlayStack.length > 0) return;

      const now = Date.now();
      const isSecondTap = now - lastBackAtRef.current <= EXIT_HINT_MS;
      lastBackAtRef.current = isSecondTap ? 0 : now;

      if (!isSecondTap) {
        // Hold the app open and re-arm the guard for the next press.
        history.pushState({ [EXIT_GUARD_KEY]: entryId }, '');
        handlersRef.current.onFirstBack();
        return;
      }

      handlersRef.current.onExit();
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      exitGuardMounted = false;
      exitGuardEntryId = '';
      syncingHistory = false;
      const state = currentState();
      // Only our own guard entry is dropped; anything below it is real history.
      if (guardEntryId(state) === entryId) {
        history.back();
      }
    };
  }, [enabled]);
}

```

## File: `src/i18n/en.json`
```json
{
  "app": {
    "name": "WonderBook",
    "skipToContent": "Skip to the main part",
    "backHint": "Press Back again to leave",
    "closeOverlay": "Close"
  },
  "themes": {
    "pick": "Pick a look",
    "storybook": "Day",
    "space": "Space"
  },
  "readers": {
    "defaultName": "Reader {number}",
    "change": "Reader: {name}. Change reader",
    "title": "Who is reading?",
    "readingNow": "Reading now",
    "switchFailed": "That did not work. Try again.",
    "sectionTitle": "Readers",
    "sectionBody": "Add up to four readers. Each one keeps their own reading level, progress and drawings.",
    "addButton": "Add reader",
    "maxReached": "4 readers is the most.",
    "edit": "Edit",
    "delete": "Delete",
    "editNamed": "Edit {name}",
    "deleteNamed": "Delete {name}",
    "addTitle": "Add reader",
    "editTitle": "Edit reader",
    "nameLabel": "Nickname",
    "nameHint": "A nickname is best. It stays on this device.",
    "pictureLabel": "Picture",
    "pictures": {
      "paw": "Paw",
      "rocket": "Rocket",
      "fish": "Fish",
      "butterfly": "Butterfly",
      "leaf": "Leaf",
      "planet": "Planet",
      "bird": "Bird",
      "bug": "Bug"
    },
    "taken": "Taken",
    "saveButton": "Save reader",
    "cancelButton": "Cancel",
    "saveError": "Could not save the reader right now.",
    "deletePrompt": "Delete {name}?",
    "deleteIntro": "This deletes all of this reader's saved work:",
    "deleteItems": [
      "Finished stories",
      "Stars",
      "Badges",
      "Hearts",
      "Drawings",
      "Fact cards",
      "Reading log"
    ],
    "deleteWarning": "This cannot be undone.",
    "deleteConfirm": "Yes, delete reader",
    "deleteError": "Could not delete the reader right now.",
    "deleteBlocked": "Reading now. Change reader first to delete.",
    "settingsFor": "These settings are for {name}.",
    "logTitle": "Daily Reading Log: {name}",
    "resetBodyMany": "Delete all readers and all saved stories, favorites, drawings, fact cards and grown-up settings from this device.",
    "resetConfirmMany": "Delete all readers and all saved data on this device? This cannot be undone."
  },
  "sound": {
    "label": "Sound"
  },
  "soundsLab": {
    "play": "Play",
    "stop": "Stop",
    "playLabel": "Play {name} sound",
    "stopLabel": "Stop {name} sound",
    "loading": "Loading sounds...",
    "error": "The sounds could not be loaded right now.",
    "retry": "Try again",
    "muted": "Sound is off. Tap the Sound button at the top to hear sounds.",
    "habitats": {
      "Ocean": "Ocean",
      "Jungle": "Jungle",
      "Savanna": "Savanna",
      "Woodland": "Woodland"
    }
  },
  "soundsGame": {
    "title": "Guess the Sound",
    "start": "Play",
    "blurb": "Listen. Pick what made it.",
    "intro": "Listen to the sound. Then pick what made it.",
    "choicesLabel": "Pick what made it",
    "pickLabel": "Pick {name}",
    "listen": "Listen",
    "listenLabel": "Listen to the sound",
    "timeLabel": "Time",
    "wrong": "Not that one. Listen again and try.",
    "correct": "Yes! It is this one: {name}.",
    "next": "Next sound",
    "back": "Back",
    "muted": "Sound is off."
  },
  "error": {
    "appMessage": "Oops, something went wrong.",
    "appAction": "Back to Explore",
    "storyMessage": "This story could not open.",
    "partMessage": "This part did not open.",
    "partAction": "Try again"
  },
  "setup": {
    "eyebrow": "Grown-ups' setup",
    "title": "Welcome to WonderBook",
    "subtitle": "Choose a starting reading level, text size and sound. You can change them any time in Parents' Corner, and set a daily reading limit there.",
    "levelsLabel": "Reading level",
    "textSizeLabel": "Text size",
    "soundLabel": "Sound effects",
    "pinLabel": "Parent PIN",
    "pinHint": "Keeps kids out of Parents' Corner. You can skip this.",
    "pinAdd": "Add a parent PIN (you can skip this)",
    "pinClose": "Close PIN fields",
    "pinNewLabel": "4-digit PIN",
    "pinIncomplete": "Type 4 digits in both boxes.",
    "sounds": {
      "on": "On",
      "off": "Off"
    },
    "textSizes": {
      "regular": "Regular",
      "large": "Large",
      "xlarge": "Extra large"
    },
    "levels": {
      "explorer": {
        "label": "Explorer",
        "age": "Ages 6–8",
        "note": "Short sentences and bigger text for new readers."
      },
      "scholar": {
        "label": "Scholar",
        "age": "Ages 9–12",
        "note": "Longer stories and richer words for confident readers."
      }
    },
    "trust": "Works fully offline. No ads, no accounts, no tracking. Everything stays on this device.",
    "cta": "Hand to Kid"
  },
  "tabs": {
    "label": "Main sections",
    "explore": {
      "label": "Explore",
      "shortLabel": "Explore",
      "title": "Explore",
      "kicker": "Field Guide",
      "blurb": "Pick a shelf. Read real stories about animals, space, history and dinosaurs.",
      "chips": ["Search every story", "Save favorites", "Quick facts"],
      "card": {
        "badge": "Fresh stories on the way",
        "note": "New photos and true tales are being packed for this shelf. Come back soon!"
      }
    },
    "sounds": {
      "label": "Sound Lab",
      "shortLabel": "Sound Lab",
      "title": "Wild Sound Lab",
      "kicker": "Sound Room",
      "blurb": "Tap a card to hear a real sound. Tap it again to stop.",
      "chips": ["Ocean", "Jungle", "Savanna", "Woodland"],
      "card": {
        "badge": "Real sounds",
        "note": "Tap a card to hear a real sound."
      }
    },
    "top10": {
      "label": "Top 10",
      "shortLabel": "Top 10",
      "title": "Top 10",
      "kicker": "Top Lists",
      "blurb": "Pick a list and see 10 things from our stories."
    },
    "notebook": {
      "label": "Field Notebook",
      "shortLabel": "Notebook",
      "title": "Field Notebook",
      "kicker": "Draw and Save",
      "blurb": "Draw what you see.",
      "chips": ["Draw", "Fact cards", "My saves"],
      "card": {
        "badge": "New pages coming",
        "note": "Colors, fact cards and stamps are on the way."
      }
    }
  },
  "top10": {
    "listsLabel": "Pick a list",
    "loading": "Loading the Top 10...",
    "error": "The Top 10 could not open right now.",
    "empty": "No lists to show yet.",
    "retry": "Try again"
  },
  "explore": {
    "searchLabel": "Search stories",
    "searchPlaceholder": "Search",
    "clearSearch": "Clear search",
    "categoriesLabel": "Pick a subject",
    "allSubjects": "All",
    "shelfReadProgress": "{current} of {total}",
    "shelfStories": "{total} stories",
    "shelfStory": "1 story",
    "favorites": "My favorites",
    "surpriseMe": "Surprise me",
    "pickedForYou": "Picked for you",
    "trail": {
      "reasons": {
        "liked": "Because you liked {title}",
        "read": "Because you read {title}",
        "likeStory": "More like {title}",
        "shelfReason": {
          "animals": "More animals",
          "space": "More space",
          "history": "More history",
          "dinosaurs": "More dinosaurs",
          "body": "More about your body",
          "earth": "More about the Earth",
          "machines": "More about how it works",
          "world": "More about kids around the world"
        },
        "goesWell": "Goes well with this story"
      }
    },
    "favoritesEmpty": "Tap a heart to save a story here.",
    "noResults": "Nothing found. Try one of these:",
    "noShelfMatches": "No \"{query}\" stories in {shelf}.",
    "noFavoriteMatches": "None of your favorites match \"{query}\".",
    "searchAllStories": "Search all stories",
    "results": "{count} stories",
    "resultOne": "1 story",
    "showMore": "Show more",
    "openStory": "Read story",
    "readStamp": "Read",
    "readStampSpoken": ", read",
    "saveFavorite": "Save {title} to favorites",
    "removeFavorite": "Remove {title} from favorites",
    "factsLabel": "Quick facts",
    "wordToKnow": "Word to know",
    "mysteryLabel": "Still a mystery!",
    "weirdLabel": "Weird but true!",
    "readItButton": "I read it!",
    "readItDone": "You read it!",
    "readItStamp": "You got the {title} stamp!",
    "factCardButton": "Make a fact card",
    "factCardTitle": "Make a fact card",
    "factCardIntro": "Pick a fact or write your own.",
    "factCardPickFact": "Pick a fun fact",
    "factCardOwnFact": "Or write your own",
    "factCardCharsLeft": "{count} left",
    "factCardPhotoLabel": "Story photo",
    "factCardUsePhoto": "Use the story photo",
    "factCardSave": "Save card",
    "factCardSaved": "Card saved. Find it in My saves.",
    "factCardPlaceholders": {
      "animals": {
        "name": "Snow leopard",
        "habitat": "High mountains",
        "fact": "It can leap far across the rocks."
      },
      "space": {
        "name": "Halley's Comet",
        "habitat": "Far out in space",
        "fact": "Its tail points away from the Sun."
      },
      "history": {
        "name": "The Great Pyramid",
        "habitat": "Egypt",
        "fact": "It was built from millions of stone blocks."
      },
      "dinosaurs": {
        "name": "Stegosaurus",
        "habitat": "Old forests",
        "fact": "It had big bony plates on its back."
      },
      "body": {
        "name": "Human heart",
        "habitat": "Inside your chest",
        "fact": "It pumps blood all around your body."
      },
      "earth": {
        "name": "Mount Everest",
        "habitat": "High mountains",
        "fact": "It is the tallest mountain above sea level."
      },
      "machines": {
        "name": "Wind turbine",
        "habitat": "Open fields",
        "fact": "Wind spins its blades to make power."
      },
      "world": {
        "name": "Kids in Japan",
        "habitat": "Japan",
        "fact": "Many kids eat lunch with their class."
      }
    },
    "tryScholar": "Read the longer story",
    "readShorter": "Read the shorter story",
    "keepExploring": "Keep exploring",
    "readerClose": "Back to stories",
    "readerBack": "Back",
    "openPhoto": "Zoom photo: {title}",
    "photoZoomToggle": "Zoom photo",
    "photoZoomHint": "Tap twice or pinch to zoom.",
    "photoCredit": "Photo: {author} ({license})",
    "morePhotos": "More photos",
    "photoPrevious": "Previous photo",
    "photoNext": "Next photo",
    "photoCount": "{current} of {total}",
    "readerTextLabel": "Text size",
    "readerTextSmaller": "Smaller text",
    "readerTextLarger": "Bigger text",
    "readerTextStep": "Size {step} of {total}",
    "readAloudPlay": "Read to me",
    "readAloudPause": "Pause",
    "readAloudResume": "Keep reading",
    "readAloudSoundOff": "Sound is off. Tap the Sound button at the top to turn it on.",
    "readAloudFailed": "The voice is not working right now.",
    "readAloudFinished": "Now you read it!",
    "readAloudGoTop": "Go to the top",
    "readPart": "Read this part:",
    "quizTitle": "Quick quiz",
    "quizProgress": "{current} of {total}",
    "quizCorrect": "Right!",
    "quizWrong": "Nice try! It is {answer}.",
    "quizYourPick": "Your pick",
    "quizWhy": "Why:",
    "quizNext": "Next",
    "quizTryAgain": "Play again",
    "quizEarned": "You earned a star!",
    "quizSaved": "Star earned!",
    "categories": {
      "animals": "Animals",
      "space": "Space",
      "history": "History",
      "dinosaurs": "Dinosaurs",
      "body": "My Body",
      "earth": "Wild Earth",
      "machines": "How It Works",
      "world": "Kids Around the World"
    }
  },
  "orrery": {
    "title": "Solar System",
    "entryLine": "Watch the planets orbit the Sun. Tap one to see its photo and story.",
    "open": "Watch them move",
    "intro": "Tap a planet to see its photo and story. Use Play and speed to watch them move.",
    "stageLabel": "Planets moving around the Sun",
    "controlsLabel": "Planet controls",
    "play": "Play",
    "pause": "Pause",
    "speedLabel": "Speed",
    "speedAria": "Speed {step}",
    "speedText": "{step}x",
    "pickLabel": "Pick by name",
    "planetAria": "See {name}",
    "star": "Star",
    "planet": "Planet",
    "dwarf": "Dwarf planet",
    "statsLabel": "Quick facts",
    "statSize": "Size",
    "statDay": "One day",
    "statYear": "One year"
  },
  "levels": {
    "titles": [
      "Curious Cub",
      "Trail Finder",
      "Fact Hunter",
      "Nature Detective",
      "Map Maker",
      "Star Gazer",
      "Wise Owl",
      "Expedition Leader",
      "Grand Discoverer",
      "WonderBook Legend"
    ],
    "card": {
      "eyebrow": "Your level",
      "levelLabel": "Level {level}",
      "progressLabel": "Level {level} progress",
      "storiesToNext": "{count} more stories to Level {level}",
      "storiesToNextOne": "1 more story to Level {level}",
      "moreWays": "Win quiz stars and read longer stories to level up.",
      "finished": "You finished every story, quiz and longer read!",
      "maxLevel": "You reached Level {level}!"
    },
    "celebration": {
      "eyebrow": "New level",
      "title": "Level {level}!",
      "praise": "You are a {title} now."
    }
  },
  "progress": {
    "moreToGo": "{count} more {unit} to go",
    "nextUp": "Next: {title}. {message}.",
    "allDone": "Every badge earned. Great exploring!",
    "celebration": {
      "eyebrow": "New badge",
      "dismiss": "Got it"
    },
    "shelfBadges": {
      "tenHint": "Read 10 {shelf} stories",
      "tenPraise": "You read 10 {shelf} stories!",
      "allHint": "Read every {shelf} story",
      "allPraise": "You read every {shelf} story!"
    },
    "badges": {
      "first-story": {
        "title": "First Story",
        "hint": "Read your first story",
        "praise": "You read your first story!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-5": {
        "title": "Five Stories",
        "hint": "Read 5 stories",
        "praise": "You read 5 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-10": {
        "title": "Ten Stories",
        "hint": "Read 10 stories",
        "praise": "You read 10 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-25": {
        "title": "Story Explorer",
        "hint": "Read 25 stories",
        "praise": "You read 25 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-50": {
        "title": "Story Master",
        "hint": "Read 50 stories",
        "praise": "You read 50 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-100": {
        "title": "Hundred Stories",
        "hint": "Read 100 stories",
        "praise": "You read 100 stories!",
        "unitOne": "story",
        "unitMany": "stories"
      },
      "stories-250": {
        "title": "Story Legend",
        "hint": "Read 250 stories",
        "praise": "You read 250 stories!",
        "unitOne": "story",
        "unitMany": 
... [truncated]
```
