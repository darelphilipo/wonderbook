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
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { preloadStory } from '../content/storyLoader';
import { usePhoneLayout } from '../hooks/usePhoneLayout';
import { useExploreList } from '../hooks/useExploreList';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { ErrorBoundary } from './ErrorBoundary';
import { ArticleReader, StoryHistoryStep } from './ArticleReader';
import { DiscoveryHero } from './DiscoveryHero';
import { ExploreControls } from './ExploreControls';
import { ExploreRows } from './ExploreRows';
import { ExploreEmptySearch, type CategoryFilter } from './ExploreSearch';
import { ExploreTrail } from './ExploreTrail';
import { ShelfPage } from './ShelfPage';
import { StoryGrid } from './StoryGrid';
import { SurpriseCard } from './SurpriseCard';
import {
  EXPLORE_PAGE_SIZE,
  clearStoryAnchor,
  loadExploreFilters,
  loadExploreVisibleCount,
  rememberExploreFilters,
  rememberExploreScroll,
  rememberStoryAnchor,
  resetExploreShelfPage,
  restoreExploreScroll,
  type ExploreView,
} from './explorePlace';
import { lazyPart } from '../platform/lazyPart';
import type { ReadingLevel } from '../storage/preferences';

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
}: ExploreShelfProps) {
  const isPhone = usePhoneLayout();
  // T-FIX49: come back from another tab on the same page, shelf, My favorites
  // switch and search words instead of resetting to the home part.
  const [initialFilters] = useState(loadExploreFilters);
  const [initialHomeCount] = useState(() => loadExploreVisibleCount('home'));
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
  const focusShelfTitleRef = useRef(initialFilters.view !== 'shelf');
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
  // T-PREP3a: list rules (search index, filters, matching lines, Show more)
  // live in useExploreList. Scroll keeping stays here.
  const {
    shownResults,
    total,
    matchLines,
    loading: searchPending,
    searchIndex,
    searchSettled,
    matchLinesWaiting,
    visibleCount,
    showMore,
    onSearchFocus,
  } = useExploreList({
    query,
    shelf: 'all',
    favoritesOnly: false,
    favorites,
    readingLevel,
    initialVisibleCount: initialHomeCount,
  });
  // T-SCALE7: adding cards never moves the page; keepScrollRef holds the spot.
  const keepScrollRef = useRef<number | null>(null);

  useEffect(() => {
    rememberExploreFilters({
      view,
      category,
      favoritesOnly,
      shelfFavoritesOnly,
      query,
      visibleCount: view === 'home' ? visibleCount : shelfVisibleCount,
    });
  }, [
    view,
    category,
    favoritesOnly,
    shelfFavoritesOnly,
    query,
    visibleCount,
    shelfVisibleCount,
  ]);

  // T-SCALE7: adding cards never moves the page. Keep the exact scroll spot
  // after Show more adds its 24 cards below.
  useLayoutEffect(() => {
    if (keepScrollRef.current === null) return;
    const scrollY = keepScrollRef.current;
    keepScrollRef.current = null;
    window.scrollTo(0, scrollY);
  }, [visibleCount]);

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

  const searchQueryOn = query.trim().length > 0;
  const hasMoreResults = total > visibleCount;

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
    if (previous === 'shelf') {
      restoredScrollRef.current = false;
    }
  }, [view]);

  // T-FIX38b: coming back to Explore after a tab switch keeps the home place
  // where the kid left it, and returning from a story keeps the opened card
  // at the same height even when the Picked for you row changes height.
  // T-FIX49: with search words restored, wait for the search index so the
  // scroll target lands on the full result list instead of a shorter fallback.
  // T-FIX53: also wait for the matching sentences, since swapping a hook for
  // a sentence changes card heights and would shift the restored scroll.
  useLayoutEffect(() => {
    if (view !== 'home' || restoredScrollRef.current) return;
    if (searchQueryOn && (!searchSettled || matchLinesWaiting)) return;
    restoredScrollRef.current = true;
    restoreExploreScroll('home');
  }, [
    view,
    searchQueryOn,
    searchSettled,
    matchLinesWaiting,
    matchLines,
  ]);

  useEffect(() => {
    if (view !== 'home' || !restoredScrollRef.current) return;
    clearStoryAnchor('home');
  }, [
    view,
    searchQueryOn,
    searchSettled,
    matchLinesWaiting,
    matchLines,
  ]);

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

  const closeShelfPage = useCallback(() => {
    playSound('tap');
    void hapticTap();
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

  useOverlayHistory(view === 'shelf', closeShelfPage);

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

  // T-FIX33: the way out of an empty search keeps the words and focuses the
  // search box so the kid can try again.
  const searchAllStories = () => {
    playSound('tap');
    void hapticTap();
    nextPickRound();
    searchRef.current?.focus();
  };

  const clearSearch = () => {
    playSound('tap');
    setQuery('');
    nextPickRound();
    searchRef.current?.focus();
  };

  const showMoreResults = () => {
    playSound('tap');
    void hapticTap();
    keepScrollRef.current = window.scrollY;
    showMore();
  };

  return (
    <>
      {view === 'home' ? (
        <>
          {!searchQueryOn && (
            <DiscoveryHero
              discovery={discovery}
              onOpen={onOpenDiscovery}
              saved={favorites.includes(discovery.id)}
              onToggleFavorite={() => toggleFavorite(discovery.id)}
            />
          )}
          <div className="shelf" data-explore-shelf>
            <ExploreControls
              searchRef={searchRef}
              query={query}
              onQueryChange={(value) => {
                setQuery(value);
                nextPickRound();
              }}
              onSearchFocus={onSearchFocus}
              onClear={clearSearch}
              readIds={readIds}
              onOpenShelf={(id) => openShelfPage(id, false)}
            />

            {!searchQueryOn && pickedForYou.length > 0 && (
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

            <SurpriseCard hidden={searchQueryOn} onSurprise={surpriseMe} />

            {!searchQueryOn && (
              <ExploreRows
                favoritesCount={favorites.length}
                readIds={readIds}
                onOpenFavorites={() => openShelfPage('all', true)}
                onOpenAll={() => openShelfPage('all', false)}
              />
            )}

            {searchQueryOn && (
              <>
                {total > 0 && (
                  <p
                    className="shelf__results"
                    data-shelf-results
                    aria-live="polite"
                  >
                    {total === 1
                      ? copy.explore.resultOne
                      : format(copy.explore.results, { count: total })}
                  </p>
                )}

                {total === 0 ? (
                  searchPending ? null : (
                    <ExploreEmptySearch
                      query={query}
                      category="all"
                      favoritesOnly={false}
                      favorites={favorites}
                      readingLevel={readingLevel}
                      searchIndex={searchIndex}
                      trailSignals={trailSignals}
                      onOpenArticle={(articleId, tapped) =>
                        showArticle(articleId, undefined, false, false, tapped)
                      }
                      onSearchAll={searchAllStories}
                      onSurpriseMe={surpriseMe}
                    />
                  )
                ) : (
                  <StoryGrid
                    shownResults={shownResults}
                    matchLines={matchLines}
                    favorites={favorites}
                    readIds={readIds}
                    motionOn={false}
                    hasMoreResults={hasMoreResults}
                    onOpen={(articleId, tapped) =>
                      showArticle(articleId, undefined, false, false, tapped)
                    }
                    onToggleFavorite={toggleFavorite}
                    onShowMore={showMoreResults}
                  />
                )}
              </>
            )}
          </div>
        </>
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

      {activeArticle && (
        <ErrorBoundary
          resetKey={activeArticle.id}
          variant="story"
          onBack={stepBackArticle}
        >
          <ArticleReader
            article={activeArticle}
            readingLevel={readingLevel}
            isFavorite={favorites.includes(activeArticle.id)}
            isRead={readIds.includes(activeArticle.id)}
            trailReason={
              trailReason?.articleId === activeArticle.id
                ? trailReason.text
                : null
            }
            previousArticleId={previousArticleId}
            onToggleFavorite={() => toggleFavorite(activeArticle.id)}
            onMarkRead={markRead}
            onMarkScholarRead={recordScholarRead}
            onOpenArticle={openNextArticle}
            onStarEarned={onStarEarned}
            onProgressChange={onProgressChange}
            onClose={stepBackArticle}
          />
        </ErrorBoundary>
      )}
      {activeArticle &&
        storyPath.slice(1).map((id, index) => (
          <StoryHistoryStep key={`${index}-${id}`} onBack={stepBackArticle} />
        ))}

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
