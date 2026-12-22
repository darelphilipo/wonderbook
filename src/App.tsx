import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  ArrowRight,
  BookOpen,
  LockKey,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Star,
} from '@phosphor-icons/react';
import { BadgeCelebration } from './components/BadgeCelebration';
import { crashIfRequested } from './components/ErrorBoundary';
import { loadKnownStarIds, todaysDiscovery } from './content/explore';
import {
  findUncelebratedBadges,
  markBadgesCelebrated,
  recordBadgeEarnedDates,
  type BadgeId,
} from './content/progress';
import { ExploreShelf } from './components/ExploreShelf';
import {
  forgetExplorePlace,
  rememberExploreScroll,
} from './components/explorePlace';
import { FieldNotebook } from './components/FieldNotebook';
import {
  hasBlockingOverlay,
  subscribeOverlayChange,
} from './components/Modal';
import { MyTrophies } from './components/MyTrophies';
import { ParentSetup } from './components/ParentSetup';
import { ParentsGate, type PreferencePatch } from './components/ParentsGate';
import { TabBar } from './components/TabBar';
import { TimeUp } from './components/TimeUp';
import { useBarRepaint } from './hooks/useBarRepaint';
import { useBackExitGuard } from './hooks/useOverlayHistory';
import { useReadingTime } from './hooks/useReadingTime';
import { copy, format } from './i18n';
import {
  installNativeBackButton,
  requestAppExit,
} from './platform/appExit';
import { hapticTap } from './platform/haptics';
import { playSound, preloadSounds } from './platform/sound';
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

/** How long the root "press Back again" hint stays on screen. */
const BACK_HINT_MS = 2000;

/** Kid-friendly label for the header star, with a singular word for one. */
function trophiesLabel(count: number): string {
  if (count <= 0) return copy.trophies.openEmpty;
  if (count === 1) return copy.trophies.openOne;
  return format(copy.trophies.open, { count });
}

export default function App() {
  crashIfRequested('app');
  const [preferences, setPreferences] =
    useState<Preferences>(loadPreferences);
  const [activeTab, setActiveTab] = useState<TabId>('explore');
  const barRepaint = useBarRepaint(activeTab);
  const [parentsOpen, setParentsOpen] = useState(false);
  const [discoveryRequest, setDiscoveryRequest] = useState<string | null>(null);
  const [shelfReading, setShelfReading] = useState(false);
  // T-POLISH16b: Today's Discovery hides while the kid types a search.
  const [exploreSearching, setExploreSearching] = useState(false);
  const [storyCloseRequest, setStoryCloseRequest] = useState(0);
  const [trophiesOpen, setTrophiesOpen] = useState(false);
  const [starCount, setStarCount] = useState(() => loadKnownStarIds().length);
  const [soundMuted, setSoundMuted] = useState<boolean>(loadSoundMuted);
  const [discovery, setDiscovery] = useState(() => todaysDiscovery());
  const [backHint, setBackHint] = useState(false);
  const backHintTimer = useRef<number | null>(null);
  const [badgeQueue, setBadgeQueue] = useState<BadgeId[]>([]);
  const badgeCheckRef = useRef(0);
  const announcedBadgesRef = useRef<Set<string>>(new Set());

  // Check local progress for uncelebrated earned badges without blocking the
  // current screen or syncing badge dates yet. A newer check cancels an older
  // in-flight one.
  const refreshBadges = useCallback(() => {
    if (!preferences.setupComplete) return;
    const ticket = badgeCheckRef.current + 1;
    badgeCheckRef.current = ticket;
    void findUncelebratedBadges()
      .then((pending) => {
        if (ticket !== badgeCheckRef.current) return;
        if (pending.length === 0) return;
        setBadgeQueue((current) => {
          const have = new Set(current);
          const next = [...current];
          for (const badge of pending) {
            if (have.has(badge.id)) continue;
            have.add(badge.id);
            next.push(badge.id);
          }
          return next.length === current.length ? current : next;
        });
      })
      .catch(() => {
        // Badges are a calm extra; a storage hiccup never interrupts Explore.
      });
  }, [preferences.setupComplete]);

  const dismissBadge = useCallback((id: BadgeId) => {
    // T-FIX40: a card counts as seen only when the kid closes it, so a card
    // hidden by a pop-up or lost to an app restart comes back next time.
    markBadgesCelebrated([id]);
    recordBadgeEarnedDates([id]);
    const removeDismissed = (pendingIds: BadgeId[]) => {
      setBadgeQueue((current) => {
        const next = current.filter((item) => item !== id);
        const have = new Set(next);
        for (const badgeId of pendingIds) {
          if (badgeId === id || have.has(badgeId)) continue;
          have.add(badgeId);
          next.push(badgeId);
        }
        return next;
      });
    };
    // T-FIX35: check for the next earned badge before removing the last one
    // so the card can swap in place without adding a Back step over a story.
    void findUncelebratedBadges()
      .then((pending) => removeDismissed(pending.map((badge) => badge.id)))
      .catch(() => removeDismissed([]));
  }, []);

  const closeParents = useCallback(() => setParentsOpen(false), []);
  const syncStarCount = useCallback(() => {
    setStarCount(loadKnownStarIds().length);
  }, []);
  const closeTrophies = useCallback(() => {
    setTrophiesOpen(false);
    refreshBadges();
  }, [refreshBadges]);
  const handleShelfReading = useCallback(
    (open: boolean) => {
      setShelfReading(open);
      if (!open) {
        setStarCount(loadKnownStarIds().length);
        refreshBadges();
      }
    },
    [refreshBadges],
  );
  const readingTime = useReadingTime(shelfReading);
  const {
    overLimit: readingOverLimit,
    forceTimeUp,
    dismissTimeUp,
    resetReadingTime,
  } = readingTime;

  // One obvious sound switch for the whole app, remembered on device.
  const toggleSound = useCallback(() => {
    const next = !soundMuted;
    saveSoundMuted(next);
    applySoundMuted(next);
    setSoundMuted(next);
    // Turning sound back on plays a small confirmation tap.
    if (!next) playSound('tap');
    void hapticTap();
  }, [soundMuted]);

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
    // A tab tap closes an open story through the overlay history first, so a
    // hidden story never reopens on Back (T-FIX20).
    setStoryCloseRequest((request) => request + 1);
    setActiveTab(next);
    setStarCount(loadKnownStarIds().length);
    refreshBadges();
  }, [activeTab, refreshBadges]);

  const openDiscovery = useCallback(() => {
    if (readingOverLimit && forceTimeUp()) return;
    playSound('discovery-twinkle');
    void hapticTap();
    setDiscoveryRequest(discovery.id);
  }, [discovery.id, readingOverLimit, forceTimeUp]);

  const clearDiscoveryRequest = useCallback(() => {
    setDiscoveryRequest(null);
  }, []);

  const openParents = useCallback(() => {
    playSound('tap');
    void hapticTap();
    setParentsOpen(true);
  }, []);

  const openTrophies = useCallback(() => {
    playSound('tap');
    void hapticTap();
    setStarCount(loadKnownStarIds().length);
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

  // T-FIX38b: Explore puts itself back in place when a story closes, so stop
  // the browser's default history scroll restoration from racing that move.
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  // Look for badges already earned on this device when Kid Mode first opens.
  useEffect(() => {
    if (!preferences.setupComplete) return;
    refreshBadges();
  }, [preferences.setupComplete, refreshBadges]);

  // T-FIX26b: saving in the Field Notebook still checks badges on the spot,
  // but the fixed card waits until the kid leaves the Notebook tab so it never
  // covers the drawing tools. Explore and My Trophies show it as before.
  // T-FIX38c: a badge waiting while a blocking pop-up is open also waits, so a
  // hidden card can never take the Back step meant for the pop-up. A card that
  // was already on screen stays put under the pop-up and keeps its place.
  const blockingOverlayOpen = useSyncExternalStore(
    subscribeOverlayChange,
    hasBlockingOverlay,
  );
  const badgeCandidate =
    preferences.setupComplete && (activeTab !== 'notebook' || trophiesOpen)
      ? badgeQueue[0]
      : undefined;
  const shownBadgeRef = useRef<BadgeId | undefined>(undefined);
  const currentBadgeId =
    badgeCandidate &&
    (!blockingOverlayOpen || shownBadgeRef.current === badgeCandidate)
      ? badgeCandidate
      : undefined;

  useEffect(() => {
    shownBadgeRef.current = currentBadgeId;
  }, [currentBadgeId]);

  // Play the milestone earcon once per badge card. The card is only marked as
  // seen in `dismissBadge` (T-FIX40), so a card the kid never got to close
  // comes back on the next launch.
  useEffect(() => {
    if (!currentBadgeId) return;
    if (announcedBadgesRef.current.has(currentBadgeId)) return;
    announcedBadgesRef.current.add(currentBadgeId);
    playSound('celebration', { force: true });
  }, [currentBadgeId]);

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
    (readingLevel: ReadingLevel, textSize: TextSize, soundMuted: boolean) => {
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
    setDiscoveryRequest(null);
    setShelfReading(false);
    setTrophiesOpen(false);
    setStarCount(0);
    setActiveTab('explore');
    setSoundMuted(false);
    badgeCheckRef.current += 1;
    setBadgeQueue([]);
    announcedBadgesRef.current.clear();
    setPreferences({ ...DEFAULT_PREFERENCES });
    setParentsOpen(false);
    resetReadingTime();
  }, [resetReadingTime]);

  // Keep <html data-text-size> in sync with the grown-up's saved choice.
  useEffect(() => {
    applyTextSize(preferences.textSize);
  }, [preferences.textSize]);

  // Same for the global mute switch: <html data-sound="on|off">.
  useEffect(() => {
    applySoundMuted(soundMuted);
  }, [soundMuted]);

  if (!preferences.setupComplete) {
    return (
      <ParentSetup
        initialReadingLevel={preferences.readingLevel}
        initialTextSize={preferences.textSize}
        initialSoundMuted={soundMuted}
        onComplete={completeSetup}
      />
    );
  }

  const tabId: TabId = isTabReady(activeTab) ? activeTab : 'explore';
  const tab = copy.tabs[tabId];

  return (
    <div className="app-shell" data-storage-mode={storageMode()}>
      <a className="skip-link" href="#main">
        {copy.app.skipToContent}
      </a>

      <header className="topbar" data-repaint={barRepaint}>
        <div className="wordmark">
          <span
            className="wordmark__mark wb-medallion wb-medallion--brass"
            aria-hidden="true"
          >
            <BookOpen weight="duotone" focusable="false" />
          </span>
          <span className="wordmark__text">
            <span className="wordmark__name">{copy.app.name}</span>
          </span>
        </div>

        <div className="topbar__actions">
          <button
            type="button"
            className="trophies-trigger wb-btn"
            data-trophies-trigger
            data-star-count={starCount}
            aria-haspopup="dialog"
            aria-label={trophiesLabel(starCount)}
            onClick={openTrophies}
          >
            <Star weight="fill" aria-hidden="true" focusable="false" />
            {starCount > 0 && (
              <span className="trophies-trigger__count" aria-hidden="true">
                {starCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className="sound-toggle wb-btn wb-btn--ghost"
            data-sound-toggle
            data-sound-state={soundMuted ? 'muted' : 'on'}
            aria-pressed={!soundMuted}
            aria-label={copy.sound.label}
            onClick={toggleSound}
          >
            {soundMuted ? (
              <SpeakerSlash weight="duotone" aria-hidden="true" focusable="false" />
            ) : (
              <SpeakerHigh weight="duotone" aria-hidden="true" focusable="false" />
            )}
          </button>

          <button
            type="button"
            className="parents-trigger wb-btn wb-btn--ghost"
            data-parents-trigger
            aria-haspopup="dialog"
            aria-label={copy.parents.open}
            onClick={openParents}
          >
            <LockKey weight="duotone" aria-hidden="true" focusable="false" />
          </button>
        </div>
      </header>

      <main id="main" className="content" tabIndex={-1}>
        {currentBadgeId && (
          <BadgeCelebration
            badgeId={currentBadgeId}
            onDismiss={() => dismissBadge(currentBadgeId)}
          />
        )}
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

          {tabId === 'explore' && !exploreSearching && (
            <section
              className="hero-card"
              data-discovery-hero
              aria-labelledby="discovery-title"
            >
              <img
                className="hero-card__photo wb-hero-frame"
                src={discovery.photoSrc}
                alt={discovery.photoAlt}
                width="800"
                height="800"
                loading="eager"
                decoding="async"
                data-discovery-photo
                onClick={openDiscovery}
              />
              <div className="hero-card__body">
                <p className="hero-card__eyebrow">
                  {copy.discovery.eyebrow}
                </p>
                <h2
                  className="hero-card__title"
                  id="discovery-title"
                  data-discovery-title
                  onClick={openDiscovery}
                >
                  {discovery.title}
                </h2>
                <p
                  className="hero-card__hook"
                  data-discovery-hook
                  onClick={openDiscovery}
                >
                  {discovery.hook}
                </p>
                <button
                  type="button"
                  className="wb-btn wb-btn--gold hero-card__cta"
                  data-discovery-trigger
                  aria-haspopup="dialog"
                  onClick={openDiscovery}
                >
                  {copy.discovery.cta}
                  <ArrowRight weight="bold" aria-hidden="true" />
                </button>
              </div>
            </section>
          )}

          {tabId !== 'explore' && tabId !== 'notebook' && (
            <div className="panel__head">
              <p className="panel__eyebrow">{tab.kicker}</p>
              <h1 className="panel__title" id={`tab-title-${tabId}`}>
                {tab.title}
              </h1>
              <p className="panel__blurb">{tab.blurb}</p>
            </div>
          )}

          {/* Explore has real shelves now, so the feature chips only pad the
              tabs still waiting on their own content (T7/T8). */}
          {tabId !== 'explore' && tabId !== 'notebook' && (
            <ul className="panel__chips">
              {tab.chips.map((chip) => (
                <li key={chip} className="chip">
                  {chip}
                </li>
              ))}
            </ul>
          )}

          {tabId === 'explore' ? (
            <ExploreShelf
              readingLevel={preferences.readingLevel}
              readingBlocked={readingOverLimit}
              onReadingChange={handleShelfReading}
              onReadingBlocked={forceTimeUp}
              onStarEarned={syncStarCount}
              requestedArticleId={discoveryRequest}
              onRequestHandled={clearDiscoveryRequest}
              discoveryId={discovery.id}
              storyCloseRequest={storyCloseRequest}
              onSearchActiveChange={setExploreSearching}
            />
          ) : tabId === 'notebook' ? (
            <FieldNotebook onProgressChange={refreshBadges} />
          ) : (
            <div className="panel__card">
              <span className="wb-medallion panel__card-mark" aria-hidden="true">
                <Sparkle weight="duotone" focusable="false" />
              </span>
              <div className="panel__card-text">
                <p className="panel__card-badge">{tab.card.badge}</p>
                <p className="panel__card-note">{tab.card.note}</p>
              </div>
            </div>
          )}
        </section>
      </main>

      <TabBar activeTab={tabId} onChange={changeTab} repaint={barRepaint} />

      {trophiesOpen && <MyTrophies onClose={closeTrophies} />}
      {parentsOpen && (
        <ParentsGate
          onClose={closeParents}
          readingLevel={preferences.readingLevel}
          textSize={preferences.textSize}
          screenLimit={readingTime.limitMinutes}
          usedSeconds={readingTime.usedSeconds}
          onPreferencesChange={updatePreferences}
          onScreenLimitChange={readingTime.setLimitMinutes}
          onLocalReset={resetLocalData}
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
  );
}
