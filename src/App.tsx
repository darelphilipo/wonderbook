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

  // Home in a chain of stories: every story, and a shelf or Search page under
  // them, closes at once, and Explore starts at its top.
  const goHome = useCallback(() => {
    forgetExplorePlace();
    setExploreResetKey((key) => key + 1);
    window.scrollTo(0, 0);
    changeTab('explore');
  }, [changeTab]);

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
    // The tablet rail opens My Trophies over Sound Lab, so its sound stops.
    stopSoundLab();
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
  // hidden card can never take the Back step meant for the pop-up. A card that
  // was already on screen stays put under the pop-up and keeps its place.
  const blockingOverlayOpen = useSyncExternalStore(
    subscribeOverlayChange,
    hasBlockingOverlay,
  );
  const celebrationCandidate = preferences.setupComplete
    ? pickCelebration(celebrationQueue, {
        tab: activeTab,
        drawing: notebookDrawing,
      })
    : undefined;
  const shownCelebrationRef = useRef<string | undefined>(undefined);
  const currentCelebrationKey = celebrationCandidate
    ? celebrationKey(celebrationCandidate)
    : undefined;
  const currentCelebration =
    celebrationCandidate &&
    (!blockingOverlayOpen ||
      shownCelebrationRef.current === currentCelebrationKey)
      ? celebrationCandidate
      : undefined;
  const shownCelebrationKey = currentCelebration
    ? celebrationKey(currentCelebration)
    : undefined;

  // T-FIX38c: remember only a card that actually showed. A card held back by a
  // blocking pop-up must keep waiting if progress changes again before close.
  useEffect(() => {
    shownCelebrationRef.current = shownCelebrationKey;
  }, [shownCelebrationKey]);

  // T-FIX67: a new stroke dismisses a card already on screen before drawing
  // starts, so the card never unmounts and comes back on pointerup. The ref
  // keeps the callback steady, so notebook cleanup and effects never re-run
  // when the card list changes.
  const currentCelebrationRef = useRef<Celebration | undefined>(undefined);
  currentCelebrationRef.current = currentCelebration;
  const handleNotebookDrawingChange = useCallback(
    (drawing: boolean) => {
      if (drawing) {
        const open = currentCelebrationRef.current;
        if (open) {
          // Pull the card out of the queue right away so a quick pointerup
          // cannot show it again while the async dismiss settles.
          const key = celebrationKey(open);
          setCelebrationQueue((current) =>
            current.filter((item) => celebrationKey(item) !== key),
          );
          dismissCelebration(open);
        }
      }
      setNotebookDrawing(drawing);
    },
    [dismissCelebration],
  );

  // Play the milestone earcon once per badge or level card. The card is only
  // marked as seen in `dismissCelebration` (T-FIX40), so a card the kid never
  // got to close comes back on the next launch.
  useEffect(() => {
    if (!currentCelebration) return;
    const key = celebrationKey(currentCelebration);
    if (announcedCelebrationsRef.current.has(key)) return;
    announcedCelebrationsRef.current.add(key);
    playSound(currentCelebration.kind === 'level' ? 'level-up' : 'badge', {
      force: true,
    });
  }, [currentCelebration]);

  // An app left open past local midnight refreshes Today's Discovery as soon
  // as the kid comes back to the screen.
  useEffect(() => {
    const refreshDiscovery = () => {
      if (document.visibilityState === 'hidden') return;
      setDiscovery((current) => {
        const next = todaysDiscovery();
        return next.id === current.id ? current : next;
      });
    };
    document.addEventListener('visibilitychange', refreshDiscovery);
    window.addEventListener('focus', refreshDiscovery);
    return () => {
      document.removeEventListener('visibilitychange', refreshDiscovery);
      window.removeEventListener('focus', refreshDiscovery);
    };
  }, []);

  const completeSetup = useCallback(
    (
      readingLevel: ReadingLevel,
      textSize: TextSize,
      soundMuted: boolean,
      nickname: string,
    ) => {
      const next: Preferences = {
        ...preferences,
        readingLevel,
        textSize,
        setupComplete: true,
      };
      savePreferences(next);
      setPreferences(next);
      // The sound choice lives under `wonderbook.sound.v1`, same as the header
      // mute switch, so setting it here starts Kid Mode in the same state.
      saveSoundMuted(soundMuted);
      applySoundMuted(soundMuted);
      setSoundMuted(soundMuted);
      const name = cleanName(nickname);
      if (name) {
        try {
          const state = loadProfiles();
          const active = state.profiles.find((kid) => kid.id === state.active);
          if (active && active.name !== name) {
            editProfile(state.active, name, active.avatar);
          }
        } catch {
          // A nickname never blocks setup.
        }
      }
      setReaderList(loadProfiles());
    },
    [preferences],
  );

  // Grown-ups' edits from Parents' Corner (reading level + text size) persist
  // immediately so the next cold start keeps the same choices.
  const updatePreferences = useCallback(
    (patch: PreferencePatch) => {
      const next: Preferences = { ...preferences, ...patch };
      savePreferences(next);
      setPreferences(next);
    },
    [preferences],
  );

  // Local data reset clears storage in Parents' Corner; mirror that in memory
  // so the app returns to first-launch setup without keeping stale preferences.
  const resetLocalData = useCallback(() => {
    forgetExplorePlace();
    forgetTop10Place();
    setDiscoveryRequest(null);
    setShelfReading(false);
    setTrophiesOpen(false);
    setLevelNumber(1);
    setActiveTab('explore');
    setSoundMuted(false);
    celebrationCheckRef.current += 1;
    setCelebrationQueue([]);
    announcedCelebrationsRef.current.clear();
    resetCelebrationConfetti();
    setPreferences({ ...DEFAULT_PREFERENCES });
    setParentsOpen(false);
    setReadersOpen(false);
    setReaderList(loadProfiles());
    resetReadingTime();
  }, [resetReadingTime]);

  // Keep <html data-text-size> in sync with the grown-up's saved choice.
  useEffect(() => {
    applyTextSize(preferences.textSize);
  }, [preferences.textSize]);

  // T10b-2: a theme picked in My Trophies repaints the whole app at once.
  useEffect(() => {
    applyTheme(preferences.theme);
    void matchSystemBars(preferences.theme);
  }, [preferences.theme]);

  // T-NEW21b: phones pick the clock icon color from what is at the top now.
  useEffect(() => {
    refreshStatusBar();
  }, [activeTab, isPhone, preferences.setupComplete]);

  const changeTheme = useCallback(
    (theme: ThemeId) => {
      if (theme === preferences.theme) return;
      const next: Preferences = { ...preferences, theme };
      savePreferences(next);
      setPreferences(next);
    },
    [preferences],
  );

  // Same for the global mute switch: <html data-sound="on|off">.
  useEffect(() => {
    applySoundMuted(soundMuted);
  }, [soundMuted]);

  if (!preferences.setupComplete) {
    return (
      <ParentSetup
        initialNickname={
          readerList.profiles.find((kid) => kid.id === readerList.active)
            ?.name ?? ''
        }
        initialTextSize={preferences.textSize}
        initialSoundMuted={soundMuted}
        onComplete={completeSetup}
      />
    );
  }

  const tabId: TabId = isTabReady(activeTab) ? activeTab : 'explore';
  const tab = copy.tabs[tabId];
  const readerIndex = readerList.profiles.findIndex(
    (kid) => kid.id === readerList.active,
  );
  const readerPicture =
    readerPictures(readerList.profiles)[Math.max(0, readerIndex)] ?? 'paw';

  return (
    <TurnSoundOnContext value={turnSoundOn}>
    <div className="app-shell" data-storage-mode={storageMode()}>
      <a className="skip-link" href="#main">
        {copy.app.skipToContent}
      </a>

      {tabId !== 'explore' && tabId !== 'top10' && (
        <PhoneTopStrip tone={tabId === 'sounds' ? 'sounds' : 'canvas'} />
      )}

      <main
        id="main"
        className={
          tabId === 'explore'
            ? 'content content--explore'
            : tabId === 'sounds'
              ? 'content content--sounds'
              : tabId === 'top10'
                ? 'content content--top10'
                : 'content'
        }
        tabIndex={-1}
      >
        {currentCelebration &&
          (currentCelebration.kind === 'level' ? (
            <LevelPage
              key={shownCelebrationKey}
              level={currentCelebration.level}
              onDismiss={() => dismissCelebration(currentCelebration)}
            />
          ) : (
            <BadgeCelebration
              key={shownCelebrationKey}
              celebration={currentCelebration}
              onDismiss={() => dismissCelebration(currentCelebration)}
            />
          ))}
        <section
          className="panel"
          data-tab={tabId}
          aria-labelledby={`tab-title-${tabId}`}
        >
          {/* Explore leads with the discovery banner and Notebook fills the
              screen, so one screen-reader-only h1 keeps the page heading. */}
          {(tabId === 'explore' || tabId === 'notebook') && (
            <h1 className="sr-only" id={`tab-title-${tabId}`}>
              {tab.title}
            </h1>
          )}

          {tabId !== 'explore' &&
            tabId !== 'notebook' &&
            tabId !== 'sounds' && (
              <div className="panel__head">
                <p className="panel__eyebrow">{tab.kicker}</p>
                <h1 className="panel__title" id={`tab-title-${tabId}`}>
                  {tab.title}
                </h1>
                <p className="panel__blurb">{tab.blurb}</p>
              </div>
            )}

          {tabId === 'explore' ? (
            <ExploreShelf
              key={exploreResetKey}
              readingLevel={preferences.readingLevel}
              readingBlocked={readingOverLimit}
              onReadingChange={handleShelfReading}
              onReadingBlocked={forceTimeUp}
              onStarEarned={syncLevelNumber}
              onProgressChange={refreshCelebrations}
              requestedArticleId={discoveryRequest}
              onRequestHandled={clearDiscoveryRequest}
              discoveryId={discovery.id}
              discovery={discovery}
              onOpenDiscovery={openDiscovery}
              homeRequest={exploreHomeRequest}
              storyCloseRequest={storyCloseRequest}
              onGoHome={goHome}
              levelNumber={levelNumber}
              readerPicture={readerPicture}
              onOpenTrophies={openTrophies}
            />
          ) : tabId === 'notebook' ? (
            <ErrorBoundary variant="part">
              <Suspense fallback={null}>
                <FieldNotebook
                  onReady={requestRepaint}
                  onProgressChange={refreshCelebrations}
                  celebrationOpen={Boolean(currentCelebration)}
                  onDrawingChange={handleNotebookDrawingChange}
                />
              </Suspense>
            </ErrorBoundary>
          ) : tabId === 'sounds' ? (
            <ErrorBoundary variant="part">
              <Suspense fallback={null}>
                <SoundLab
                  soundMuted={soundMuted}
                  readingLevel={preferences.readingLevel}
                  readingBlocked={readingOverLimit}
                  onReadingChange={handleShelfReading}
                  onReadingBlocked={forceTimeUp}
                  onStarEarned={syncLevelNumber}
                  onProgressChange={refreshCelebrations}
                  storyCloseRequest={storyCloseRequest}
                  onGoHome={goHome}
                  onReady={requestRepaint}
                />
              </Suspense>
            </ErrorBoundary>
          ) : (
            <ErrorBoundary variant="part">
              <Suspense fallback={null}>
                <Top10
                  readingLevel={preferences.readingLevel}
                  readingBlocked={readingOverLimit}
                  onReadingChange={handleShelfReading}
                  onReadingBlocked={forceTimeUp}
                  onStarEarned={syncLevelNumber}
                  onProgressChange={refreshCelebrations}
                  storyCloseRequest={storyCloseRequest}
                  onGoHome={goHome}
                  onReady={requestRepaint}
                />
              </Suspense>
            </ErrorBoundary>
          )}
        </section>
      </main>

      <TabBar
        activeTab={tabId}
        onChange={changeTab}
        topAction={
          isPhone ? null : (
            <TrophiesButton
              level={levelNumber}
              readerPicture={readerPicture}
              onOpen={openTrophies}
            />
          )
        }
      />

      {trophiesOpen && (
        <ErrorBoundary variant="sheet" onBack={closeTrophies}>
          <Suspense fallback={null}>
            <MyTrophies
              onClose={closeTrophies}
              onOpenTarget={openTrophyTarget}
              onOpenStory={openTrophyStory}
              theme={preferences.theme}
              onThemeChange={changeTheme}
              soundMuted={soundMuted}
              profiles={readerList.profiles}
              activeReaderId={readerList.active}
              onOpenReaders={openReaders}
              onToggleSound={toggleSound}
              onOpenParents={openParents}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      {readersOpen && readerList.profiles.length >= 2 && (
        <ReaderSwitcher
          profiles={readerList.profiles}
          activeId={readerList.active}
          onClose={closeReaders}
          reopenTrophies={trophiesOpen}
        />
      )}
      {parentsOpen && (
        <ParentsGate
          onClose={closeParents}
          readingLevel={preferences.readingLevel}
          textSize={preferences.textSize}
          soundMuted={soundMuted}
          readMyselfOnly={preferences.readMyselfOnly}
          screenLimit={readingTime.limitMinutes}
          usedSeconds={readingTime.usedSeconds}
          profiles={readerList.profiles}
          activeId={readerList.active}
          onPreferencesChange={updatePreferences}
          onSoundMutedChange={changeSoundMuted}
          onScreenLimitChange={readingTime.setLimitMinutes}
          onLocalReset={resetLocalData}
          onProfilesChange={refreshReaders}
        />
      )}

      {readingTime.timeUp && (
        <TimeUp
          minutes={readingTime.usedMinutes}
          onClose={dismissTimeUp}
        />
      )}

      {backHint && (
        <p className="toast" role="status" data-back-hint>
          {copy.app.backHint}
        </p>
      )}
    </div>
    </TurnSoundOnContext>
  );
}
