import { useAutoAnimate } from '@formkit/auto-animate/react';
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
  ArrowRight,
  CheckCircle,
  Heart,
  Planet,
} from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import {
  STARTER_ARTICLES,
  articleThumbSrc,
  filterArticleMatches,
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
import { shelfColorStyle } from '../content/shelves';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { loadStory, preloadStory } from '../content/storyLoader';
import {
  isStoryTextOnlyMatch,
  matchingStorySentence,
  type SentenceMatch,
} from '../content/searchMatch';
import { usePhoneLayout } from '../hooks/usePhoneLayout';
import { useStorySearch } from '../hooks/useStorySearch';
import { ErrorBoundary } from './ErrorBoundary';
import { ArticleReader, StoryHistoryStep } from './ArticleReader';
import { ExploreControls } from './ExploreControls';
import { ExploreEmptySearch, type CategoryFilter } from './ExploreSearch';
import { ExploreTrail } from './ExploreTrail';
import {
  EXPLORE_PAGE_SIZE,
  clearStoryAnchor,
  loadExploreFilters,
  rememberExploreFilters,
  rememberStoryAnchor,
  restoreExploreScroll,
} from './explorePlace';
import { WelcomeCard } from './WelcomeCard';
import { lazyPart } from '../platform/lazyPart';
import type { ReadingLevel } from '../storage/preferences';

const LazyOrrery = lazyPart(() =>
  import('./Orrery').then((module) => ({ default: module.Orrery })),
);

/**
 * Explore shelf: search, jewel category grid, story cards and a local Favorites
 * shelf. Nothing is fetched at runtime: stories ship in the bundle, so this
 * works with the radio off. The compact reader is Back-aware, keeps one Back
 * button on the left plus a favorite heart and a small `Aa` size popover on the
 * right; the reading level comes from the grown-up's setup, so no Explorer /
 * Scholar row eats the top of the phone screen. Tapping the hero photo opens
 * the T5b-2 photo zoom lightbox; the Days Old mini-activity lives in My
 * Trophies (T-POLISH6); Read Aloud arrives in T5b-3.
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
  /** Bumped when the kid taps a tab while a story is open (T-FIX20). */
  storyCloseRequest?: number;
  /**
   * T-POLISH16b: tells App to tuck Today's Discovery away while the kid is
   * typing in search, so results start right under the search box.
   */
  onSearchActiveChange?: (active: boolean) => void;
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
  storyCloseRequest = 0,
  onSearchActiveChange,
}: ExploreShelfProps) {
  const isPhone = usePhoneLayout();
  // T-FIX49: come back from another tab on the same shelf, My favorites
  // switch and search words instead of resetting the list to All.
  const [initialFilters] = useState(loadExploreFilters);
  const [query, setQuery] = useState(initialFilters.query);
  const [searchWanted, setSearchWanted] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [category, setCategory] = useState<CategoryFilter>(
    initialFilters.category,
  );
  const [favoritesOnly, setFavoritesOnly] = useState(
    initialFilters.favoritesOnly,
  );
  // T-SCALE7: show 24 cards at a time. A new shelf, search or favorites filter
  // starts at 24 again, while coming back from a story keeps how many were
  // shown. The list is kept for the current app session like the filters.
  const filterKey = `${category}|${favoritesOnly}|${query.trim()}`;
  const [pageState, setPageState] = useState(() => ({
    key: `${initialFilters.category}|${initialFilters.favoritesOnly}|${initialFilters.query.trim()}`,
    count: Math.max(EXPLORE_PAGE_SIZE, initialFilters.visibleCount),
  }));
  const visibleCount =
    pageState.key === filterKey ? pageState.count : EXPLORE_PAGE_SIZE;
  const keepScrollRef = useRef<number | null>(null);
  // A shelf picked earlier starts at 24 again when the kid comes back to it.
  useEffect(() => {
    setPageState((current) =>
      current.key === filterKey
        ? current
        : { key: filterKey, count: EXPLORE_PAGE_SIZE },
    );
  }, [filterKey]);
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
  const [welcomeRefreshKey, setWelcomeRefreshKey] = useState(0);

  // T-MOTION1: the story grid only glides while a kid un-hearts stories in
  // My favorites with no search typed. Shelf switches, search typing and
  // Picked for you stay still. The library follows reduced motion, and the
  // guard below keeps the enable switch from overriding it.
  const gridMotionOn = favoritesOnly && query.trim().length === 0;
  const [gridRef, setGridMotion] = useAutoAnimate<HTMLUListElement>({
    duration: 220,
    easing: 'ease-out',
  });
  // Disable in a layout effect so a shelf tap turns motion off before the
  // list swaps, then enable after the filter's own render has settled.
  useLayoutEffect(() => {
    if (!gridMotionOn) setGridMotion(false);
  }, [gridMotionOn, setGridMotion]);
  useEffect(() => {
    if (!gridMotionOn) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setGridMotion(true);
  }, [gridMotionOn, setGridMotion]);

  useEffect(() => {
    rememberExploreFilters({ query, category, favoritesOnly, visibleCount });
  }, [query, category, favoritesOnly, visibleCount]);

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
      restoreExploreScroll();
      restoreAfterCloseRef.current = true;
    }
    wasOpenRef.current = isOpen;
  }, [openArticleId]);

  useEffect(() => {
    if (!restoreAfterCloseRef.current) return;
    restoreAfterCloseRef.current = false;
    // T-FIX46: a story read since the card opened updates its count and Next
    // line as soon as the kid comes back to Explore.
    setWelcomeRefreshKey((key) => key + 1);
    // The story modal restores body scrolling in its own cleanup, so run once
    // more after it closes to be sure the shelf lands in place.
    restoreExploreScroll();
    const frame = window.requestAnimationFrame(() => {
      restoreExploreScroll();
      clearStoryAnchor();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openArticleId]);

  // T-SCALE2b-3c: load the reading level's search index only once the kid
  // taps the search box or there is already text in it.
  const searchQueryOn = query.trim().length > 0;
  const { index: searchIndex, settled: searchSettled } = useStorySearch(
    readingLevel,
    searchWanted || searchQueryOn,
    searchAttempt,
  );

  const matchedResults = useMemo(
    () =>
      filterArticleMatches({
        query,
        category,
        favoritesOnly,
        favorites,
        readingLevel,
        searchIndex,
      }),
    [query, category, favoritesOnly, favorites, readingLevel, searchIndex],
  );
  const results = useMemo(
    () => matchedResults.map((item) => item.article),
    [matchedResults],
  );
  const shownResults = results.slice(0, visibleCount);
  const hasMoreResults = results.length > visibleCount;

  // T-FIX53: for the first 10 results that matched only in facts, word
  // meanings or story text, load the cached story file and show one matching
  // sentence on the card in place of the hook. Until it loads (or if no
  // sentence is found) the hook stays, so the card keeps its size.
  const matchCandidates = useMemo(
    () =>
      searchQueryOn
        ? matchedResults
            .filter((item) => isStoryTextOnlyMatch(item.matchedFields))
            .slice(0, 10)
            .map((item) => ({
              id: item.article.id,
              fields: item.matchedFields,
            }))
        : [],
    [matchedResults, searchQueryOn],
  );
  const matchKey = `${readingLevel}|${query.trim().toLowerCase()}|${matchCandidates
    .map((candidate) => candidate.id)
    .join(',')}`;
  const [matchState, setMatchState] = useState<{
    key: string;
    lines: Record<string, SentenceMatch>;
  }>({ key: '', lines: {} });

  useEffect(() => {
    if (matchCandidates.length === 0) {
      setMatchState((current) =>
        current.key === '' && Object.keys(current.lines).length === 0
          ? current
          : { key: '', lines: {} },
      );
      return;
    }
    let cancelled = false;
    const key = matchKey;
    Promise.all(
      matchCandidates.map(async ({ id, fields }) => {
        try {
          const story = await loadStory(id);
          return [
            id,
            matchingStorySentence(
              story,
              query,
              readingLevel,
              fields,
            ),
          ] as const;
        } catch {
          return [id, null] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      const lines: Record<string, SentenceMatch> = {};
      for (const [id, line] of entries) {
        if (line) lines[id] = line;
      }
      setMatchState({ key, lines });
    });
    return () => {
      cancelled = true;
    };
  }, [matchKey, matchCandidates, query, readingLevel]);

  const matchLines =
    matchState.key === matchKey ? matchState.lines : null;

  // T-FIX38b: coming back to Explore after a tab switch puts the shelf back
  // where the kid left it, and returning from a story keeps the opened card
  // at the same height even when the Picked for you row changes height.
  // T-FIX49: with search words restored, wait for the search index so the
  // scroll target lands on the full result list instead of a shorter fallback.
  // T-FIX53: also wait for the matching sentences, since swapping a hook for
  // a sentence changes card heights and would shift the restored scroll.
  const restoredScrollRef = useRef(false);
  const matchLinesWaiting =
    searchQueryOn && matchCandidates.length > 0 && matchLines === null;
  useLayoutEffect(() => {
    if (restoredScrollRef.current) return;
    if (searchQueryOn && (!searchSettled || matchLinesWaiting)) return;
    restoredScrollRef.current = true;
    restoreExploreScroll();
  }, [searchQueryOn, searchSettled, matchLinesWaiting, matchLines]);

  useEffect(() => {
    if (!restoredScrollRef.current) return;
    clearStoryAnchor();
  }, [searchQueryOn, searchSettled, matchLinesWaiting, matchLines]);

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

  const hasFilter =
    query.trim().length > 0 || category !== 'all' || favoritesOnly;

  // T-POLISH16b: while the search box has text, Today's Discovery and the
  // Welcome Back card step aside so results start right under the search box.
  const searching = searchQueryOn;
  // T-SCALE2b-3c: wait for the index instead of flashing "Nothing found" when
  // the quick match has no hits yet.
  const searchPending = searching && !searchSettled && results.length === 0;

  useEffect(() => {
    onSearchActiveChange?.(searching);
  }, [searching, onSearchActiveChange]);

  useEffect(
    () => () => {
      onSearchActiveChange?.(false);
    },
    [onSearchActiveChange],
  );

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
      if (!asHop) rememberStoryAnchor(id, tapped);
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
    [readingBlocked, onReadingBlocked],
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
    const { pick } = pickSurpriseFromStorage(Math.random, {
      category,
      favoritesOnly,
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

  // T-FIX33: the way out of a shelf or My favorites that hides the matches.
  // The words the kid typed stay, so the results they wanted appear at once.
  const searchAllStories = () => {
    playSound('tap');
    void hapticTap();
    setCategory('all');
    setFavoritesOnly(false);
    nextPickRound();
    searchRef.current?.focus();
  };

  const clearSearch = () => {
    playSound('tap');
    setQuery('');
    nextPickRound();
    searchRef.current?.focus();
  };

  const pickShelf = (id: CategoryFilter) => {
    playSound('tap');
    void hapticTap();
    setCategory(id);
    // T-FIX21: picking a shelf shows every story on it, so My favorites turns
    // off instead of stacking a second filter.
    setFavoritesOnly(false);
    nextPickRound();
  };

  const toggleFavoritesFilter = () => {
    playSound('tap');
    void hapticTap();
    // T-FIX21: My favorites shows every saved story, so the shelf goes back to
    // All. Turning a shelf on later turns favorites off.
    setFavoritesOnly((current) => !current);
    setCategory('all');
    nextPickRound();
  };

  const showMoreResults = () => {
    playSound('tap');
    void hapticTap();
    keepScrollRef.current = window.scrollY;
    setPageState({
      key: filterKey,
      count: visibleCount + EXPLORE_PAGE_SIZE,
    });
  };

  return (
    <div className="shelf" data-explore-shelf>
      <WelcomeCard hidden={searching} refreshKey={welcomeRefreshKey} />

      <ExploreControls
        isPhone={isPhone}
        searchRef={searchRef}
        query={query}
        onQueryChange={(value) => {
          setQuery(value);
          nextPickRound();
        }}
        onSearchFocus={() => {
          setSearchWanted(true);
          if (searchSettled && !searchIndex) {
            setSearchAttempt((count) => count + 1);
          }
        }}
        onClear={clearSearch}
        category={category}
        favoritesOnly={favoritesOnly}
        favoritesCount={favorites.length}
        readIds={readIds}
        onPickAll={() => pickShelf('all')}
        onPickShelf={pickShelf}
        onToggleFavorites={toggleFavoritesFilter}
        onSurprise={surpriseMe}
      />

      {!hasFilter && pickedForYou.length > 0 && (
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

      {/* T15: the Space shelf leads with the lazy Solar System Orrery. It sits
          above the count so the result count joins directly to the grid. */}
      {category === 'space' &&
        !favoritesOnly &&
        !searching &&
        results.length > 0 && (
          <section
            className="orrery-entry"
            data-orrery-entry
            style={shelfColorStyle('space')}
            aria-labelledby="orrery-entry-title"
          >
            <span
              className="wb-medallion orrery-entry__mark"
              aria-hidden="true"
            >
              <Planet weight="duotone" focusable="false" />
            </span>
            <div className="orrery-entry__body">
              <h2 className="orrery-entry__title" id="orrery-entry-title">
                {copy.orrery.title}
              </h2>
              <p className="orrery-entry__line">{copy.orrery.entryLine}</p>
            </div>
            <button
              type="button"
              className="wb-btn orrery-entry__open"
              data-orrery-open
              onClick={() => {
                playSound('tap');
                void hapticTap();
                setOrreryOpen(true);
              }}
            >
              <span>{copy.orrery.open}</span>
              <ArrowRight
                weight="bold"
                aria-hidden="true"
                focusable="false"
              />
            </button>
          </section>
        )}

      {results.length > 0 && (
        <p
          className="shelf__results"
          data-shelf-results
          aria-live="polite"
          hidden={isPhone && !hasFilter}
        >
          {results.length === 1
            ? copy.explore.resultOne
            : format(copy.explore.results, { count: results.length })}
        </p>
      )}

      {results.length === 0 ? (
        searchPending ? null : (
          <ExploreEmptySearch
            query={query}
            category={category}
            favoritesOnly={favoritesOnly}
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
        <>
          <ul className="shelf__grid" ref={gridRef}>
            {shownResults.map((article) => (
            <li
              key={article.id}
              className="shelf-card"
              style={shelfColorStyle(article.category)}
              data-article-card={article.id}
              data-category={article.category}
            >
              <button
                type="button"
                className="shelf-card__open"
                data-article-open={article.id}
                aria-haspopup="dialog"
                onClick={(event) =>
                  showArticle(
                    article.id,
                    undefined,
                    false,
                    false,
                    event.currentTarget,
                  )
                }
              >
                <span className="shelf-card__media">
                  <img
                    className="shelf-card__photo"
                    src={articleThumbSrc(article)}
                    alt=""
                    width="400"
                    height="267"
                    loading="lazy"
                    decoding="async"
                    style={photoFocusStyle(article)}
                    data-article-photo={article.id}
                  />
                  {readIds.includes(article.id) && (
                    <span
                      className="shelf-read-stamp"
                      data-read-stamp={article.id}
                      aria-hidden="true"
                    >
                      <CheckCircle weight="fill" focusable="false" />
                      <span>{copy.explore.readStamp}</span>
                    </span>
                  )}
                </span>
                <span className="shelf-card__badge">
                  {copy.explore.categories[article.category]}
                </span>
                <span className="shelf-card__title">{article.title}</span>
                {matchLines?.[article.id] ? (
                  <span
                    className="shelf-card__hook"
                    data-search-match={article.id}
                  >
                    {matchLines[article.id].before}
                    <strong>{matchLines[article.id].match}</strong>
                    {matchLines[article.id].after}
                  </span>
                ) : (
                  <span className="shelf-card__hook">{article.hook}</span>
                )}
                <span className="shelf-card__more" aria-hidden="true">
                  {copy.explore.openStory}
                  <ArrowRight weight="bold" focusable="false" />
                </span>
                {readIds.includes(article.id) && (
                  <span className="sr-only">
                    {copy.explore.readStampSpoken}
                  </span>
                )}
              </button>

              <button
                type="button"
                className="wb-btn wb-btn--ghost shelf-card__fav"
                data-favorite-toggle={article.id}
                aria-pressed={favorites.includes(article.id)}
                aria-label={
                  favorites.includes(article.id)
                    ? format(copy.explore.removeFavorite, {
                        title: article.title,
                      })
                    : format(copy.explore.saveFavorite, {
                        title: article.title,
                      })
                }
                onClick={() => toggleFavorite(article.id)}
              >
                <Heart
                  weight={
                    favorites.includes(article.id) ? 'fill' : 'duotone'
                  }
                  aria-hidden="true"
                  focusable="false"
                />
              </button>
            </li>
            ))}
          </ul>
          {hasMoreResults && (
            <div className="shelf__more-row">
              <button
                type="button"
                className="wb-btn wb-btn--ghost shelf__more"
                data-show-more
                onClick={showMoreResults}
              >
                {copy.explore.showMore}
              </button>
            </div>
          )}
        </>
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
    </div>
  );
}
