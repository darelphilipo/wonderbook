import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  STARTER_ARTICLES,
  type DiscoveryPick,
  loadFavorites,
  loadReadIds,
  loadScholarReadIds,
  loadStarIds,
  markScholarRead,
  markStoryRead,
  saveFavorites,
  saveReadIds,
  saveScholarReadIds,
} from '../content/explore';
import {
  TRAIL_PICK_LIMIT,
  explorePicks,
  pickReasonNamesStory,
  pickSurpriseFromStorage,
  trailReasonText,
  type TrailPick,
} from '../content/recommend';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { preloadStory } from '../content/storyLoader';
import { usePhoneLayout } from '../hooks/usePhoneLayout';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { ErrorBoundary } from './ErrorBoundary';
import { StoryReaderOverlay } from './StoryReaderOverlay';
import { DiscoveryHero } from './DiscoveryHero';
import { ExploreControls } from './ExploreControls';
import { ExploreRows } from './ExploreRows';
import type { CategoryFilter } from './ExploreSearch';
import { ExploreTrail } from './ExploreTrail';
import { SearchPage } from './SearchPage';
import { ShelfPage } from './ShelfPage';
import { SurpriseCard } from './SurpriseCard';
import {
  EXPLORE_PAGE_SIZE,
  clearStoryAnchor,
  loadExploreFilters,
  loadExploreVisibleCount,
  rememberExploreFilters,
  rememberExploreScroll,
  rememberStoryAnchor,
  resetExploreSearchPage,
  resetExploreShelfPage,
  restoreExploreScroll,
  type ExploreView,
} from './explorePlace';
import { lazyPart } from '../platform/lazyPart';
import type { ReaderPicture } from '../content/readers';
import type { ReadingLevel } from '../storage/preferences';
import { TrophiesButton } from './TrophiesButton';
import { refreshStatusBar } from '../platform/systemBars';

const LazyOrrery = lazyPart(() =>
  import('./Orrery').then((module) => ({ default: module.Orrery })),
);

/**
 * Explore shelf: search, jewel category chips, story cards and a local
 * Favorites shelf. T-NEW7a splits Explore into the home part and one shelf
 * page (All stories, a shelf or My favorites) that opens in place of filtering
 * the home part. Nothing is fetched at runtime: stories ship in the bundle, so
 * this works with the radio off.
 */
type ExploreShelfProps = {
  readingLevel: ReadingLevel;
  readingBlocked: boolean;
  onReadingChange: (open: boolean) => void;
  onReadingBlocked: () => boolean;
  /** T-FIX22: lets the header star update while a story stays open. */
  onStarEarned?: () => void;
  /** T-FIX54a: check for earned badges right after a quiz or fact card. */
  onProgressChange?: () => void;
  requestedArticleId: string | null;
  onRequestHandled: () => void;
  discoveryId: string;
  /** T-NEW6: Today's Discovery photo lives in Explore so the heart shares favorites. */
  discovery: DiscoveryPick;
  onOpenDiscovery: () => void;
  /** Bumped when the kid taps a tab while a story is open (T-FIX20). */
  storyCloseRequest?: number;
  /** Home in a chain of stories goes to the top of Explore. */
  onGoHome?: () => void;
  /** Counts taps on the Explore tab while Explore is already open. */
  homeRequest?: number;
  /** T-NEW21a: the reader's picture button on Today's Discovery on phones. */
  levelNumber: number;
  readerPicture: ReaderPicture;
  onOpenTrophies: () => void;
};

export function ExploreShelf({
  readingLevel,
  readingBlocked,
  onReadingChange,
  onReadingBlocked,
  onStarEarned,
  onProgressChange,
  requestedArticleId,
  onRequestHandled,
  discoveryId,
  discovery,
  onOpenDiscovery,
  storyCloseRequest = 0,
  onGoHome,
  homeRequest = 0,
  levelNumber,
  readerPicture,
  onOpenTrophies,
}: ExploreShelfProps) {
  const isPhone = usePhoneLayout();
  // T-FIX49: come back from another tab on the same page, shelf, My favorites
  // switch and search words instead of resetting to the home part.
  const [initialFilters] = useState(loadExploreFilters);
  const [restoreSearchOnMount, setRestoreSearchOnMount] = useState(
    initialFilters.view === 'search',
  );
  const [view, setView] = useState<ExploreView>(initialFilters.view);
  const [query, setQuery] = useState(initialFilters.query);
  const [category, setCategory] = useState<CategoryFilter>(
    initialFilters.category,
  );
  const [favoritesOnly, setFavoritesOnly] = useState(
    initialFilters.favoritesOnly,
  );
  const [shelfFavoritesOnly, setShelfFavoritesOnly] = useState(
    initialFilters.shelfFavoritesOnly,
  );
  const [shelfVisibleCount, setShelfVisibleCount] = useState(() =>
    loadExploreVisibleCount('shelf'),
  );
  const [searchVisibleCount, setSearchVisibleCount] = useState(() =>
    loadExploreVisibleCount('search'),
  );
  const focusShelfTitleRef = useRef(initialFilters.view !== 'shelf');
  const focusSearchOnOpenRef = useRef(false);
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [readIds, setReadIds] = useState<string[]>(loadReadIds);
  // T-FIX24: opened story ids, oldest first. Every Keep exploring hop adds
  // one history step so Back walks back through the kid's story trail.
  const [storyPath, setStoryPath] = useState<string[]>([]);
  const openArticleId =
    storyPath.length > 0 ? storyPath[storyPath.length - 1] : null;
  const previousArticleId =
    storyPath.length > 1 ? storyPath[storyPath.length - 2] : null;
  const [trailReason, setTrailReason] = useState<{
    articleId: string;
    text: string;
  } | null>(null);
  const [orreryOpen, setOrreryOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  // T-NEW21b: the phone clock icons follow the color at the top of the page.
  useEffect(() => {
    refreshStatusBar();
  }, [view, category, favoritesOnly]);
  useEffect(() => {
    rememberExploreFilters({
      view,
      category,
      favoritesOnly,
      shelfFavoritesOnly,
      query,
      visibleCount:
        view === 'shelf'
          ? shelfVisibleCount
          : view === 'search'
            ? searchVisibleCount
            : EXPLORE_PAGE_SIZE,
    });
  }, [
    view,
    category,
    favoritesOnly,
    shelfFavoritesOnly,
    query,
    shelfVisibleCount,
    searchVisibleCount,
  ]);

  // T-SCALE2b-3b: Today's Discovery is a small local file, so load its text
  // once Explore opens so the first tap shows straight away.
  useEffect(() => {
    preloadStory(discoveryId);
  }, [discoveryId]);

  const wasOpenRef = useRef(openArticleId !== null);
  const restoreAfterCloseRef = useRef(false);
  useLayoutEffect(() => {
    const isOpen = openArticleId !== null;
    if (wasOpenRef.current && !isOpen) {
      restoreExploreScroll(view);
      restoreAfterCloseRef.current = true;
    }
    wasOpenRef.current = isOpen;
  }, [openArticleId, view]);

  useEffect(() => {
    if (!restoreAfterCloseRef.current) return;
    restoreAfterCloseRef.current = false;
    // The story modal restores body scrolling in its own cleanup, so run once
    // more after it closes to be sure the list lands in place.
    restoreExploreScroll(view);
    const frame = window.requestAnimationFrame(() => {
      restoreExploreScroll(view);
      clearStoryAnchor(view);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openArticleId, view]);

  // T-NEW7a: the home part and a shelf page each keep their own scroll place.
  // A page opens at its top; Back returns the home part to where it was, and
  // a tab switch that remounts a shelf page restores that page's place.
  const prevViewRef = useRef<ExploreView | null>(null);
  const restoredScrollRef = useRef(false);
  useLayoutEffect(() => {
    const previous = prevViewRef.current;
    prevViewRef.current = view;
    if (view === 'shelf') {
      if (previous === null) {
        restoreExploreScroll('shelf');
        const frame = window.requestAnimationFrame(() => {
          restoreExploreScroll('shelf');
          clearStoryAnchor('shelf');
        });
        return () => window.cancelAnimationFrame(frame);
      }
      window.scrollTo(0, 0);
      return;
    }
    if (view === 'search') {
      if (previous !== null && previous !== 'search') {
        window.scrollTo(0, 0);
      }
      return;
    }
    if (previous === 'shelf' || previous === 'search') {
      restoredScrollRef.current = false;
    }
  }, [view]);

  // T-FIX38b: coming back to Explore after a tab switch keeps the home place
  // where the kid left it, and returning from a story keeps the opened card
  // at the same height even when the Picked for you row changes height.
  useLayoutEffect(() => {
    if (view !== 'home' || restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    restoreExploreScroll('home');
    const frame = window.requestAnimationFrame(() => {
      restoreExploreScroll('home');
    });
    return () => window.cancelAnimationFrame(frame);
  }, [view]);

  useEffect(() => {
    if (view !== 'home' || !restoredScrollRef.current) return;
    clearStoryAnchor('home');
  }, [view]);

  // T-POLISH8b: Picked for you waits for a first read or heart, skips Today's
  // Discovery, and only shows cards with a real reason from the kid's trail.
  const trailSignals = useMemo(
    () => ({ readIds, favoriteIds: favorites, starIds: loadStarIds() }),
    [readIds, favorites, openArticleId],
  );
  // T-FIX19: the row keeps its three stories while the kid stays on Explore,
  // so a heart tapped by mistake can be tapped again to undo it. New picks are
  // worked out only when Explore opens again (fresh mount), a shelf, search or
  // favorites filter changes, or the kid comes back from a story.
  const [pickRound, setPickRound] = useState(0);
  const pickCacheRef = useRef<{ key: string; picks: TrailPick[] } | null>(null);
  const pickedForYou = useMemo(() => {
    const key = `${pickRound}:${discoveryId}`;
    const cached = pickCacheRef.current;
    if (cached && cached.key === key) return cached.picks;
    const picks = explorePicks({
      signals: trailSignals,
      excludeIds: [discoveryId],
      limit: TRAIL_PICK_LIMIT,
    });
    // A new kid has no picks yet, so never freeze an empty row.
    if (picks.length === 0) return picks;
    pickCacheRef.current = { key, picks };
    return picks;
  }, [pickRound, discoveryId, trailSignals]);

  const nextPickRound = useCallback(() => {
    setPickRound((round) => round + 1);
  }, []);

  const activeArticle = STARTER_ARTICLES.find(
    (article) => article.id === openArticleId,
  );

  // Let App count reading minutes and enforce the grown-up's daily limit.
  useEffect(() => {
    const reading = openArticleId !== null;
    onReadingChange(reading);
    return () => {
      if (reading) onReadingChange(false);
    };
  }, [openArticleId, onReadingChange]);

  useEffect(() => {
    if (readingBlocked) {
      setStoryPath((current) => (current.length === 0 ? current : []));
      nextPickRound();
    }
  }, [readingBlocked, nextPickRound]);

  const showArticle = useCallback(
    (
      id: string,
      reasonText?: string,
      silent = false,
      asHop = false,
      tapped?: HTMLElement | null,
    ) => {
      if (readingBlocked && onReadingBlocked()) return;
      if (!asHop) rememberStoryAnchor(id, view, tapped);
      if (!silent) playSound('story-open');
      void hapticTap();
      setTrailReason(
        reasonText ? { articleId: id, text: reasonText } : null,
      );
      setStoryPath((current) => {
        if (!asHop || current.length === 0) return [id];
        if (current[current.length - 1] === id) return current;
        return [...current, id];
      });
    },
    [readingBlocked, onReadingBlocked, view],
  );

  const openNextArticle = useCallback(
    (id: string) => showArticle(id, undefined, false, true),
    [showArticle],
  );

  // T-FIX16: Today's Discovery reuses this full story reader, so the kid's
  // "I read it!" tap counts toward shelves, badges and My Trophies.
  useEffect(() => {
    if (!requestedArticleId) return;
    showArticle(requestedArticleId, undefined, true);
    onRequestHandled();
  }, [requestedArticleId, onRequestHandled, showArticle]);

  // T-FIX58: save the read list before checking progress, so a new badge or
  // level card shows right over the open story.
  const markRead = useCallback(
    (id: string) => {
      const current = loadReadIds();
      const next = markStoryRead(current, id);
      if (next === current) return;
      saveReadIds(next);
      setReadIds(next);
      onProgressChange?.();
    },
    [onProgressChange],
  );

  // T-SCHOLAR1b: remember Scholar-version reads for the Deep Diver badge.
  const recordScholarRead = useCallback(
    (id: string) => {
      const current = loadScholarReadIds();
      const next = markScholarRead(current, id);
      if (next === current) return;
      saveScholarReadIds(next);
      onProgressChange?.();
    },
    [onProgressChange],
  );

  const surpriseMe = () => {
    if (readingBlocked && onReadingBlocked()) return;
    const onShelfPage = view === 'shelf';
    const { pick } = pickSurpriseFromStorage(Math.random, {
      category: onShelfPage && !favoritesOnly ? category : 'all',
      favoritesOnly: onShelfPage && favoritesOnly,
      favoriteIds: favorites,
      skipId: discoveryId,
    });
    showArticle(pick.article.id, trailReasonText(pick.reason));
  };

  // T-FIX24: Back or the reader's left button steps back one story at a time;
  // leaving the first story returns to Explore with fresh Trail picks.
  const stepBackArticle = useCallback(() => {
    if (storyPath.length <= 1) {
      setStoryPath([]);
      // T-FIX19: fresh picks once the kid is back on Explore.
      nextPickRound();
      return;
    }
    setStoryPath(storyPath.slice(0, -1));
  }, [storyPath, nextPickRound]);

  // Tab taps and the reading timer close the whole story trail at once.
  const closeArticle = useCallback(() => {
    setStoryPath([]);
    // T-FIX19: fresh picks once the kid is back on Explore.
    nextPickRound();
  }, [nextPickRound]);

  // T-FIX20: a new tab tap closes the open story through the overlay history
  // so the hidden story never reopens on Back. Only a fresh request acts, so
  // opening a story after a tab switch is never closed again.
  const handledCloseRequestRef = useRef(storyCloseRequest);
  useEffect(() => {
    if (storyCloseRequest === handledCloseRequestRef.current) return;
    handledCloseRequestRef.current = storyCloseRequest;
    if (openArticleId === null) return;
    closeArticle();
  }, [storyCloseRequest, openArticleId, closeArticle]);

  const toggleFavorite = (id: string) => {
    const wasSaved = favorites.includes(id);
    const next = wasSaved
      ? favorites.filter((saved) => saved !== id)
      : [...favorites, id];
    saveFavorites(next);
    setFavorites(next);
    playSound(wasSaved ? 'favorite-off' : 'favorite-on');
    void hapticTap();
    // T-FIX33: a pick that says "Because you liked <story>" must not keep the
    // name of a story the kid just un-hearted, so the row is worked out again.
    if (wasSaved && pickReasonNamesStory(pickedForYou, id)) nextPickRound();
  };

  const toggleShelfFavorites = () => {
    playSound('tap');
    void hapticTap();
    setShelfFavoritesOnly((current) => !current);
  };

  const leaveShelfPage = useCallback(() => {
    resetExploreShelfPage();
    rememberExploreFilters({
      view: 'home',
      category: 'all',
      favoritesOnly: false,
      shelfFavoritesOnly: false,
      query,
    });
    setCategory('all');
    setFavoritesOnly(false);
    setShelfFavoritesOnly(false);
    setView('home');
  }, [query]);

  const closeShelfPage = useCallback(() => {
    playSound('tap');
    void hapticTap();
    leaveShelfPage();
  }, [leaveShelfPage]);

  const leaveSearchPage = useCallback(() => {
    rememberExploreFilters({
      view: 'home',
      query: '',
    });
    setQuery('');
    setView('home');
    nextPickRound();
  }, [nextPickRound]);

  const closeSearchPage = useCallback(() => {
    playSound('tap');
    void hapticTap();
    leaveSearchPage();
  }, [leaveSearchPage]);

  // Tapping Explore on a shelf or on Search goes back to the shelves. With a
  // story open the same tap only closes the story, so one tap is one step.
  const handledHomeRequestRef = useRef(homeRequest);
  useEffect(() => {
    if (homeRequest === handledHomeRequestRef.current) return;
    handledHomeRequestRef.current = homeRequest;
    if (openArticleId !== null) return;
    if (view === 'search') leaveSearchPage();
    else if (view === 'shelf') leaveShelfPage();
  }, [homeRequest, openArticleId, view, leaveSearchPage, leaveShelfPage]);

  const openSearchPage = () => {
    playSound('tap');
    void hapticTap();
    rememberExploreScroll('home');
    clearStoryAnchor('home');
    resetExploreSearchPage();
    setSearchVisibleCount(EXPLORE_PAGE_SIZE);
    rememberExploreFilters({
      view: 'search',
      query: '',
      visibleCount: EXPLORE_PAGE_SIZE,
    });
    setQuery('');
    setRestoreSearchOnMount(false);
    focusSearchOnOpenRef.current = true;
    setView('search');
    nextPickRound();
  };

  const handleSearchFocus = useCallback(() => {
    focusSearchOnOpenRef.current = false;
  }, []);

  useOverlayHistory(
    view !== 'home',
    view === 'search' ? closeSearchPage : closeShelfPage,
  );

  const openShelfPage = (
    nextCategory: CategoryFilter,
    nextFavoritesOnly: boolean,
  ) => {
    playSound('tap');
    void hapticTap();
    rememberExploreScroll('home');
    clearStoryAnchor('home');
    resetExploreShelfPage();
    rememberExploreFilters({
      view: 'shelf',
      category: nextCategory,
      favoritesOnly: nextFavoritesOnly,
      shelfFavoritesOnly: false,
      query,
      visibleCount: EXPLORE_PAGE_SIZE,
    });
    setShelfVisibleCount(EXPLORE_PAGE_SIZE);
    setCategory(nextCategory);
    setFavoritesOnly(nextFavoritesOnly);
    setShelfFavoritesOnly(false);
    focusShelfTitleRef.current = true;
    setView('shelf');
    nextPickRound();
  };

  const clearSearch = () => {
    playSound('tap');
    setQuery('');
    nextPickRound();
    searchRef.current?.focus();
  };

  return (
    <>
      {view === 'home' ? (
        <div className="explore-home" data-explore-home>
          <DiscoveryHero
            discovery={discovery}
            onOpen={onOpenDiscovery}
            saved={favorites.includes(discovery.id)}
            onToggleFavorite={() => toggleFavorite(discovery.id)}
            onOpenSearch={openSearchPage}
            showSearch={isPhone}
            trophiesButton={
              isPhone ? (
                <TrophiesButton
                  level={levelNumber}
                  readerPicture={readerPicture}
                  onOpen={onOpenTrophies}
                  className="discovery-hero__trophies"
                />
              ) : null
            }
          />
          <div className="shelf" data-explore-shelf>
            <ExploreControls
              readIds={readIds}
              isPhone={isPhone}
              onOpenShelf={(id) => openShelfPage(id, false)}
              onSurprise={surpriseMe}
              onOpenFavorites={() => openShelfPage('all', true)}
              onOpenSearch={openSearchPage}
            />

            {pickedForYou.length > 0 && (
              <ExploreTrail
                isPhone={isPhone}
                pickedForYou={pickedForYou}
                favorites={favorites}
                readIds={readIds}
                onOpen={(id, reasonText, tapped) =>
                  showArticle(id, reasonText, false, false, tapped)
                }
                onToggleFavorite={toggleFavorite}
              />
            )}

            {isPhone && (
              <SurpriseCard hidden={false} onSurprise={surpriseMe} />
            )}

            <ExploreRows
              favoritesCount={favorites.length}
              readIds={readIds}
              onOpenFavorites={() => openShelfPage('all', true)}
              onOpenAll={() => openShelfPage('all', false)}
              showFavorites={isPhone}
            />
          </div>
        </div>
      ) : view === 'search' ? (
        <SearchPage
          inputRef={searchRef}
          query={query}
          onQueryChange={(value) => {
            setQuery(value);
            nextPickRound();
          }}
          onClear={clearSearch}
          onBack={closeSearchPage}
          focusOnOpen={focusSearchOnOpenRef.current}
          onFocusHandled={handleSearchFocus}
          readIds={readIds}
          readingLevel={readingLevel}
          trailSignals={trailSignals}
          restoreOnMount={restoreSearchOnMount}
          onOpenArticle={(articleId, tapped) =>
            showArticle(articleId, undefined, false, false, tapped)
          }
          onSurpriseMe={surpriseMe}
          onVisibleCountChange={setSearchVisibleCount}
        />
      ) : (
        <ShelfPage
          category={category}
          favoritesOnly={favoritesOnly}
          shelfFavoritesOnly={shelfFavoritesOnly}
          favorites={favorites}
          readIds={readIds}
          readingLevel={readingLevel}
          trailSignals={trailSignals}
          onBack={closeShelfPage}
          onOpenArticle={(articleId, tapped) =>
            showArticle(articleId, undefined, false, false, tapped)
          }
          onToggleFavorite={toggleFavorite}
          onToggleShelfFavorites={toggleShelfFavorites}
          onOpenOrrery={() => {
            playSound('space-open');
            void hapticTap();
            setOrreryOpen(true);
          }}
          onSurpriseMe={surpriseMe}
          onVisibleCountChange={setShelfVisibleCount}
          autoFocusTitle={focusShelfTitleRef.current}
        />
      )}

      <StoryReaderOverlay
        activeArticle={activeArticle}
        storyPath={storyPath}
        readingLevel={readingLevel}
        favorites={favorites}
        readIds={readIds}
        trailReason={
          activeArticle && trailReason?.articleId === activeArticle.id
            ? trailReason.text
            : null
        }
        previousArticleId={previousArticleId}
        onToggleFavorite={toggleFavorite}
        onMarkRead={markRead}
        onMarkScholarRead={recordScholarRead}
        onOpenArticle={openNextArticle}
        onStarEarned={onStarEarned}
        onProgressChange={onProgressChange}
        onBack={stepBackArticle}
        onGoHome={onGoHome}
      />

      {orreryOpen && (
        <ErrorBoundary variant="sheet" onBack={() => setOrreryOpen(false)}>
          <Suspense fallback={null}>
            <LazyOrrery onClose={() => setOrreryOpen(false)} />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  );
}
