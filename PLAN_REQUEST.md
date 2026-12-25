# PLAN REQUEST — T10a

> **Why Autopilot Paused:** T10a adds up to 4 sibling profiles with per-profile reading level, theme, progress, Notebook and favorites; this changes saved data tables and SQLite schema/migrations, which triggers the Complexity Gate, and the task must be split into parts before coding.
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
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics 8.0.2, app 8.1.2, tts 8.0.2.
- **Audio:** 9 earcons; 56px mute; lazy `SoundLab` (4 habitats, 1 clip, wave, Guess game, credits); Rex pop.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, backup off; `verify:android`.
- **Tests:** Playwright phone/tablet/wide; reloadSettled; saved-data fixture; theme contrast; color-mix colors normalized; smoke push, full+APK 5th; WCAG AA.
- **Gates:** `.so` 16 KB + APK/AAB; Lighthouse Perf/A11y ≥90, CLS <0.1; madge/jscpd <1%.
- **Budget:** JS <=190 KB, CSS <=21 KB gzip; build rejects story body in JS.

## Active Architecture & State Keys
- **Styles:** per-feature; tokens (Space solid navy, `--ink-lift`, ink-on-jewel/paper-well/stamp-ring); 56px; 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete, theme }`; theme applied pre-render.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays load.
  - `wonderbook.read.v1` / `scholar.v1`: finished/Scholar read IDs, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`sound.ts`): mute; `wonderbook.voice.v1` (`voice.ts`): `{ speed, voiceURI }`.
  - `wonderbook.gate.v1` (tries/rest) + `pin.v1` salted SHA-256 PIN, bad = sum; 3 tries.
  - `notebook.v1` flag; drawings IndexedDB (600px, max 200); `cards.v1` Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: log, days, timer, Explore, today's.
- **Kid progress I/O (`storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON.
- **Storage boundary:** `localStore.ts` door (`onSavedChange`); `savedCopy.ts` lazy SQLite copies keys/pages (500ms, reset flag).
- **Overlays & Back (`useOverlayHistory`, `Modal`):** Back/layer; trap/Escape/inert; title X; stale PIN cut.
- **Bar Repaint (`useBarRepaint.ts`):** fixed phone topbar + shell pad; repaint on tab/visibility, lazy, overlay close; no remount.
- **Error screens:** `ErrorBoundary` app/story/part (`resetKey`, Back); lazy parts stay small.
- **Photo Lightbox:** tap zoom (2.5/4x pan), 1x swipe + 56px arrows, count/credit; one Back closes.
- **Explore (`shelves.ts`):** shelf/controls/welcome/trail; 7px swipe; unread-first; favorites last; active chip in view; no snap.
- **Small phones (<360px):** hide name; icon-only Surprise; 6px gap 360+; compact Discovery; 19px logo <390.
- **Reader (`ArticleReader`):** 3:2 hero ≤45vh; 14px caption; 18px gap; 2 even/1 ≤420px; flip/swap; stamp; sr-only `, read`.
- **Read Aloud:** offline English; sentence highlight/follow; bar + section play/pause; Parents' speed/voice/Try; names first.
- **Search:** index on first focus, 3+; 1-typo 4+ `fuzzyFields`; shelf starts; bold hits (10); glossary; restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; reasons same-shelf/linked; related say goesWell.
- **Surprise Me:** shelf/favorite pool; unread unseen first; 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears bar; end `I read it!` over `Play again`, hidden if read; star+Rex.
- **Notebook:** autosave 200/300; 8 colors (phone 7px, tablet 2x4, yellow ring); 375-389 Size+Tools; Undo/Redo/New; Saved; stamps.
- **Notebook parts:** `notebookCanvas.ts`, board/tools/stamps/actions/saved-notice, canvas hooks; lazy.
- **My saves:** dated cards; 1 col phone/2 equal tablet; empty 56px Start; keeps pages; linked delete warns.
- **Fill:** `fillRegion` marks visited; one stroke on top, replays on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` (optional PIN) -> *Hand to Kid*; PIN/sum gate, 30s rest, level/text/sound/log/timer/credits/reset.
- **Parents' panels:** `ParentPinPanel`, `ReadingLogPanel`, `ScreenTimePanel`, lazy `VoicePanel`, `CreditsPanel`.
- **Reading Log & Timer:** `forceTimeUp` over limit (tap opens next day); `useReadingTime` re-reads day; Back `TimeUp`.
- **Keep exploring:** 2 Back-aware cards with story thumbs; each hop adds a Back step; needs cross-shelf link.
- **Guess the Sound (`GuessSound.tsx`, `soundGame.ts`):** 3 tiles, calm timer, forgiving picks, no early repeats, Back first.
- **Days Old (`DaysOld.tsx`):** 56px steppers + hint, 16px values fit `September` at 360, Back.
- **Progress/Trophies:** 10/all; jewels; closest; lone last; confetti 48; stamps; Pick a look: Storybook/Space free.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100; `level.v1` v2 floor+card; `AppHeader` Medal; `LevelCard` first; goal/done bar.
- **Content:** 69 texts; checks spelling, grounding, 18w body, quotes, units, quizzes, photos, sounds, Top 10; no em dashes.
- **Top 10 (`Top10.tsx`, `top10Place.ts`, `records.ts`):** lazy 5-list tab, 10 cards (phone stack; tablet row); scroll back, Back.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; top10/cards/search/stamps.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; `FULL_STORIES`.
- **Photos:** extra 0-2 `{file,alt,caption}`; gate reads title/desc; paleoart alt; wide plates whole/blur/plain; space black.
- **Dino models:** 11 models, 2 skeletons; `<id>-2.webp`; category first; alt/focus.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T10a (Sibling Profiles):** Do after T10b-2. Read `.autopilot/research/T10.md` first. Add local sibling profiles, 4 at most: kids switch on home, and Add, Edit and Delete stay locked in Parents' Corner. Each profile keeps its own reading level, theme, progress and Notebook. The progress already saved becomes the first profile, with nothing lost, and T-QA3 still passes. **Complexity Gate:** this changes saved data tables, so ask for a plan and split it there.
- [ ] **T11 [research]:** Remaining Parents' Corner extras after T11a/T11b/T11c: **"Read Myself Only"** toggle (hides Read Aloud now that T5b-3a-2 has shipped), Profile Manager (after T10a). (The text credits moved to T11d.)
- [ ] **T13b:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode). **Complexity Gate:** native plugin install needs `bundle-plan-context.mjs`.
- [ ] **T15 [research]:** Build **Interactive Solar System Orrery** (Space Pack centerpiece, 100% offline SVG/Canvas): animated orbiting planets with Play/Pause and speed toggle; tapping any planet opens its NASA photo, structured stats (e.g. Earths-inside scale), and full WonderBook story (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-READER4 (Guess First, After Launch):** Pick only after P1 is Done. Before the story text, show a `Guess first!` card with `guess.question` and 3 choice buttons (56px). Picking one only marks it: no right or wrong, no stars, no score. When the kid taps `I read it` (or reaches the end of the story), show `You guessed X. The answer is Y!` with a happy note either way. A `Just read` button hides the card. Save the pick per story locally so a reopened story does not ask again. Hide the card when a story has no `guess`. Copy in `src/i18n/en.json`. Playwright on phone and tablet, including Back closing the story as before.
- [ ] **T-SCHOLAR2a (Harder Scholar Question: Format & Checks, After Launch):** Pick only after P1 is Done. Scholar kids now get the same 3 questions as Explorer kids. Add an optional `scholar_quiz_swap: { index, question: { prompt, choices, answer, because } }` pack field. Check it in `scripts/validate-content.mjs` (index 0 to 2, 3 choices, answer 0 to 2, a why or how prompt, different from every quiz and guess question) and in `scripts/check-grounding.mjs` (numbers in the source). Make `mapStoryBody` in `src/content/storyLoader.ts` build `scholarQuiz` by swapping that one question in. Write the swap for `blue-whale` only, and change the e2e test `Scholar kids and Try-the-Scholar use the same quiz...` back to checking the harder question for a story that has a swap; never skip or delete a test.
- [ ] **T-SCHOLAR2b (Harder Scholar Question, 10 Stories per Run, After Launch):** Do after T-SCHOLAR2a. Each run writes the swap for the next 10 stories in pack order, grounded only in `content/sources/<id>.txt` and following the Story quality and Answer spots rules used for the Starter stories, then runs `npm run build`. Keep this task In Progress with a Handoff (`N of 60 done. Next: <id>`) until all 60 have a swap, then move it to Done.
- [ ] **T-INK1 (Smooth Notebook Ink, After Launch):** Pick only after P1 is Done. Field Notebook strokes are drawn as straight lines between touch points (`paintStroke` in `src/components/FieldNotebook.tsx`), so fast lines look jagged. Use `perfect-freehand` (MIT, about 2 KB) to turn the same points into a smooth filled shape (`getStroke` with thinning about 0.5, smoothing 0.5, streamline 0.5, size from the chosen pen width) and fill it with `Path2D`. Keep the saved stroke format exactly as it is, so pages saved before this change still open and look right. Eraser, Undo, New page, fact card images and saving keep working. Keep under the T-PERF1 size budget. Tests on phone and tablet: a drawn stroke still saves and reloads, an old saved page from before the change still opens, Undo removes the last stroke.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T-ENGAGE2 (This Week Row):** Pick only after P1 is Done. Add 7 day circles (Monday to Sunday) to the My Trophies stats, from `wonderbook.days.v1` (T-FIX27). A day with reading gets a filled circle with a check, and today gets a ring. Line below: `You explored 3 days this week!`, or `Read a story to light up today!` when the week is empty. No flame, no streak count, no `keep it going`, no marks for missed days, nothing red. The row starts fresh each Monday without saying anything was lost. Use the device's local date. Playwright on phone and tablet, with a mocked clock for the Monday reset.
- [ ] **T-ENGAGE3a (Rex Grows With You, replaces T6c):** Pick only after P1 is Done. Rex earns gear as the kid levels up (T-LEVEL1a): backpack at Level 5, explorer hat at Level 15, compass at Level 30 (progress only goes up). Gear is simple original SVG, or CC0 / CC BY 3.0 Game-icons.net motifs credited in Parents' Corner, laid over the existing Rex WebP poses with an anchor per pose. No new Rex drawings and no AI art. Show Rex in his current gear at the top of 
... [truncated]
```

## File: `src/App.tsx`
```tsx
import {
  Suspense,
  lazy,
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
import { storageMode } from './storage/sqliteBridge';
import { isTabReady, type TabId } from './tabs';

const loadFieldNotebook = () =>
  import('./components/FieldNotebook').then((module) => ({
    default: module.FieldNotebook,
  }));

// T9c-4b-1: the Notebook stays out of the main JS file and loads when idle.
const FieldNotebook = lazy(loadFieldNotebook);

// T7b: the Sound Lab tab loads on its own so it stays out of the main JS file.
const loadSoundLab = () =>
  import('./components/SoundLab').then((module) => ({
    default: module.SoundLab,
  }));
const SoundLab = lazy(loadSoundLab);

// T8b: the Top 10 tab loads on its own so it stays out of the main JS file.
const loadTop10 = () =>
  import('./components/Top10').then((module) => ({
    default: module.Top10,
  }));
const Top10 = lazy(loadTop10);

// T10b-2: My Trophies (with the theme picker) loads when the kid opens it.
const loadMyTrophies = () =>
  import('./components/MyTrophies').then((module) => ({
    default: module.MyTrophies,
  }));
const MyTrophies = lazy(loadMyTrophies);

/** How long the root "press Back again" hint stays on screen. */
const BACK_HINT_MS = 2000;

export default function App() {
  crashIfRequested('app');
  const [preferences, setPreferences] =
    useState<Preferences>(loadPreferences);
  const [activeTab, setActiveTab] = useState<TabId>('explore');
  const { repaint: barRepaint, requestRepaint } = useBarRepaint(activeTab);
  const [parentsOpen, setParentsOpen] = useState(false);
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

  // T9c-4b-1: warm the Notebook chunk once the app is idle so the tab opens at once.
  useEffect(() => {
    if (!preferences.setupComplete) return;
    let timer: number | null = null;
    let idleId: number | null = null;
    const warm = () => {
      void loadFieldNotebook().catch(() => {
        // T-FIX62: a missing part shows its own calm line when opened.
      });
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
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  // Look for badges and level-ups already earned when Kid Mode first opens.
  useEffect(() => {
    if (preferences.setupComplete) refreshCelebrations();
  }, [preferences.setupComplete, refreshCelebrations]);

  // T-FIX59: in the Field Notebook only First Drawing and First Fact Card
  // show right after the save that earned them. Other badge and level cards
  // wait until the kid leaves the Notebook, and no card shows while the kid is
  // drawing.
  // T-FIX38c: a badge waiting while a blocking pop-up is open also waits, so a
  // hidden card can never take the Back step meant for the pop-up. A
... [truncated]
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
import { DEFAULT_THEME, isThemeId, type ThemeId } from '../content/themes';
import { getItem, setItem } from './localStore';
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
  theme: ThemeId;
};

export const DEFAULT_PREFERENCES: Preferences = {
  readingLevel: 'explorer',
  textSize: 'regular',
  setupComplete: false,
  theme: DEFAULT_THEME,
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
    const raw = getItem(STORAGE_KEY);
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
      theme: isThemeId(parsed.theme) ? parsed.theme : DEFAULT_THEME,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

```

## File: `src/storage/localStore.ts`
```ts
/**
 * One door for all saved WonderBook records (T4a).
 *
 * `localStorage` stays the working copy, with the same keys and formats, so
 * every existing `try/catch` and the "storage is full" check keep working.
 * Routing every read and write through here lets the Android safe copy in
 * SQLite (T4b/T4c) hear about each change without missing a key.
 *
 * Errors from `window.localStorage` are let through exactly as before, so
 * callers keep their own guards.
 */

/** Every saved WonderBook key uses this prefix; unrelated keys stay untouched. */
export const SAVED_KEY_PREFIX = 'wonderbook.';

export type SavedChangeListener = (key: string) => void;

const listeners = new Set<SavedChangeListener>();

function notify(key: string): void {
  if (!key.startsWith(SAVED_KEY_PREFIX)) return;
  for (const listener of listeners) {
    try {
      listener(key);
    } catch {
      // A listener must never break a save or delete.
    }
  }
}

export function getItem(key: string): string | null {
  return window.localStorage.getItem(key);
}

export function setItem(key: string, value: string): void {
  window.localStorage.setItem(key, value);
  notify(key);
}

export function removeItem(key: string): void {
  window.localStorage.removeItem(key);
  notify(key);
}

/** Every saved `wonderbook.` key currently in the working copy. */
export function savedKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key !== null && key.startsWith(SAVED_KEY_PREFIX)) keys.push(key);
  }
  return keys;
}

/** Hear about each successful saved `wonderbook.` write or delete. */
export function onSavedChange(listener: SavedChangeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Adapter handed to the Android safe copy (T4b). Uses the same door and only
 * lists `wonderbook.` keys, so the copy never misses or invents saved data.
 */
export const savedCopyStorage = {
  getItem,
  setItem,
  removeItem,
  keys: savedKeys,
};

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
  query: (
    statement: string,
    values?: unknown[],
  ) => Promise<Array<Record<string, unknown>>>;
  executeSet: (
    set: Array<{ statement: string; values: unknown[] }>,
    transaction?: boolean,
  ) => Promise<void>;
};

/**
 * Safe-copy table (T4b/T4c), created every time the database opens.
 * `kind` is `key` for localStorage keys and `page` for Notebook drawings.
 */
export const SAVED_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS saved (kind TEXT NOT NULL, id TEXT NOT NULL, part INTEGER NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, id, part));';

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

  await CapacitorSQLite.execute({
    database: dbName,
    statements: SAVED_TABLE_SQL,
    transaction: true,
  });

  return {
    database: dbName,
    version: NATIVE_DB_VERSION,
    close: () =>
      CapacitorSQLite.closeConnection({
        database: dbName,
        readonly: false,
      }),
    query: async (statement, values = []) => {
      const result = await CapacitorSQLite.query({
        database: dbName,
        statement,
        values,
      });
      return (result.values ?? []) as Array<Record<string, unknown>>;
    },
    executeSet: async (set, transaction = true) => {
      if (set.length === 0) return;
      await CapacitorSQLite.executeSet({
        database: dbName,
        set: set.map((entry) => ({
          statement: entry.statement,
          values: entry.values,
        })),
        transaction,
      });
    },
  };
}

```

## File: `src/storage/savedCopy.ts`
```ts
/**
 * Safe second copy of saved progress in SQLite (T4b).
 *
 * `localStorage` stays the working copy. On Android, every saved change is
 * collected here and copied into the `saved` table a moment later. At start a
 * marker tells whether this phone's working copy is alive:
 *  - marker there: render at once, then reconcile in the background;
 *  - marker missing, no SQLite rows: copy all keys in one transaction;
 *  - marker missing, SQLite rows there: put them back, then set the marker;
 *  - marker missing and SQLite fails or is slow: stay disabled for the session
 *    so an empty app never overwrites a good copy.
 *
 * No runtime imports on purpose: this module is loaded with a dynamic `import()`
 * only on Android and is also run directly by `scripts/test-saved-copy.mjs`.
 */

export const COPY_MARKER_KEY = 'wonderbook.copy.v1';
export const COPY_MARKER_VALUE = '1';
export const CLEAR_FLAG_KEY = 'wonderbook-copy-clear';
export const PART_SIZE = 400000;
export const FLUSH_DELAY_MS = 500;
export const START_TIMEOUT_MS = 4000;
export const RESET_TIMEOUT_MS = 3000;
const SAVED_PREFIX = 'wonderbook.';

export type CopyStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
};

export type SqlOp = {
  statement: string;
  values: unknown[];
};

export type CopyDb = {
  query(
    statement: string,
    values?: unknown[],
  ): Promise<Array<Record<string, unknown>>>;
  executeSet(set: SqlOp[], transaction?: boolean): Promise<void>;
};

/** Drawing store adapter (T4c); kept outside this module so tests can fake it. */
export type CopyPageStore = {
  maxPages: number;
  ids(): Promise<string[] | null>;
  get(id: string): Promise<unknown | null>;
  put(page: unknown): Promise<boolean>;
  normalize(value: unknown): unknown | null;
};

export type SavedCopyEngine = {
  queue(key: string): void;
  queuePage(id: string, action: 'put' | 'delete'): void;
  flush(): Promise<void>;
  reconcile(): Promise<void>;
  syncPages(): Promise<void>;
  cancelPageSync(): void;
  clearPending(): void;
  waitIdle(): Promise<void>;
  stop(): void;
};

export type StartResult =
  | { status: 'active'; engine: SavedCopyEngine }
  | { status: 'disabled' };

type Runtime = {
  db: CopyDb;
  storage: CopyStorage;
  engine: SavedCopyEngine;
};

let activeRuntime: Runtime | null = null;

/** Split a value into <= 400,000 character parts without cutting an emoji. */
export function splitValue(value: string): string[] {
  if (value.length === 0) return [''];
  const parts: string[] = [];
  let start = 0;
  while (start < value.length) {
    let end = Math.min(start + PART_SIZE, value.length);
    if (end < value.length) {
      const code = value.charCodeAt(end - 1);
      if (code >= 0xd800 && code <= 0xdbff) end -= 1;
    }
    parts.push(value.slice(start, end));
    start = end;
  }
  return parts;
}

function deleteSql(kind: string, id: string): SqlOp {
  return {
    statement: 'DELETE FROM saved WHERE kind = ? AND id = ?',
    values: [kind, id],
  };
}

function insertOps(kind: string, id: string, value: string): SqlOp[] {
  return splitValue(value).map((part, index) => ({
    statement:
      'INSERT INTO saved (kind, id, part, value) VALUES (?, ?, ?, ?)',
    values: [kind, id, index, part],
  }));
}

function writeOps(kind: string, id: string, value: string): SqlOp[] {
  return [deleteSql(kind, id), ...insertOps(kind, id, value)];
}

async function writeItem(
  db: CopyDb,
  kind: string,
  id: string,
  value: string,
): Promise<void> {
  await db.executeSet(writeOps(kind, id, value), true);
}

async function deleteItem(
  db: CopyDb,
  kind: string,
  id: string,
): Promise<void> {
  await db.executeSet([deleteSql(kind, id)], true);
}

async function deleteAllRows(db: CopyDb): Promise<void> {
  await db.executeSet([{ statement: 'DELETE FROM saved', values: [] }], true);
}

async function loadKeyMap(db: CopyDb): Promise<Map<string, string>> {
  const rows = await db.query(
    'SELECT kind, id, part, value FROM saved WHERE kind = ? ORDER BY id, part',
    ['key'],
  );
  const grouped = new Map<string, Map<number, string>>();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const id = row.id;
    const part = Number(row.part);
    const value = row.value;
    if (
      typeof id !== 'string' ||
      typeof value !== 'string' ||
      !Number.isFinite(part) ||
      part < 0
    ) {
      continue;
    }
    let parts = grouped.get(id);
    if (!parts) {
      parts = new Map<number, string>();
      grouped.set(id, parts);
    }
    parts.set(Math.floor(part), value);
  }
  const result = new Map<string, string>();
  for (const [id, parts] of grouped) {
    const indices = [...parts.keys()].sort((a, b) => a - b);
    let text = '';
    let contiguous = true;
    for (let i = 0; i < indices.length; i += 1) {
      if (indices[i] !== i) {
        contiguous = false;
        break;
      }
      text += parts.get(i) ?? '';
    }
    if (contiguous) result.set(id, text);
  }
  return result;
}

function listSavedKeys(storage: CopyStorage): string[] {
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const key of storage.keys()) {
    if (
      typeof key !== 'string' ||
      !key.startsWith(SAVED_PREFIX) ||
      key === COPY_MARKER_KEY ||
      seen.has(key)
    ) {
      continue;
    }
    seen.add(key);
    keys.push(key);
  }
  return keys;
}

function joinPageRows(rows: Array<Record<string, unknown>>): string | null {
  const parts = new Map<number, string>();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== 'object') return null;
    const part = Number(row.part);
    const value = row.value;
    if (
      !Number.isFinite(part) ||
      part < 0 ||
      typeof value !== 'string'
    ) {
      return null;
    }
    parts.set(Math.floor(part), value);
  }
  if (parts.size === 0) return null;
  let text = '';
  for (let i = 0; i < parts.size; i += 1) {
    const value = parts.get(i);
    if (value === undefined) return null;
    text += value;
  }
  return text;
}

export function createCopyEngine(
  db: CopyDb,
  storage: CopyStorage,
  options: { flushDelayMs?: number; pages?: CopyPageStore } = {},
): SavedCopyEngine {
  const delay = options.flushDelayMs ?? FLUSH_DELAY_MS;
  const pages = options.pages ?? null;
  const pending = new Set<string>();
  const pendingPages = new Map<string, 'put' | 'delete'>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let chain: Promise<void> = Promise.resolve();
  let pageSyncToken = 0;

  function clearTimer(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function scheduleFlush(): void {
    if (timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      void flush().catch(() => undefined);
    }, delay);
  }

  function serialized(job: () => Promise<void>): Promise<void> {
    const run = chain.then(job);
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async function drain(): Promise<void> {
    while (!stopped) {
      if (pending.size > 0) {
        const key = pending.values().next().value as string;
        let value: string | null;
        try {
          value = storage.getItem(key);
        } catch {
          return;
        }
        try {
          if (value === null) await deleteItem(db, 'key', key);
          else await writeItem(db, 'key', key, value);
          pending.delete(key);
        } catch {
          // Keep the failed key (and the rest) for the next try.
          return;
        }
        continue;
      }
      if (pendingPages.size > 0 && pages) {
        const id = pendingPages.keys().next().value as string;
        const action = pendingPages.get(id);
        try {
          if (action === 'delete') {
            await deleteItem(db, 'page', id);
          } else {
            const raw = await pages.get(id);
            if (raw === null || raw === undefined) {
              await deleteItem(db, 'page', id);
            } else {
              const normalized = pages.normalize(raw);
              if (normalized) {
                await writeItem(db, 'page', id, JSON.stringify(normalized));
              }
            }
          }
          pendingPages.delete(id);
        } catch {
          // Keep the failed drawing for the next try.
          return;
        }
        continue;
      }
      break;
    }
  }

  async function doReconcile(): Promise<void> {
    const keys = listSavedKeys(storage);
    const stored = await loadKeyMap(db);
    const present = new Set(keys);
    const ops: SqlOp[] = [];
    for (const key of keys) {
      let value: string | null;
      try {
        value = storage.getItem(key);
      } catch {
        continue;
      }
      if (value === null) {
        present.delete(key);
        continue;
      }
      if (stored.get(key) !== value) {
        ops.push(...writeOps('key', key, value));
      }
    }
    for (const id of stored.keys()) {
      if (!present.has(id)) ops.push(deleteSql('key', id));
    }
    if (ops.length === 0) return;
    await db.executeSet(ops, true);
  }

  async function doSyncPages(token: number): Promise<void> {
    if (!pages) return;
    const live = (): boolean => !stopped && pageSyncToken === token;

    // Read the ids first, then one drawing at a time.
    let rawIds: string[] | null;
    try {
      rawIds = await pages.ids();
    } catch {
      return; // IndexedDB could not be read: touch nothing.
    }
    if (!live() || rawIds === null) return;
    const inIdb = new Set<string>();
    for (const id of rawIds) {
      if (typeof id === 'string' && id) inIdb.add(id);
    }

    let idRows: Array<Record<string, unknown>>;
    try {
      idRows = await db.query(
        'SELECT DISTINCT id FROM saved WHERE kind = ?',
        ['page'],
      );
    } catch {
      return;
    }
    if (!live()) return;
    const inDb = new Set<string>();
    for (const row of Array.isArray(idRows) ? idRows : []) {
      if (row && typeof row.id === 'string' && row.id) inDb.add(row.id);
    }

    // In IndexedDB but not SQLite: copy each new drawing to SQLite.
    for (const id of inIdb) {
      if (!live()) return;
      if (inDb.has(id)) continue;
      let raw: unknown;
      try {
        raw = await pages.get(id);
      } catch {
        continue;
      }
      if (!live()) return;
      if (raw === null || raw === undefined) continue;
      const normalized = pages.normalize(raw);
      if (!normalized) continue;
      try {
        await writeItem(db, 'page', id, JSON.stringify(normalized));
      } catch {
        return;
      }
    }

    // In SQLite but not IndexedDB: put each lost drawing back with its old id,
    // stopping at the page cap. A deleted drawing coming back once is safer
    // than a kept one being lost, because Fact Cards point to it.
    let count = inIdb.size;
    for (const id of inDb) {
      if (!live()) return;
      if (inIdb.has(id)) continue;
      if (count >= pages.maxPages) break;
      let rows: Array<Record<string, unknown>>;
      try {
        rows = await db.query(
          'SELECT part, value FROM saved WHERE kind = ? AND id = ? ORDER BY part',
          ['page', id],
        );
      } catch {
        return;
      }
      if (!live()) return;
      const text = joinPageRows(rows);
      if (text === null) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        continue;
      }
      const normalized = pages.normalize(parsed);
      if (!normalized) continue;
      let restored = false;
      try {
        restored = await pages.put(normalized);
      } catch {
        restored = false;
      }
      if (!live()) return;
      if (restored) count += 1;
    }
  }

  function flush(): Promise<void> {
    clearTimer();
    return serialized(drain);
  }

  function queue(key: string): void {
    if (stopped) return;
    if (
      typeof key !== 'string' ||
      !key.startsWith(SAVED_PREFIX) ||
      key === COPY_MARKER_KEY
    ) {
      return;
    }
    pending.add(key);
    scheduleFlush();
  }

  function queuePage(id: string, action: 'put' | 'delete'): void {
    if (stopped || !pages) return;
    if (typeof id !== 'string' || !id) return;
    if (action !== 'put' && action !== 'delete') return;
    pendingPages.set(id, action);
    scheduleFlush();
  }

  return {
    queue,
    queuePage,
    flush,
    reconcile: () => serialized(doReconcile),
    syncPages(): Promise<void> {
      const token = pageSyncToken;
      return serialized(() => doSyncPages(token));
    },
    cancelPageSync(): void {
      pageSyncToken += 1;
    },
    clearPending(): void {
      pending.clear();
      pendingPages.clear();
      clearTimer();
    },
    waitIdle(): Promise<void> {
      return chain;
    },
    stop(): void {
      stopped = true;
      pageSyncToken += 1;
      pending.clear();
      pendingPages.clear();
      clearTimer();
    },
  };
}

/**
 * Start the safe copy on Android. Resolves `disabled` on any SQLite problem or
 * when SQLite does not answer before the deadline, leaving the marker unset.
 */
export async function startSavedCopy(
  db: CopyDb,
  storage: CopyStorage,
  options: { timeoutMs?: number; pages?: CopyPageStore } = {},
): Promise<StartResult> {
  if (!db || !storage) return { status: 'disabled' };
  const timeoutMs = options.timeoutMs ?? START_TIMEOUT_MS;
  const engine = createCopyEngine(db, storage, {
    ...(options.pages ? { pages: options.pages } : {}),
  });

  let marker: string | null;
  try {
    marker = storage.getItem(COPY_MARKER_KEY);
  } catch {
    return { status: 'disabled' };
  }
  if (marker === COPY_MARKER_VALUE) {
    activeRuntime = { db, storage, engine };
    // Render at once; reconcile and clear any leftover reset flag in the background.
    void (async () => {
      try {
        if (storage.getItem(CLEAR_FLAG_KEY) === '1') {
          await deleteAllRows(db);
          storage.removeItem(CLEAR_FLAG_KEY);
        }
        await engine.reconcile();
      } catch {
        // A SQLite problem never shows or crashes; it retries on the next start.
      }
    })();
    return { status: 'active', engine };
  }

  const deadline = Date.now() + timeoutMs;
  const expired = (): boolean => Date.now() >= deadline;
  if (expired()) return { status: 'disabled' };

  let abandoned = false;
  const isAbandoned = (): boolean => abandoned || expired();

  const task = (async (): Promise<'active' | 'abandoned'> => {
    let flagSet = false;
    try {
      flagSet = storage.getItem(CLEAR_FLAG_KEY) === '1';
    } catch {
      return 'abandoned';
    }
    if (flagSet) {
      await deleteAllRows(db);
      if (isAbandoned()) return 'abandoned';
    }
    const stored = await loadKeyMap(db);
    if (isAbandoned()) return 'abandoned';

 
... [truncated]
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

import { getItem, setItem } from './localStore';
/** Private-mode safe JSON read; returns null when missing or malformed. */
export function loadStoredJson(key: string): unknown {
  try {
    const raw = getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Private-mode safe JSON write; returns false when storage is unavailable. */
export function saveStoredJson(key: string, value: unknown): boolean {
  try {
    setItem(key, JSON.stringify(value));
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
import { getItem, setItem } from './localStore';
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

export function normalizePage(value: unknown): SavedNotebookPage | null {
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

export type NotebookPageChange = {
  type: 'put' | 'delete';
  id: string;
};

const pageChangeListeners = new Set<(change: NotebookPageChange) => void>();
const pagesRestoredListeners = new Set<() => void>();

/** Tells the Android safe copy (T4c) when a drawing is saved or removed. */
export function onNotebookPageChange(
  listener: (change: NotebookPageChange) => void,
): () => void {
  pageChangeListeners.add(listener);
  return () => {
    pageChangeListeners.delete(listener);
  };
}

/** Lets an open My saves reload when lost drawings come back from SQLite. */
export function onNotebookPagesRestored(listener: () => void): () => void {
  pagesRestoredListeners.add(listener);
  return () => {
    pagesRestoredListeners.delete(listener);
  };
}

function notifyPageChange(change: NotebookPageChange): void {
  for (const listener of pageChangeListeners) {
    try {
      listener(change);
    } catch {
      // A listener must never break a save or delete.
    }
  }
}

function notifyPagesRestored(): void {
  for (const listener of pagesRestoredListeners) {
    try {
      listener();
    } catch {
      // A listener must never break a restore.
    }
  }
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

    if (!full) notifyPageChange({ type: 'put', id: record.id });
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
    notifyPageChange({ type: 'delete', id });
    return true;
  } catch {
    return false;
  }
}

/** Read drawing ids only so the safe copy never loads every page at once (T4c). */
export async function listNotebookPageIds(): Promise<string[] | null> {
  try {
    const db = await openNotebookDb();
    return await new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readonly');
      const request = tx.objectStore(NOTEBOOK_PAGES_STORE).getAllKeys();
      request.onsuccess = () => {
        const keys = Array.isArray(request.result) ? request.result : [];
        resolve(
          keys.filter((key): key is string => typeof key === 'string'),
        );
      };
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

/** Read one drawing for the safe copy. Throws on storage failure. */
export async function getNotebookPageForCopy(
  id: string,
): Promise<unknown | null> {
  const db = await openNotebookDb();
  return await new Promise<unknown | null>((resolve, reject) => {
    const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readonly');
    const request = tx.objectStore(NOTEBOOK_PAGES_STORE).get(id);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}

/** Put one lost drawing back with its old id (T4c). */
export async function restoreNotebookPage(value: unknown): Promise<boolean> {
  const page = normalizePage(value);
  if (!page) return false;
  try {
    const db = await openNotebookDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readwrite');
      tx.objectStore(NOTEBOOK_PAGES_STORE).put(page);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    notifyPagesRestored();
    return true;
  } catch {
    return false;
  }
}

/** Adapter handed to the Android safe copy (T4c); no runtime import there. */
export const notebookCopyPages = {
  maxPages: MAX_NOTEBOOK_PAGES,
  ids: listNotebookPageIds,
  get: getNotebookPageForCopy,
  put: restoreNotebookPage,
  normalize: normalizePage,
};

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
    return getItem(NOTEBOOK_MIGRATED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markCurrentPageMigrated(): void {
  try {
    setItem(NOTEBOOK_MIGRATED_KEY, '1');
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
import { getItem, setItem } from './localStore';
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
    const raw = getItem(NOTEBOOK_CARDS_KEY);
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
    setItem(NOTEBOOK_CARDS_KEY, JSON.stringify(store));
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

## File: `src/storage/reset.ts`
```ts
/**
 * Local Data Reset for Parents' Corner.
 *
 * Removes every `wonderbook.*` localStorage key and awaits the saved Notebook
 * drawing pages so no leftover page can re-award First Drawing after a reset.
 * On Android it also clears the safe copy in SQLite so old progress never
 * comes back (T4b). Unrelated keys stay untouched.
 */
import { clearNotebookPages } from './notebookPages';
import { removeItem, savedCopyStorage, savedKeys } from './localStore';
import { isNativeSqliteAvailable, openNativeDb } from './sqliteBridge';

/**
 * Removes every locally saved WonderBook record. Clears saved drawings first
 * and stops before touching anything else when that fails, so the grown-up
 * sees the error and the kid's progress is kept (T-FIX50). Collects keys first
 * so removing while walking storage never skips an entry, and reports failure
 * when the WebView blocks storage.
 */
export async function clearAllWonderBookData(): Promise<boolean> {
  let copyModule: typeof import('./savedCopy') | null = null;
  if (isNativeSqliteAvailable()) {
    try {
      copyModule = await import('./savedCopy');
      // T4c: stop a drawing compare before drawings are cleared, so nothing
      // can be put back while the reset is running.
      copyModule.cancelCopyWork();
    } catch {
      copyModule = null;
    }
  }

  if (!(await clearNotebookPages())) return false;

  if (copyModule) {
    try {
      copyModule.markCopyClearing(savedCopyStorage);
    } catch {
      // Still try to clear the copy even if the flag could not be written.
    }
  }

  try {
    for (const key of savedKeys()) removeItem(key);
  } catch {
    return false;
  }

  if (copyModule) {
    try {
      await copyModule.clearCopyAfterReset({
        openDb: openNativeDb,
        storage: savedCopyStorage,
        timeoutMs: 3000,
      });
    } catch {
      // SQLite problems never fail or block the reset; the flag stays for next start.
    }
  }

  return true;
}

```

## File: `src/content/themes.ts`
```ts
/**
 * T10b-2: the one list of Kid Mode looks. Storybook is the warm parchment
 * default; Space is the free cosmic navy theme. Both are free, never earned
 * or locked, and no other theme exists.
 */
export const THEMES = [
  { id: 'storybook', nameKey: 'storybook', themeColor: '#FAF3E0' },
  { id: 'space', nameKey: 'space', themeColor: '#0D1B38' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

export const THEME_IDS: ThemeId[] = THEMES.map((theme) => theme.id);

export const DEFAULT_THEME: ThemeId = 'storybook';

export function isThemeId(value: unknown): value is ThemeId {
  return THEME_IDS.includes(value as ThemeId);
}

/** Paint the chosen theme on <html> and the browser theme-color meta. */
export function applyTheme(theme: ThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === DEFAULT_THEME) {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = theme;
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  const entry = THEMES.find((item) => item.id === theme) ?? THEMES[0];
  if (meta) meta.setAttribute('content', entry.themeColor);
}

```

## File: `e2e/fixtures/saved-data.json`
```json
{
  "localStorage": {
    "wonderbook.preferences.v1": "{\"readingLevel\":\"scholar\",\"textSize\":\"xlarge\",\"setupComplete\":true}",
    "wonderbook.reader.v1": "{\"scaleIndex\":2}",
    "wonderbook.read.v1": "[\"blue-whale\",\"emperor-penguin\",\"cheetah\",\"saturn-rings\",\"moon-footprints\",\"great-wall\"]",
    "wonderbook.favorites.v1": "[\"blue-whale\",\"saturn-rings\"]",
    "wonderbook.stars.v1": "{\"version\":1,\"stars\":[\"blue-whale\",\"saturn-rings\"]}",
    "wonderbook.scholar.v1": "[\"blue-whale\",\"emperor-penguin\",\"saturn-rings\"]",
    "wonderbook.badges.v1": "{\"version\":1,\"earned\":{\"first-story\":\"2026-12-14\",\"stories-5\":\"2026-12-17\",\"first-star\":\"2026-12-15\",\"deep-diver\":\"2026-12-17\",\"first-drawing\":\"2026-12-16\",\"first-card\":\"2026-12-16\",\"days-3\":\"2026-12-16\"},\"celebrated\":[\"first-story\",\"stories-5\",\"first-star\",\"deep-diver\",\"first-drawing\",\"first-card\",\"days-3\"]}",
    "wonderbook.days.v1": "{\"version\":1,\"days\":[\"2026-12-14\",\"2026-12-15\",\"2026-12-16\",\"2026-12-17\"]}",
    "wonderbook.readinglog.v1": "{\"version\":1,\"profiles\":{\"default\":{\"2026-12-14\":180,\"2026-12-15\":240,\"2026-12-16\":300,\"2026-12-17\":150}}}",
    "wonderbook.today.v1": "{\"version\":1,\"day\":\"2026-12-17\",\"storyIds\":[\"blue-whale\"],\"starIds\":[\"saturn-rings\"]}",
    "wonderbook.cards.v1": "{\"version\":1,\"cards\":[{\"id\":\"card-saved-whale\",\"title\":\"Blue Whale\",\"speed\":4,\"size\":5,\"habitat\":\"Every ocean\",\"funFact\":\"It eats tiny krill, one of the smallest sea animals.\",\"createdAt\":1797498000000,\"pageId\":\"page-saved-1\"},{\"id\":\"card-saved-saturn\",\"title\":\"Saturn\",\"size\":5,\"habitat\":\"Far out in space\",\"funFact\":\"Its rings are made of ice and rock.\",\"createdAt\":1797411600000,\"photo\":\"saturn-rings.webp\"}]}",
    "wonderbook.sound.v1": "off",
    "wonderbook.surprise.v1": "{\"version\":2,\"cycle\":[\"axolotl\",\"olympus-mons\"],\"picks\":2}",
    "wonderbook.screentime.v1": "{\"version\":1,\"limitMinutes\":30,\"dateKey\":\"2026-12-17\",\"usedSeconds\":180}",
    "wonderbook.welcome.v1": "{\"version\":1,\"seenDay\":\"2026-12-16\"}",
    "wonderbook.gate.v1": "{\"wrongAttempts\":0,\"lockedUntil\":0}",
    "wonderbook.notebook.migrated.v1": "1",
    "wonderbook.notebook.v1": "{\"paper\":\"#f7e8c6\",\"strokes\":[{\"color\":\"#2c2a27\",\"width\":10,\"erase\":false,\"points\":[{\"x\":0.25,\"y\":0.25},{\"x\":0.75,\"y\":0.6}]}]}"
  },
  "notebookPages": [
    {
      "id": "page-saved-1",
      "createdAt": 1797530400000,
      "paper": "#fffdf7",
      "strokes": [
        {
          "color": "#2c2a27",
          "width": 10,
          "erase": false,
          "points": [
            {
              "x": 0.2,
              "y": 0.2
            },
            {
              "x": 0.6,
              "y": 0.55
            }
          ]
        }
      ],
      "thumbnail": "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22600%22%20height%3D%22400%22%3E%3Crect%20width%3D%22600%22%20height%3D%22400%22%20fill%3D%22%23fffdf7%22%2F%3E%3Cpath%20d%3D%22M120%20240%20L480%20120%22%20stroke%3D%22%232c2a27%22%20stroke-width%3D%2212%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E"
    },
    {
      "id": "page-saved-2",
      "createdAt": 1797415200000,
      "paper": "#e4f0fb",
      "strokes": [
        {
          "color": "#c0392b",
          "width": 16,
          "erase": false,
          "points": [
            {
              "x": 0.3,
              "y": 0.7
            },
            {
              "x": 0.7,
              "y": 0.3
            }
          ]
        }
      ],
      "thumbnail": "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22600%22%20height%3D%22400%22%3E%3Crect%20width%3D%22600%22%20height%3D%22400%22%20fill%3D%22%23fffdf7%22%2F%3E%3Cpath%20d%3D%22M120%20240%20L480%20120%22%20stroke%3D%22%232c2a27%22%20stroke-width%3D%2212%22%20stroke-linecap%3D%22round%22%2F%3E%3C%2Fsvg%3E"
    }
  ]
}

```

## Pre-Flight Research Brief (T10.md)
```markdown
# Research Brief: T10 Sibling profiles and themes
Source: 1,010 Play reviews, 9 learning apps for grades 1 to 6 incl. Prodigy, IXL, Epic, Starfall; 14 preschool apps excluded; 78 reviews name a 6 to 12 year old (Dec 2026).

## Top Real-World Pain Points
- Epic (308 likes): siblings aged 3, 5 and 7 each find books at their own level. Each profile needs its own reading level.
- Sixth Grade Learning (273 likes): an older child found it "for kg and not for grade 6". Epic (166, 185 likes): a 12 year old wants harder books.
- Prodigy (1,677 likes): a kid who loved it since 4th grade quit after an update changed what they liked. Don't take away earned items or looks.
- Prodigy (148 likes): kids love pets and cosmetics. Prodigy (153 likes): constant "become a member" asks annoy 4th graders.
- Starfall (282 likes): only one child per account.

## Concrete UX Tweaks (Fits 15m Scope)
- Profile tiles on home with avatar and name, 56px+, max 4. Kids can switch; Add / Edit / Delete only behind the gate.
- Each profile keeps its own reading level (Explorer / Scholar), stars, favorites, notebook, Avatar Gear and theme.
- Migrations keep every earned item and theme forever, even if a theme is later retired.
- Deleting a profile asks the grown-up to confirm and lists what will be removed.

- Profile names are optional local-only nicknames/avatars (never synced or required) to stay strictly compliant with Play Families zero-PII rules.

## Out of Scope (Defer)
- Cloud sync, sign-in, sharing progress between devices.

NEEDS_PLAN: true (new SQLite profile tables, per Complexity Gate)
```
