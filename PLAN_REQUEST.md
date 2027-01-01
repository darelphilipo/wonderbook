# PLAN REQUEST — T-FIX68

> **Why Autopilot Paused:** Touches 6 core source files (App.tsx, soundLab.ts, soundLabName.ts, ReaderSizeControl.tsx, useStorySpeech.ts, ArticleReader.tsx), which exceeds the Complexity Gate limit of 5 core files.
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook: Architecture & Context

## Product Lock
- **Target:** ages 6 to 12 (Play Families), phone and tablet. Store: `Ad-Free Offline Kids Encyclopedia`.
- **4 tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook, plus Parents' Corner behind the lock.
- **Money:** free today, `SupportCard`, before it `RateCard` once (Android); `store.ts` rules, `purchases.ts` Play adapter; extras may be paid.
- **Copy/media:** US kid English, no em dashes; CC0/PD/CC BY/CC BY-SA only.

## Look & Parts
- **Read:** `DESIGN_SYSTEM.md` (look, type, Back, tablet rules) and `design/redesign/PLAN.md` (moves, sounds).
- **Upright tablet (>=900px):** Explore, story, Top 10 use a wide top photo; rest scrolls below.
- **Explore tablet (>=900px sideways):** sticky tall photo left; right shelf has 3 actions, 2-across tiles, picks; shelf pages 3 across.
- **Looks:** Day (`storybook`) and Space in `content/themes.ts`; tokens only from `styles/tokens.css`.
- **Tokens:** `--font-head`, `--radius-md/lg/pill`, `--tap` 56px, `--press*`, `--move-fast`, `--wb-safe-*`.
- **Shared parts:** `StoryCard`, `StoryGrid`, `SearchResults`, `StoryTools`, `StoryFacts`, `RingPhoto`, `TrophiesButton`, `FavoriteButton`, `ExploreRows`, `ShelfTiles`, `SurpriseCard`, `Modal`, `LevelPage`, `PhoneTopStrip`, `TurnSoundOnButton`, `StoryReaderOverlay`, `useStoryReader`, `ReadingWeekChart`, `ParentsRow`, `ParentsRowPage`, `SupportCard`, `.wb-btn`, `.wb-medallion`, `.shelf-scroll-wrap`.
- **Shelf photos:** each shelf names a real `photoStory` (`scripts/test-shelves.mjs`).
- **Sizes:** phone below 900px (`usePhoneLayout`), side bar from 900px. Check 390, 360 XL, 750x1130, 1024.
- **Bars:** `useBarRepaint`/`useBarTint` stop blank bars; fixed, `[data-repaint]`.
- **Clock icons:** `systemBars.ts` reads top-left color; `page` modals cover.
- **CSS from `main.tsx`:** one file per screen or feature (shell, setup, explore, reader, notebook, trophies, parents, etc.).
- **Tests:** one file per subject; `e2e/helpers.ts` finds buttons/places; run `affected-tests.mjs`; reader-switch reload tests use `test.slow()`.

## Tech Stack & Gates
- **Web:** Vite 7, React 19, TS (`base: './'`, no StrictMode), Phosphor icons. Body font Atkinson with a plain 0.
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics, app, tts, native-purchases 8.11.2 (dynamic). BILLING permission, no `AD_ID`, backup off.
- **Build gates:** content, script tests, tokens, madge, jscpd <1%, size limits.
- **Every screen, 8 sizes:** `scripts/app-screens.mjs`, used by `all-layouts.spec.ts` and emulator pictures. `TURNING` turns tablets.
- **Checks:** smoke each run; full + APK every 5; Lighthouse >=90; `saved-data.json` opens old saves.

## Saved Data (never wiped)
- **One door:** `storage/localStore.ts`, plain keys `wonderbook.<name>.v1`, per reader (`profiles.ts`, 4 max), SQLite copy.
- **Preferences:** `preferences` `{ readingLevel, textSize, setupComplete, theme }`, `reader` `{ scaleIndex }`, `sound`, `voice`.
- **Progress:** `favorites`, `stars`, `read`, `scholar`, `level`, `badges`, `days`, `readinglog`, `screentime`, `today`, `surprise`.
- **Grown-ups:** `gate` (tries, rest), `pin` (salted SHA-256; broken means the sum).
- **Notebook:** drawings in IndexedDB (max 200), `cards` (max 300); full says so, nothing is trimmed.

## Screens
- **Back:** `useOverlayHistory` and `Modal` close one layer per Back, keep focus inside and make the page behind inert.
- **Celebrations:** Badge and level cards fire confetti once per id; a Notebook stroke, fill or stamp dismisses an open card first.
- **Errors:** `ErrorBoundary` for app, story, part and sheet; `lazyPart` + `warm()` for late screens.
- **Explore (`ExploreShelf`, `SearchPage`, `useExploreList`):** `view` is `home`, `shelf` or `search`; 24 cards + Show more on shelf/search; 8 shelves (hidden below 10 stories).
- **Picks (`recommend.ts`):** Picked for you needs a read or heart; Surprise me takes unread first; reasons true.
- **Search:** lazy index; 1 typo from 4 letters; title start then shelf; tall rows with matched sentence; empty shows 8 topic chips.
- **Story (`ArticleReader`, `ReaderBody`, `useStorySpeech`):** two levels, `photoFocus`, `I read it!`, stamp, 3 next cards; phone body ends above bar; 900px+ fixed left photo/title pane, right sheet scrolls, zoom clears nav, turn keeps place.
- **Read Aloud (`readAloud.ts`):** offline voices only, highlights the sentence; hidden by Read Myself Only.
- **Quiz:** yellow card opens shelf-dark page (top bars, photo ring, rising sheet); keeps place; 3 questions, star, `I read it!`, `Play again`; phone answer hides ring so star/answers stay whole.
- **Photos (`PhotoLightbox`):** tap zoom, swipe, 56px arrows, credit.
- **Sound Lab:** lazy; orange player (ring, waves, Play/Stop, fact, Read story); 4 habitats + shelf groups; Guess the Sound dark card, 3 fair choices, no repeats.
- **Sounds:** 24 clips; Back plays `back`; Solar System plays `space-open`/`planet` (stops on close/mute); wins play over voice/Sound Lab at 0.35.
- **Top 10:** lazy, 9 lists; phone rank 1 hero + sheet rows 2 to 10; tablet tall rank 1 photo left, lists + rows 2 to 10 scroll right.
- **Notebook:** strokes replay; `notebookCanvas`, `floodFill`; page shape keeps pixels; stamps, cards, My saves.
- **My Trophies:** `MyTrophies` loads progress; `LevelCard` (`{name}'s trophies` with nickname), `TrophyLooks`, `TrophyBadges`, stamps, Days Old; levels in `levels.ts` never go down.
- **Parents' Corner:** `ParentSetup` first (age tile, optional nickname, closed `More choices`; `Hand to Kid` hand-over card saves on `Start exploring`), then PIN or sum gate; lazy readers/voice/credits preload; log, timer, reset, privacy; `SupportCard` after 10 stories shows nickname/`Your child`, stories, drawings.
- **Timer:** `useReadingTime` counts only with a story open; `TimeUp` Back closes.

## Content
- **198 stories, 8 shelves + Solar System:** `index.json` for cards/search; one file per story via `storyLoader`.
- **Photos:** main + 0 to 2 extras, 400x267 thumbs (`make-thumbs.mjs`), credits in `attribution.json`.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-FIX68 (Audio Leaks Over Overlays, `Aa` Popover Double-Tap Race, & Read Aloud During Quiz):** Fix three state/audio/overlay UX bugs across Sound Lab and the Story Reader. **Required file changes:** (1) **Sound Lab audio & spoken-name leak (`src/App.tsx`, `src/platform/soundLab.ts`, `src/platform/soundLabName.ts`):** Call `stopSoundLab()` inside `openTrophies` (`App.tsx:376`), `openParents` (`App.tsx:362`), and `openReaders` (`App.tsx:368`) so Sound Lab stops whenever an overlay opens over it. In `src/platform/soundLab.ts`, add a lightweight `onStopSoundLab(listener)` hook invoked inside `stopSoundLab()`, and register `clearPendingName(true)` from `src/platform/soundLabName.ts`—this guarantees any call to `stopSoundLab()` (including mute, tab switch, overlay open, and `ReaderSwitcher.tsx:112`) also cancels a spoken animal name and its 3-second fallback timer while keeping `soundLabName.ts` out of the main JS bundle. (2) **`Aa` text-size popover outside-tap double-action & history race (`src/components/ReaderSizeControl.tsx:33-45`):** Replace the bare `document` `pointerdown` close with a transparent dismiss backdrop (or absorb the outside-tap click when dismissing `Aa`) so tapping `← Back`, `Quick Quiz`, `Make a fact card`, or a photo while `Aa` is open only closes `Aa` first instead of firing both `window.history.back()` and the button underneath in one tap. Keep Escape and hardware Back behavior intact (`T-FIX25`). (3) **Read Aloud talking over Quick Quiz (`src/hooks/useStorySpeech.ts:115-119`, `src/components/ArticleReader.tsx`):** Pass `quizOpen` into `useStorySpeech` and stop Read Aloud when `quizOpen` becomes `true` (matching the existing `factCardOpen` effect), while leaving photo lightbox behavior unchanged. (4) **Tests (`e2e/sound-lab.spec.ts`, `e2e/story.spec.ts`, `e2e/read-aloud.spec.ts`, phone + tablet):** Verify that (a) opening My Trophies or Parents' Corner from Sound Lab immediately stops active sound playback and any pending spoken animal name; (b) tapping `← Back` or `Quick Quiz` while the `Aa` popover is open closes only `Aa` and keeps the story open with clean Back history; and (c) opening Quick Quiz while Read Aloud is playing stops the narration.


## Waiting for a Story Check (Do Not Pick)
> The owner moves the next one to `## Queue` after the stories before it are checked, with no blank line under that heading.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T16 [research]:** Build **World Explorer Map** (100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file. Before this is queued the owner decides if the map is free or a paid extra. If paid, it is one `extra` product in `src/content/store.ts`, kids see no trace of it until it is bought, and `Restore purchases` appears in Parents' Corner in the same run.

## Done

- [x] **T-FIX67 (Stop Celebration Popup & Confetti Re-Firing):** Drawing dismisses an open Notebook card first; confetti plays once per card; fill and stamp taps dismiss too; tests pass.
- [x] **T-LAYOUT (Fix What the App Pictures Show):** Cleared saved stars/badges between picture screens; large-tablet starred quiz measured fine, test added.
- [x] **T-REVIEW12 (Words, Promises and Help for All):** Report in `.autopilot/review/T-REVIEW12.md`.
- [x] **T-REVIEW11 (Every Screen in Every Size):** Report in `.autopilot/review/T-REVIEW11.md`.
- [x] **T-REVIEW10 (The Android App):** Report in `.autopilot/review/T-REVIEW10.md`.
- [x] **T-REVIEW9 (Parents' Corner):** Report in `.autopilot/review/T-REVIEW9.md`.
- [x] **T-REVIEW8 (Readers and Saved Data):** Report in `.autopilot/review/T-REVIEW8.md`.
- [x] **T-REVIEW7 (Field Notebook):** Report in `.autopilot/review/T-REVIEW7.md`.
- [x] **T-CLEANUP:** Merged progress, quiz, recommend, trophies and days-old specs into `e2e/explore.spec.ts` (12 to 7 spec files); explore spec 157 pass on phone + tablet.

## Manual Play Console Checklist (Owner Only — Do Not Pick in Autopilot)
- [x] **P-CONTENT (Automated):** No manual review. Every 10 new stories get their own review run in T14a-4 that checks them against their source, and `npm run build` runs the validator and fact check on every run.
- [x] **P-QA1 (After T-POLISH3b is Done):** Apply patch 2 from `~/wonderbook-patches/2-design-rules-test.patch` to add `e2e/design-rules.spec.ts`, then commit and push it. Claude: remind the owner when T-POLISH3b is in Done.
- [ ] **P0a:** Create Play Console app listing (Target Audience: Ages 6–8 & 9–12), reserve package ID, enroll in Play App Signing, and configure release keystore secrets in GitHub (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
- [ ] **P0b:** Complete Play Console Payments Profile + India RBI **BillDesk KYC verification** so international IAPs are enabled.
- [ ] **P0c:** Link live Privacy Policy (`https://darelphilipo.github.io/wonderbook/privacy.html`) in Play Console Store List
... [truncated]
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
import { TurnSoundOnContext } from './components/SoundOffNote';
import { BadgeCelebration } from './components/BadgeCelebration';
import { LevelPage } from './components/LevelPage';
import { crashIfRequested, ErrorBoundary } from './components/ErrorBoundary';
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
import { readerPictures } from './content/readers';
import { ParentSetup } from './components/ParentSetup';
import { ParentsGate, type PreferencePatch } from './components/ParentsGate';
import { ReaderSwitcher, REOPEN_TROPHIES_KEY } from './components/ReaderSwitcher';
import { TabBar } from './components/TabBar';
import { TimeUp } from './components/TimeUp';
import { TrophiesButton } from './components/TrophiesButton';
import { useBarRepaint } from './hooks/useBarRepaint';
import { usePhoneLayout } from './hooks/usePhoneLayout';
import { useBackExitGuard } from './hooks/useOverlayHistory';
import { useReadingTime } from './hooks/useReadingTime';
import { resetCelebrationConfetti } from './hooks/useCelebrationConfetti';
import { copy } from './i18n';
import {
  installNativeBackButton,
  requestAppExit,
} from './platform/appExit';
import { hapticTap } from './platform/haptics';
import {
  playSound,
  preloadSounds,
  stopSpaceOpen,
  stopWinSounds,
} from './platform/sound';
import { stopSoundLab } from './platform/soundLab';
import {
  loadLevelProgress,
  loadLevelState,
  markLevelCelebrated,
} from './storage/levels';
import { applyTheme, type ThemeId } from './content/themes';
import { matchSystemBars, refreshStatusBar } from './platform/systemBars';
import { PhoneTopStrip } from './components/PhoneTopStrip';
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
  cleanName,
  editProfile,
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
  const isPhone = usePhoneLayout();
  const { requestRepaint } = useBarRepaint(activeTab);
  const [parentsOpen, setParentsOpen] = useState(false);
  const [readerList, setReaderList] = useState<ProfileState>(() =>
    loadProfiles(),
  );
  const [readersOpen, setReadersOpen] = useState(false);
  const [discoveryRequest, setDiscoveryRequest] = useState<string | null>(null);
  const [shelfReading, setShelfReading] = useState(false);
  const [storyCloseRequest, setStoryCloseRequest] = useState(0);
  const [exploreHomeRequest, setExploreHomeRequest] = useState(0);
  const [trophiesOpen, setTrophiesOpen] = useState(() => {
    try {
      if (window.sessionStorage.getItem(REOPEN_TROPHIES_KEY) !== '1') {
        return false;
      }
      window.sessionStorage.removeItem(REOPEN_TROPHIES_KEY);
      return true;
    } catch {
      return false;
    }
  });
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
  // switch in My Trophies, Parents' Corner and `Turn sound on` share it.
  const changeSoundMuted = useCallback(
    (next: boolean) => {
      if (next === soundMuted) return;
      saveSoundMuted(next);
      applySoundMuted(next);
      setSoundMuted(next);
      // Turning sound off also silences Sound Lab, wins and the Solar System clip.
      if (next) {
        stopSoundLab();
        stopWinSounds();
        stopSpaceOpen();
      }
      // Turning sound back on plays a small confirmation tap.
      if (!next) playSound('tap');
      void hapticTap();
    },
    [soundMuted],
  );

  const toggleSound = useCallback(() => {
    changeSoundMuted(!soundMuted);
  }, [changeSoundMuted, soundMuted]);

  const turnSoundOn = useCallback(() => {
    changeSoundMuted(false);
  }, [changeSoundMuted]);

  const changeTab = useCallback((next: TabId) => {
    // Tabs still on placeholder copy stay shut, so a kid never opens an
    // empty room. They appear once their tab flag flips (T7/T8/T9).
    if (!isTabReady(next)) return;
    playSound('tab');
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
    if (activeTab === 'explore' && next === 'explore') {
      setExploreHomeRequest((request) => request + 1);
    }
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
          view: 'shelf',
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

  // Warm every screen onc
... [truncated]
```

## File: `src/platform/soundLab.ts`
```ts
/**
 * One-clip Sound Lab player (T7b).
 *
 * Sound Lab never stacks audio: starting a call stops whichever call was
 * playing first, a second tap stops the current call, and leaving the tab
 * stops everything. Every browser error and autoplay block is swallowed so a
 * missing clip can never break a kid's tap. The global mute switch is checked
 * right before every play. `sound.ts` earcons stay separate.
 */
import { loadSoundMuted } from '../storage/sound';
import { onAppHidden } from './appHidden';
import { setQuietAudio } from './sound';

type ActiveSound = {
  id: string;
  audio: HTMLAudioElement;
};

let active: ActiveSound | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  setQuietAudio('soundLab', active !== null);
  for (const listener of [...listeners]) listener();
}

/** Subscribe to the one playing clip id so tiles can animate. */
export function subscribeSoundLab(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Id of the clip that is playing right now, or null when quiet. */
export function getActiveSoundLabId(): string | null {
  return active ? active.id : null;
}

function release(entry: ActiveSound): void {
  try {
    entry.audio.onended = null;
    entry.audio.onerror = null;
    entry.audio.pause();
    entry.audio.currentTime = 0;
    entry.audio.removeAttribute('src');
  } catch {
    // Audio is optional; a stalled WebView must still close cleanly.
  }
}

function clearActive(entry: ActiveSound): void {
  if (active !== entry) return;
  release(entry);
  active = null;
  emit();
}

/** Stop the current Sound Lab clip, if any. Safe to call on every tab exit. */
export function stopSoundLab(): void {
  const entry = active;
  if (!entry) return;
  release(entry);
  active = null;
  emit();
}

// A call never keeps playing after Home or a screen lock.
onAppHidden(stopSoundLab);

/**
 * Tap a tile: play its clip, switch from another clip, or stop it if the same
 * clip is already playing. Returns true only when a new clip starts.
 */
export function toggleSoundLab(id: string, url: string): boolean {
  if (active?.id === id) {
    stopSoundLab();
    return false;
  }

  const previous = active;
  if (previous) {
    release(previous);
    active = null;
  }

  if (loadSoundMuted()) {
    if (previous) emit();
    return false;
  }

  let audio: HTMLAudioElement;
  try {
    audio = new Audio(url);
    audio.preload = 'auto';
    audio.volume = 0.9;
  } catch {
    if (previous) emit();
    return false;
  }

  const entry: ActiveSound = { id, audio };
  active = entry;
  audio.onended = () => clearActive(entry);
  audio.onerror = () => clearActive(entry);

  try {
    const result = audio.play();
    if (result && typeof result.catch === 'function') {
      result.catch(() => clearActive(entry));
    }
  } catch {
    release(entry);
    if (active === entry) active = null;
    emit();
    return false;
  }

  emit();
  return active?.id === id;
}

```

## File: `src/platform/soundLabName.ts`
```ts
/**
 * T5b-3a-3: Sound Lab tiles say the animal's name before the call.
 *
 * Kept out of the main JS bundle by loading it only with the lazy Sound Lab
 * screen. Guess the Sound never uses this module, because saying the name
 * would give the answer away. A second tap stops both the voice and the call.
 * With no offline voice, or after 3 seconds without an answer, the call plays
 * at once.
 */
import {
  getReadAloudState,
  loadOfflineVoices,
  play,
  stop,
  subscribe,
} from './readAloud';
import {
  getActiveSoundLabId,
  stopSoundLab,
  subscribeSoundLab,
  toggleSoundLab,
} from './soundLab';
import { onAppHidden } from './appHidden';
import type { SpeechItem } from '../content/speechText';
import { loadPreferences } from '../storage/preferences';
import { loadSoundMuted } from '../storage/sound';

export const SOUND_LAB_SPEECH_ID = 'sound-lab-name';

/** How long to wait for the spoken name before just playing the call. */
const NAME_FALLBACK_MS = 3000;

/** How long a tap may wait to learn whether this device has a voice at all. */
const VOICE_WAIT_MS = 500;

/** True once a tap has waited in vain, so later taps do not wait again. */
let voiceIsSlow = false;

type PendingName = {
  id: string;
  url: string;
  animal: string;
  done: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  unsubscribe: () => void;
};

let pendingName: PendingName | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

/** Subscribe to the active clip or pending animal name. */
export function subscribeSoundLabWithName(
  listener: () => void,
): () => void {
  const offAudio = subscribeSoundLab(listener);
  listeners.add(listener);
  return () => {
    offAudio();
    listeners.delete(listener);
  };
}

/** Id of the clip that is playing (or saying its name) right now. */
export function getActiveSoundLabWithNameId(): string | null {
  return getActiveSoundLabId() ?? pendingName?.id ?? null;
}

function clearPendingName(stopSpeech: boolean): boolean {
  const pending = pendingName;
  if (!pending) return false;
  pendingName = null;
  pending.done = true;
  if (pending.timer !== null) {
    clearTimeout(pending.timer);
    pending.timer = null;
  }
  pending.unsubscribe();
  if (
    stopSpeech &&
    getReadAloudState().storyId === SOUND_LAB_SPEECH_ID
  ) {
    stop();
  }
  return true;
}

/** Stop the current Sound Lab clip or pending name, if any. */
export function stopSoundLabWithName(): void {
  const hadPending = clearPendingName(true);
  stopSoundLab();
  if (hadPending) emit();
}

// Also drops a name that is still being said, or its 3 second timer would
// start the call while the app is off screen.
onAppHidden(stopSoundLabWithName);

/**
 * Tap a Sound Lab tile: say the animal's name, then play its call. A second
 * tap stops both. With no offline voice, or after 3 seconds with no answer,
 * the call plays at once.
 */
export function toggleSoundLabWithName(
  id: string,
  url: string,
  animal: string,
): boolean {
  if (getActiveSoundLabId() === id || pendingName?.id === id) {
    stopSoundLabWithName();
    return false;
  }
  stopSoundLabWithName();
  if (loadSoundMuted()) return false;
  // Read myself only: no voice anywhere, so the sound plays at once.
  if (loadPreferences().readMyselfOnly) {
    toggleSoundLab(id, url);
    emit();
    return true;
  }

  const pending: PendingName = {
    id,
    url,
    animal,
    done: false,
    timer: null,
    unsubscribe: () => undefined,
  };

  const finish = (fromSpeech: boolean): void => {
    if (pendingName !== pending || pending.done) return;
    pending.done = true;
    if (pending.timer !== null) {
      clearTimeout(pending.timer);
      pending.timer = null;
    }
    pending.unsubscribe();
    pendingName = null;
    if (
      !fromSpeech &&
      getReadAloudState().storyId === SOUND_LAB_SPEECH_ID
    ) {
      stop();
    }
    toggleSoundLab(pending.id, pending.url);
    emit();
  };

  pending.timer = setTimeout(() => finish(false), NAME_FALLBACK_MS);
  pending.unsubscribe = subscribe((state) => {
    if (pendingName !== pending || pending.done) return;
    if (
      state.storyId === SOUND_LAB_SPEECH_ID &&
      state.status === 'idle' &&
      (state.finished || state.failed)
    ) {
      finish(true);
    }
  });
  pendingName = pending;
  emit();

  // The first voice search can take 3 seconds on a device with no voice. A kid
  // hears the call instead of silence, and only the first tap waits at all.
  // A finished search always answers before a 0 ms timer, so a voice that
  // arrives late is still used from the next tap on.
  const voiceTimer = setTimeout(
    () => {
      voiceIsSlow = true;
      finish(false);
    },
    voiceIsSlow ? 0 : VOICE_WAIT_MS,
  );
  void loadOfflineVoices()
    .then((voices) => {
      clearTimeout(voiceTimer);
      if (pendingName !== pending || pending.done) return;
      if (voices.length === 0) {
        finish(false);
        return;
      }
      const item: SpeechItem = {
        section: 0,
        sentence: animal,
        spoken: animal,
        kind: 'body',
      };
      play([item], 0, { storyId: SOUND_LAB_SPEECH_ID });
    })
    .catch(() => finish(false));

  return true;
}

```

## File: `src/components/ReaderSizeControl.tsx`
```tsx
/**
 * T-ARCH8: the reader's Aa text-size tool, moved out of ArticleReader without
 * changing copy, markup or behavior.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { TextAa } from '@phosphor-icons/react';
import { READER_FONT_SCALES } from '../content/explore';
import { copy, format } from '../i18n';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';

type ReaderSizeControlProps = {
  scaleIndex: number;
  onScaleChange: (next: number) => void;
};

export function ReaderSizeControl({
  scaleIndex,
  onScaleChange,
}: ReaderSizeControlProps) {
  const [sizeOpen, setSizeOpen] = useState(false);
  const sizeRef = useRef<HTMLDivElement>(null);
  const sizeToggleRef = useRef<HTMLButtonElement>(null);

  // T-FIX25: Back closes only the text-size panel and returns focus to Aa.
  // Tapping Aa, tapping outside or Escape sets `sizeOpen` false through the
  // same entry, so the hook trims its history step instead of stacking one.
  const closeSizeFromBack = useCallback(() => {
    setSizeOpen(false);
    window.requestAnimationFrame(() => sizeToggleRef.current?.focus());
  }, []);
  useOverlayHistory(sizeOpen, closeSizeFromBack);

  useEffect(() => {
    if (!sizeOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const root = sizeRef.current;
      if (root && event.target instanceof Node && !root.contains(event.target)) {
        setSizeOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [sizeOpen]);

  const applyScale = (next: number) => {
    playSound('tap');
    void hapticTap();
    onScaleChange(next);
  };

  const lastScale = READER_FONT_SCALES.length - 1;
  const clampedScale = Math.min(Math.max(scaleIndex, 0), lastScale);

  return (
    <div
      className="reader__size"
      ref={sizeRef}
      data-reader-size
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !sizeOpen) return;
        event.stopPropagation();
        setSizeOpen(false);
        sizeToggleRef.current?.focus();
      }}
    >
      <button
        type="button"
        ref={sizeToggleRef}
        className="reader__tool reader__size-toggle"
        data-reader-size-toggle
        aria-expanded={sizeOpen}
        aria-controls="reader-size-popover"
        aria-label={copy.explore.readerTextLabel}
        onClick={() => {
          playSound('tap');
          setSizeOpen((open) => !open);
        }}
      >
        <TextAa weight="bold" aria-hidden="true" focusable="false" />
        <span className="reader__size-label" aria-hidden="true">
          {copy.explore.readerTextBar}
        </span>
      </button>

      {sizeOpen && (
        <div
          id="reader-size-popover"
          className="reader__size-pop"
          data-reader-size-pop
          role="group"
          aria-label={copy.explore.readerTextLabel}
        >
          <button
            type="button"
            className="reader__font-btn"
            data-reader-font="smaller"
            aria-label={copy.explore.readerTextSmaller}
            disabled={clampedScale === 0}
            onClick={() => applyScale(clampedScale - 1)}
          >
            <span aria-hidden="true">A−</span>
          </button>
          <span
            className="reader__font-value"
            data-reader-font-value
            aria-live="polite"
          >
            {format(copy.explore.readerTextStep, {
              step: clampedScale + 1,
              total: READER_FONT_SCALES.length,
            })}
          </span>
          <button
            type="button"
            className="reader__font-btn"
            data-reader-font="larger"
            aria-label={copy.explore.readerTextLarger}
            disabled={clampedScale === lastScale}
            onClick={() => applyScale(clampedScale + 1)}
          >
            <span aria-hidden="true">A+</span>
          </button>
        </div>
      )}
    </div>
  );
}

```

## File: `src/hooks/useStorySpeech.ts`
```ts
/**
 * T-PREP4a: holds the story reader's Read Aloud state, sentence following,
 * sound notice and toggle, moved out of ArticleReader without changing what
 * a kid sees, hears or taps.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';
import { buildSpeech, type SpeechSection } from '../content/speechText';
import { hapticTap } from '../platform/haptics';
import {
  getReadAloudState,
  pause,
  play,
  resume,
  stop,
  subscribe,
} from '../platform/readAloud';
import { playSound } from '../platform/sound';
import { onSavedChange } from '../storage/localStore';
import { loadPreferences, type ReadingLevel } from '../storage/preferences';
import { loadSoundMuted } from '../storage/sound';

const SOUND_STORAGE_KEY = 'wonderbook.sound.v1';

type StorySpeechOptions = {
  articleId: string;
  title: string;
  sections: SpeechSection[] | undefined;
  storyReady: boolean;
  readerTier: ReadingLevel;
  factCardOpen: boolean;
  voiceAvailable: boolean;
  readerRef: RefObject<HTMLDivElement | null>;
};

export function useStorySpeech({
  articleId,
  title,
  sections,
  storyReady,
  readerTier,
  factCardOpen,
  voiceAvailable,
  readerRef,
}: StorySpeechOptions) {
  const readAloudState = useSyncExternalStore(subscribe, getReadAloudState);
  const [soundMuted, setSoundMuted] = useState<boolean>(() =>
    loadSoundMuted(),
  );
  // T11: the grown-up can hide Read Aloud for this reader.
  const [readMyselfOnly, setReadMyselfOnly] = useState<boolean>(
    () => loadPreferences().readMyselfOnly,
  );
  const [soundNotice, setSoundNotice] = useState(false);
  const [endDismissed, setEndDismissed] = useState(false);
  const lastSpeechSectionRef = useRef<number | null>(null);
  const manualSpeechSectionRef = useRef<number | null>(null);
  const programmaticScrollUntilRef = useRef(0);

  const speechSections = useMemo(() => sections ?? [], [sections]);
  const speechItems = useMemo(
    () => buildSpeech(title, speechSections),
    [title, speechSections],
  );
  const speechActive = readAloudState.storyId === articleId;
  const speechStatus = speechActive ? readAloudState.status : 'idle';
  const wrapping =
    speechActive &&
    (readAloudState.status === 'playing' || readAloudState.status === 'paused');
  const activeSentenceIndex = wrapping ? readAloudState.itemIndex : null;
  const activeSpeechItem = wrapping
    ? speechItems[readAloudState.itemIndex]
    : undefined;
  const titleActive = wrapping && activeSpeechItem?.kind === 'title';
  const speechFailed = speechActive && readAloudState.failed;
  const showSpeechEnd =
    !readMyselfOnly &&
    speechActive &&
    readAloudState.finished &&
    !endDismissed &&
    storyReady;
  const playingSpeechIndex =
    speechActive && readAloudState.status === 'playing'
      ? readAloudState.itemIndex
      : null;
  const playingSpeechSection =
    playingSpeechIndex === null
      ? null
      : (speechItems[playingSpeechIndex]?.section ?? null);

  // T5b-3a-2: a new story or reading level stops the voice and clears notes.
  useEffect(() => {
    stop();
    lastSpeechSectionRef.current = null;
    manualSpeechSectionRef.current = null;
    setEndDismissed(false);
    setSoundNotice(false);
  }, [articleId, readerTier]);

  // Leaving the reader (Back, tab tap, Time's Up) stops the voice.
  useEffect(
    () => () => {
      stop();
    },
    [],
  );

  // Opening Make a fact card stops the voice; photos and quiz leave it alone.
  useEffect(() => {
    if (!factCardOpen) return;
    if (getReadAloudState().status !== 'idle') stop();
  }, [factCardOpen]);

  // T11: Read Myself Only hides the voice controls and stops any voice.
  useEffect(() => {
    return onSavedChange((key) => {
      if (!key.endsWith('.preferences.v1')) return;
      setReadMyselfOnly(loadPreferences().readMyselfOnly);
    });
  }, []);

  useEffect(() => {
    if (!readMyselfOnly) return;
    if (getReadAloudState().status !== 'idle') stop();
  }, [readMyselfOnly]);

  // Turning sound off stops the voice right away, matching the header switch.
  useEffect(() => {
    const syncSound = () => {
      const muted = loadSoundMuted();
      setSoundMuted(muted);
      if (muted) {
        if (getReadAloudState().status !== 'idle') stop();
      } else {
        setSoundNotice(false);
      }
    };
    return onSavedChange((key) => {
      if (key === SOUND_STORAGE_KEY) syncSound();
    });
  }, []);

  // Follow the sentence being read only when it leaves the visible area.
  useEffect(() => {
    if (playingSpeechIndex === null || playingSpeechSection === null) return;
    if (lastSpeechSectionRef.current !== playingSpeechSection) {
      lastSpeechSectionRef.current = playingSpeechSection;
      manualSpeechSectionRef.current = null;
    }
    if (manualSpeechSectionRef.current === playingSpeechSection) return;
    const reader = readerRef.current;
    if (!reader) return;
    const sheet = reader.querySelector<HTMLElement>('.reader__sheet');
    const body =
      sheet && sheet.scrollHeight > sheet.clientHeight + 1
        ? sheet
        : reader.closest<HTMLElement>('[data-modal-body]');
    if (!body) return;
    const sentence = reader.querySelector<HTMLElement>(
      '[data-reader-sentence-active="true"]',
    );
    if (!sentence) return;
    const bodyRect = body.getBoundingClientRect();
    const rect = sentence.getBoundingClientRect();
    const edge = 16;
    if (
      rect.top >= bodyRect.top + edge &&
      rect.bottom <= bodyRect.bottom - edge
    ) {
      return;
    }
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const target =
      body.scrollTop +
      (rect.top - bodyRect.top) -
      Math.max(edge, (body.clientHeight - rect.height) / 2);
    programmaticScrollUntilRef.current =
      performance.now() + (reduced ? 100 : 900);
    body.scrollTo({
      top: Math.max(0, target),
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, [
    playingSpeechIndex,
    playingSpeechSection,
    speechItems,
    articleId,
    readerTier,
    readerRef,
  ]);

  // A kid scrolling away by hand is not pulled back until the next section.
  useEffect(() => {
    const reader = readerRef.current;
    if (!reader) return;
    const sheet = reader.querySelector<HTMLElement>('.reader__sheet');
    const body =
      sheet && sheet.scrollHeight > sheet.clientHeight + 1
        ? sheet
        : reader.closest<HTMLElement>('[data-modal-body]');
    if (!body) return;
    const markManual = () => {
      if (getReadAloudState().status === 'idle') return;
      manualSpeechSectionRef.current = lastSpeechSectionRef.current;
    };
    const onScroll = () => {
      if (performance.now() < programmaticScrollUntilRef.current) return;
      markManual();
    };
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'PageUp' ||
        event.key === 'PageDown' ||
        event.key === 'Home' ||
        event.key === 'End' ||
        event.key === ' '
      ) {
        markManual();
      }
    };
    body.addEventListener('scroll', onScroll, { passive: true });
    body.addEventListener('wheel', markManual, { passive: true });
    body.addEventListener('touchmove', markManual, { passive: true });
    body.addEventListener('keydown', onKey);
    return () => {
      body.removeEventListener('scroll', onScroll);
      body.removeEventListener('wheel', markManual);
      body.removeEventListener('touchmove', markManual);
      body.removeEventListener('keydown', onKey);
    };
  }, [articleId, readerRef]);

  // Reset follow bookkeeping when playback goes idle or finishes.
  useEffect(() => {
    if (readAloudState.status === 'idle') {
      lastSpeechSectionRef.current = null;
      manualSpeechSectionRef.current = null;
    }
  }, [readAloudState.status, articleId, readerTier]);

  // T5b-3a-2 / T5b-3b: one tap plays, pauses or keeps going from the same
  // sentence. The bar button pauses any playback; a section button toggles
  // only its own part and stops anything else that was playing.
  const canReadAloud = voiceAvailable && !readMyselfOnly;
  const toggleReadAloud = (
    startAt = 0,
    sectionIndex: number | null = null,
  ) => {
    if (readMyselfOnly || !storyReady || !speechItems.length) return;
    if (loadSoundMuted()) {
      setSoundMuted(true);
      setSoundNotice(true);
      return;
    }
    setSoundNotice(false);
    const current = getReadAloudState();
    const active =
      current.storyId === articleId &&
      (sectionIndex == null || current.section === sectionIndex);
    if (active && current.status !== 'idle') {
      if (current.status === 'playing') pause();
      else resume();
    } else {
      setEndDismissed(false);
      play(speechItems, startAt, {
        storyId: articleId,
        section: sectionIndex,
      });
    }
    playSound('tap');
    void hapticTap();
  };

  const dismissSpeechEnd = useCallback(() => {
    setEndDismissed(true);
  }, []);

  return {
    canReadAloud,
    speechItems,
    speechStatus,
    speechSection: readAloudState.section,
    activeSentenceIndex,
    wrapping,
    titleActive,
    soundMuted,
    showSoundOffNotice: !readMyselfOnly && soundNotice,
    showSpeechFailedNotice: !readMyselfOnly && speechFailed && !soundNotice,
    showSpeechEnd,
    toggleReadAloud,
    dismissSpeechEnd,
  };
}

```

## File: `src/components/ArticleReader.tsx`
```tsx
/**
 * T-ARCH3b: the story reader and its per-hop Back steps, moved out of
 * ExploreShelf without changing copy, markup or behavior.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  CheckCircle,
  MagnifyingGlassPlus,
  Star,
} from '@phosphor-icons/react';
import {
  READER_FONT_SCALES,
  READER_RELATED_COUNT,
  articlePhotoAlt,
  articlePhotoSrc,
  articleThumbSrc,
  hasEarnedStar,
  loadReaderSettings,
  loadScholarReadIds,
  quizForTier,
  relatedStories,
  saveReaderSettings,
  type StoryIndexEntry,
} from '../content/explore';
import { shelfColorStyle } from '../content/shelves';
import { preloadStory } from '../content/storyLoader';
import { copy, format } from '../i18n';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { usePhoneLayout } from '../hooks/usePhoneLayout';
import { useStory } from '../hooks/useStory';
import { useStorySpeech } from '../hooks/useStorySpeech';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import type { ReadingLevel } from '../storage/preferences';
import { photoFocusStyle } from '../content/articleText';
import { crashIfRequested } from './ErrorBoundary';
import { Modal } from './Modal';
import { OverlayCloseButton } from './OverlayChrome';
import { PhotoLightbox } from './PhotoLightbox';
import { QuickQuiz, type QuizState } from './QuickQuiz';
import { useOfflineVoiceAvailable } from './ReadAloudButton';
import { ReaderBody, storyBodyParts } from './ReaderBody';
import { ReaderExtras, ReaderWeird } from './ReaderExtras';
import { ReaderNextReads } from './ReaderNextReads';
import { TurnSoundOnButton } from './SoundOffNote';
import { StoryBar } from './StoryBar';
import { StoryFactCard } from './StoryFactCard';
import { StoryFacts } from './StoryFacts';
import { StoryTools } from './StoryTools';

/**
 * T-FIX24: one Back step per Keep exploring hop. The reader Modal owns the
 * entry for the first story; each hop mounts one invisible step so Back walks
 * back through the story trail one story at a time.
 */
export function StoryHistoryStep({ onBack }: { onBack: () => void }) {
  useOverlayHistory(true, () => {
    playSound('back');
    onBack();
  });
  return null;
}

type ArticleReaderProps = {
  article: StoryIndexEntry;
  readingLevel: ReadingLevel;
  isFavorite: boolean;
  isRead: boolean;
  trailReason: string | null;
  previousArticleId: string | null;
  onToggleFavorite: () => void;
  onMarkRead: (id: string) => void;
  onMarkScholarRead: (id: string) => void;
  onOpenArticle: (id: string) => void;
  onStarEarned?: () => void;
  /** T-FIX54a: check for earned badges right after a quiz or fact card. */
  onProgressChange?: () => void;
  onClose: () => void;
};

export function ArticleReader({
  article,
  readingLevel,
  isFavorite,
  isRead,
  trailReason,
  previousArticleId,
  onToggleFavorite,
  onMarkRead,
  onMarkScholarRead,
  onOpenArticle,
  onStarEarned,
  onProgressChange,
  onClose,
}: ArticleReaderProps) {
  crashIfRequested('story');
  // T-SCALE2b-3b: the story text comes from its own local story file.
  const { story, error } = useStory(article.id);
  const [scaleIndex, setScaleIndex] = useState<number>(
    () => loadReaderSettings().scaleIndex,
  );
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const [storyRead, setStoryRead] = useState(isRead);
  // T-STAMP2: only the tap that first earns the stamp animates it. A story
  // opened again later keeps the stamp still and quiet.
  const [justRead, setJustRead] = useState(false);
  const [scholarPreview, setScholarPreview] = useState(false);
  const [scholarRead, setScholarRead] = useState<boolean>(() =>
    loadScholarReadIds().includes(article.id),
  );
  const [factCardOpen, setFactCardOpen] = useState(false);
  const [factCardSaved, setFactCardSaved] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizState, setQuizState] = useState<QuizState>(() => ({
    questionIndex: 0,
    picked: null,
    orders: [],
    earnedNow: false,
    starSaved: hasEarnedStar(article.id),
  }));
  const voiceAvailable = useOfflineVoiceAvailable();
  const isPhone = usePhoneLayout();
  const readRef = useRef(isRead);
  const readerRef = useRef<HTMLDivElement>(null);
  // T-NEW16: remember the story scroll place when a tablet turns between the
  // two-pane layout and the phone sheet.
  const scrollPosRef = useRef(0);
  const turningRef = useRef(false);
  // Where the kid was in each story of the Keep exploring trail, so Back lands
  // on the same cards again. A hop forward always starts at the top.
  const trailPlacesRef = useRef<{ id: string; top: number }[]>([]);
  const hoppedRef = useRef(false);
  const readerTier: ReadingLevel = scholarPreview ? 'scholar' : readingLevel;
  const showScholarOffer =
    readingLevel === 'explorer' && storyRead && !scholarPreview;
  const parts = useMemo(
    () => (story ? storyBodyParts(story, readerTier) : null),
    [story, readerTier],
  );

  // T-FIX13: the kid's own tap on "I read it!" marks the story read. The list
  // only grows, so a finished story never goes back to unread.
  const markReadNow = useCallback(() => {
    // A kid can only finish a story once its text is there.
    if (!story || readRef.current) return;
    readRef.current = true;
    setStoryRead(true);
    setJustRead(true);
    // T-SCHOLAR1b: a story finished in Scholar mode counts for Deep Diver.
    if (readerTier === 'scholar') {
      setScholarRead(true);
      onMarkScholarRead(article.id);
    }
    // T-STAMP2: one soft tap as the story stamp lands.
    playSound('tap');
    void hapticTap();
    onMarkRead(article.id);
  }, [article.id, onMarkRead, onMarkScholarRead, readerTier, story]);

  const openNextStory = (id: string) => {
    trailPlacesRef.current.push({ id: article.id, top: scrollPosRef.current });
    hoppedRef.current = true;
    onOpenArticle(id);
  };

  // A story swap should not leave a photo lightbox open over the new one.
  useEffect(() => {
    readRef.current = isRead;
    setStoryRead(isRead);
    setJustRead(false);
    setPhotoIndex(null);
    setScholarPreview(false);
    setScholarRead(loadScholarReadIds().includes(article.id));
    setFactCardOpen(false);
    setFactCardSaved(false);
    setQuizOpen(false);
    const places = trailPlacesRef.current;
    const back =
      !hoppedRef.current && places[places.length - 1]?.id === article.id
        ? places.pop()
        : undefined;
    hoppedRef.current = false;
    scrollPosRef.current = back?.top ?? 0;
    const sheet = readerRef.current?.querySelector<HTMLElement>(
      '.reader__sheet',
    );
    if (sheet) sheet.scrollTop = 0;
    setQuizState({
      questionIndex: 0,
      picked: null,
      orders: [],
      earnedNow: false,
      starSaved: hasEarnedStar(article.id),
    });
  }, [article.id]);

  // T-NEW16: only the right part scrolls on tablets, and turning keeps place.
  // A resize makes the browser clamp and scroll the old pane before React
  // re-renders, so ignore scroll events until the place is put back.
  useEffect(() => {
    let timer = 0;
    const onResize = () => {
      turningRef.current = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        turningRef.current = false;
      }, 150);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const reader = readerRef.current;
    if (!reader) return;
    const sheet = reader.querySelector<HTMLElement>('.reader__sheet');
    const body = reader.closest<HTMLElement>('[data-modal-body]');
    const onScroll = (event: Event) => {
      if (turningRef.current) return;
      const target = event.currentTarget as HTMLElement;
      const sheetScrolls =
        sheet !== null && getComputedStyle(sheet).overflowY !== 'visible';
      if (target === sheet && !sheetScrolls) return;
      if (target === body && sheetScrolls) return;
      scrollPosRef.current = target.scrollTop;
    };
    const panes = [sheet, body].filter(Boolean) as HTMLElement[];
    for (const pane of panes) {
      pane.addEventListener('scroll', onScroll, { passive: true });
    }
    return () => {
      for (const pane of panes) {
        pane.removeEventListener('scroll', onScroll);
      }
    };
  }, [isPhone, article.id]);

  useEffect(() => {
    const reader = readerRef.current;
    if (!reader) return;
    const sheet = reader.querySelector<HTMLElement>('.reader__sheet');
    const body = reader.closest<HTMLElement>('[data-modal-body]');
    const sheetScrolls =
      sheet !== null && getComputedStyle(sheet).overflowY !== 'visible';
    const pane = sheetScrolls ? sheet : body;
    const pos = scrollPosRef.current;
    if (!pane || pos <= 0) {
      turningRef.current = false;
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      pane.scrollTop = pos;
      turningRef.current = false;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isPhone, article.id]);

  const {
    canReadAloud,
    speechItems,
    speechStatus,
    speechSection,
    activeSentenceIndex,
    wrapping,
    titleActive,
    soundMuted,
    showSoundOffNotice,
    showSpeechFailedNotice,
    showSpeechEnd,
    toggleReadAloud,
    dismissSpeechEnd,
  } = useStorySpeech({
    articleId: article.id,
    title: article.title,
    sections: parts?.sections,
    storyReady: Boolean(story && parts),
    readerTier,
    factCardOpen,
    voiceAvailable,
    readerRef,
  });

  const changeScale = (next: number) => {
    setScaleIndex(next);
    saveReaderSettings({ scaleIndex: next });
  };

  const lastScale = READER_FONT_SCALES.length - 1;
  const clampedScale = Math.min(Math.max(scaleIndex, 0), lastScale);
  const scale = READER_FONT_SCALES[clampedScale];

  const openFactCard = () => {
    playSound('tap');
    void hapticTap();
    setFactCardOpen(true);
  };

  // T-SCHOLAR1a: let an Explorer kid peek at the richer version in the same
  // reader, then jump back to the top without changing the saved level.
  const scrollReaderToTop = () => {
    const reader = readerRef.current;
    const sheet = reader?.querySelector<HTMLElement>('.reader__sheet');
    const body = reader?.closest<HTMLElement>('[data-modal-body]');
    const pane =
      sheet && sheet.scrollHeight > sheet.clientHeight + 1 ? sheet : body;
    window.requestAnimationFrame(() => {
      pane?.scrollTo({ top: 0 });
    });
  };

  const tryScholarVersion = () => {
    playSound('tap');
    void hapticTap();
    setScholarPreview(true);
    scrollReaderToTop();
  };

  // T-FIX51: the kid can always swap back to the shorter text and start over.
  const tryShorterVersion = () => {
    playSound('tap');
    void hapticTap();
    setScholarPreview(false);
    scrollReaderToTop();
  };

  // T-FIX51: the longer story only counts when the kid taps I read it! there.
  const markScholarReadNow = useCallback(() => {
    if (!story || !scholarPreview || scholarRead) return;
    setScholarRead(true);
    // T-STAMP2: the story and its stamp were earned on the shorter read, so
    // the longer read shows the same stamp quietly.
    setJustRead(false);
    // T-FIX63: the longer read gives the same tap feedback as I read it!.
    playSound('tap');
    void hapticTap();
    onMarkScholarRead(article.id);
  }, [article.id, onMarkScholarRead, scholarPreview, scholarRead, story]);

  const goToStoryTop = () => {
    dismissSpeechEnd();
    playSound('tap');
    void hapticTap();
    scrollReaderToTop();
  };

  // T-FIX24: never offer a hop straight back to the story just left while
  // other stories can fill the two next-read cards.
  const avoidPrevious = previousArticleId ? [previousArticleId] : [];
  let related = relatedStories(article, READER_RELATED_COUNT, avoidPrevious);
  if (related.length === 0 && previousArticleId) {
    related = relatedStories(article);
  }

  // T-SCALE2b-3b: once the open story is ready, warm the two Keep exploring
  // story files so the next hop opens with no wait.
  useEffect(() => {
    if (!story) return;
    for (const next of related) preloadStory(next.id);
  }, [story, article.id, previousArticleId]);

  // A broken story file shows the calm story error screen with Back. The
  // loader forgets failed loads, so opening the story again tries once more.
  if (error) throw error;

  const quizQuestions = story ? quizForTier(story, readerTier) : [];
  const morePhotos = parts?.morePhotos ?? [];

  return (
    <>
      <Modal
        variant="page"
        labelledBy="article-reader-title"
        onClose={onClose}
        resetKey={article.id}
        panelClassName="reader-page"
        barClassName="reader__bar"
        topBar={
          isPhone ? (
            <StoryTools
              title={article.title}
              isFavorite={isFavorite}
              onToggleFavorite={onToggleFavorite}
              onBack={() => {
                playSound('back');
                onClose();
              }}
            />
          ) : (
            <span />
          )
        }
    >
      <div
        ref={readerRef}
        className="reader"
        data-reader-scholar={scholarPreview ? 'true' : 'false'}
        style={{ '--reader-scale': scale } as CSSProperties}
      >
        {/* T-NEW12a: on phones the photo runs edge to edge above a shelf-color
            title block, and the story sits on a white sheet that rises 32px
            over it. Wider screens keep the framed 3:2 top until T-NEW16. */}
        <div className="reader__head" style={shelfColorStyle(article.category)}>
          {!isPhone && (
            <StoryTools
              title={article.title}
              isFavorite={isFavorite}
              onToggleFavorite={onToggleFavorite}
              onBack={() => {
                playSound('back');
                onClose();
              }}
            />
          )}
          <div className="reader__hero">
            <img
              className="reader__photo"
              src={articlePhotoSrc(article)}
              alt={articlePhotoAlt(article)}
              width="800"
              height="533"
              decoding="async"
              style={photoFocusStyle(article)}
              data-reader-photo={article.id}
            />
            <span className="reader__zoom-hint" aria-hidden="true">
              <MagnifyingGlassPlus weight="bold" focusable="false" />
            </span>
            <button
              type="button"
              className="reader__photo-zoom"
              data-reader-photo-open
              aria-haspopup="dialog"
              aria-label={format(copy.explore.openPhoto, {
                title: article.title,
              })}
              onClick={() => {
                playSound('tap');
                void hapticTap();
 
... [truncated]
```
