import { useAutoAnimate } from '@formkit/auto-animate/react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowRight,
  Bank,
  CheckCircle,
  Footprints,
  Heart,
  MagnifyingGlass,
  PawPrint,
  Planet,
  Shuffle,
  Sparkle,
  SquaresFour,
  X,
} from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import {
  EXPLORE_CATEGORIES,
  STARTER_ARTICLES,
  articlePhotoSrc,
  countByCategory,
  countReadByCategory,
  emptySearchHelp,
  filterArticles,
  loadFavorites,
  loadReadIds,
  loadScholarReadIds,
  loadStarIds,
  markScholarRead,
  markStoryRead,
  saveFavorites,
  saveReadIds,
  saveScholarReadIds,
  type ExploreCategory,
} from '../content/explore';
import {
  TRAIL_PICK_LIMIT,
  explorePicks,
  pickReasonNamesStory,
  pickSurpriseFromStorage,
  trailReasonText,
  tryAgainStories,
  type TrailPick,
} from '../content/recommend';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  loadProgress,
  loadWelcomeSeenDay,
  saveWelcomeSeenDay,
  welcomeForDay,
} from '../content/progress';
import { localDateKey } from '../storage/readingLog';
import { ErrorBoundary } from './ErrorBoundary';
import { ArticleReader, StoryHistoryStep } from './ArticleReader';
import {
  clearStoryAnchor,
  rememberStoryAnchor,
  restoreExploreScroll,
} from './explorePlace';
import { RexMascot } from './RexMascot';
import type { ReadingLevel } from '../storage/preferences';

const CATEGORY_ICONS = {
  animals: PawPrint,
  space: Planet,
  history: Bank,
  dinosaurs: Footprints,
} as const;

type CategoryFilter = ExploreCategory | 'all';

/** New kids see the shelf size (`5 stories`), never a zero count. */
/**
 * T-POLISH16b: every chip uses one format. Until the kid reads a story the
 * chips show shelf sizes (`15 stories`); after that every chip, empty ones too,
 * shows the same `2 of 15` read count so no chip looks unfinished.
 */
function shelfProgressLabel(
  current: number,
  total: number,
  anyRead: boolean,
): string {
  if (anyRead) {
    return format(copy.explore.shelfReadProgress, { current, total });
  }
  return total === 1
    ? copy.explore.shelfStory
    : format(copy.explore.shelfStories, { total });
}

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
  onReadingBlocked: () => void;
  /** T-FIX22: lets the header star update while a story stays open. */
  onStarEarned?: () => void;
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
  requestedArticleId,
  onRequestHandled,
  discoveryId,
  storyCloseRequest = 0,
  onSearchActiveChange,
}: ExploreShelfProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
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
  // T-PROG4a: once-a-day welcome note, dismissed with one tap, never a nag.
  const [welcome, setWelcome] = useState<{
    stories: number;
    nextMessage: string | null;
  } | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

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

  // T-FIX38b: coming back to Explore after a tab switch puts the shelf back
  // where the kid left it, and returning from a story keeps the opened card
  // at the same height even when the Picked for you row changes height.
  useLayoutEffect(() => {
    restoreExploreScroll();
  }, []);

  useEffect(() => {
    clearStoryAnchor();
  }, []);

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
    // The story modal restores body scrolling in its own cleanup, so run once
    // more after it closes to be sure the shelf lands in place.
    restoreExploreScroll();
    const frame = window.requestAnimationFrame(() => {
      restoreExploreScroll();
      clearStoryAnchor();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openArticleId]);

  useEffect(() => {
    const today = localDateKey();
    const decision = welcomeForDay(loadWelcomeSeenDay(), today);
    if (decision === 'seen') return;
    saveWelcomeSeenDay(today);
    if (decision !== 'show') return;
    let cancelled = false;
    void loadProgress()
      .then((report) => {
        if (cancelled || report.stats.stories.total <= 0) return;
        setWelcome({
          stories: report.stats.stories.total,
          nextMessage: report.nextBadge?.message ?? null,
        });
      })
      .catch(() => {
        // A calm extra; a storage hiccup never interrupts Explore.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const results = useMemo(
    () =>
      filterArticles({
        query,
        category,
        favoritesOnly,
        favorites,
        readingLevel,
      }),
    [query, category, favoritesOnly, favorites, readingLevel],
  );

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

  // T-FIX33: an empty search on a shelf or in My favorites says why and offers
  // a way back to All, but only when the same words do find stories there.
  const emptyHelp = useMemo(
    () =>
      results.length === 0
        ? emptySearchHelp({
            query,
            category,
            favoritesOnly,
            favorites,
            readingLevel,
          })
        : null,
    [results.length, query, category, favoritesOnly, favorites, readingLevel],
  );

  // Empty search suggestions stay available to a new kid too (T-FIX17), and
  // T-FIX33 keeps them on the shelf the kid is looking at.
  const tryPicks = useMemo(
    () => tryAgainStories(trailSignals, category, TRAIL_PICK_LIMIT),
    [trailSignals, category],
  );

  const hasFilter =
    query.trim().length > 0 || category !== 'all' || favoritesOnly;

  // T-POLISH16b: while the search box has text, Today's Discovery and the
  // Welcome Back card step aside so results start right under the search box.
  const searching = query.trim().length > 0;
  const anyRead = readIds.length > 0;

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
      if (readingBlocked) {
        onReadingBlocked();
        return;
      }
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

  const markRead = useCallback((id: string) => {
    setReadIds((current) => {
      const next = markStoryRead(current, id);
      if (next === current) return current;
      saveReadIds(next);
      return next;
    });
  }, []);

  // T-SCHOLAR1b: remember Scholar-version reads for the Deep Diver badge.
  const recordScholarRead = useCallback((id: string) => {
    const current = loadScholarReadIds();
    const next = markScholarRead(current, id);
    if (next !== current) saveScholarReadIds(next);
  }, []);

  const surpriseMe = () => {
    if (readingBlocked) {
      onReadingBlocked();
      return;
    }
    const { pick } = pickSurpriseFromStorage(Math.random, {
      category,
      favoritesOnly,
      favoriteIds: favorites,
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

  return (
    <div className="shelf" data-explore-shelf>
      {welcome && !searching && (
        <aside
          className="shelf-welcome"
          data-shelf-welcome
          aria-labelledby="shelf-welcome-title"
        >
          <span
            className="shelf-welcome__mark wb-medallion wb-medallion--brass"
            aria-hidden="true"
          >
            <Sparkle weight="duotone" focusable="false" />
          </span>
          <div className="shelf-welcome__body">
            <p className="shelf-welcome__title" id="shelf-welcome-title">
              {copy.explore.welcome.title}
            </p>
            <p className="shelf-welcome__line" data-welcome-stories>
              {welcome.stories === 1
                ? copy.explore.welcome.storyRead
                : format(copy.explore.welcome.storiesRead, {
                    count: welcome.stories,
                  })}
            </p>
            {welcome.nextMessage && (
              <p className="shelf-welcome__next" data-welcome-next>
                {welcome.nextMessage}
              </p>
            )}
          </div>
          <button
            type="button"
            className="wb-btn wb-btn--ghost shelf-welcome__dismiss"
            data-welcome-dismiss
            aria-label={copy.app.closeOverlay}
            onClick={() => {
              playSound('tap');
              void hapticTap();
              setWelcome(null);
            }}
          >
            <X weight="bold" aria-hidden="true" focusable="false" />
          </button>
        </aside>
      )}

      <form
        className="shelf__search"
        role="search"
        onSubmit={(event) => event.preventDefault()}
      >
        <label className="sr-only" htmlFor="explore-search">
          {copy.explore.searchLabel}
        </label>
        <MagnifyingGlass
          className="shelf__search-icon"
          weight="bold"
          aria-hidden="true"
          focusable="false"
        />
        <input
          ref={searchRef}
          id="explore-search"
          className="shelf__search-input"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder={copy.explore.searchPlaceholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            nextPickRound();
          }}
        />
        {query && (
          <button
            type="button"
            className="shelf__search-clear wb-btn wb-btn--ghost"
            aria-label={copy.explore.clearSearch}
            onClick={clearSearch}
          >
            <X weight="bold" aria-hidden="true" focusable="false" />
          </button>
        )}
      </form>

      <div className="shelf__cats" role="group" aria-label={copy.explore.categoriesLabel}>
        <button
          type="button"
          className="shelf-cat"
          data-category="all"
          data-active={category === 'all'}
          aria-pressed={category === 'all'}
          onClick={() => {
            playSound('tap');
            void hapticTap();
            setCategory('all');
            // T-FIX21: a shelf and My favorites never hide each other's stories.
            setFavoritesOnly(false);
            nextPickRound();
          }}
        >
          <span className="shelf-cat__mark wb-medallion" aria-hidden="true">
            <SquaresFour weight="duotone" focusable="false" />
          </span>
          <span className="shelf-cat__body">
            <span className="shelf-cat__label">
              {copy.explore.allSubjects}
            </span>
            <span className="shelf-cat__count" data-shelf-read-progress="all">
              {shelfProgressLabel(
                readIds.length,
                STARTER_ARTICLES.length,
                anyRead,
              )}
            </span>
          </span>
        </button>

        {EXPLORE_CATEGORIES.map((id) => {
          const Icon = CATEGORY_ICONS[id];

          return (
            <button
              key={id}
              type="button"
              className="shelf-cat"
              data-category={id}
              data-active={category === id}
              aria-pressed={category === id}
              onClick={() => {
                playSound('tap');
                void hapticTap();
                setCategory(id);
                // T-FIX21: picking a shelf shows every story on it, so My
                // favorites turns off instead of stacking a second filter.
                setFavoritesOnly(false);
                nextPickRound();
              }}
            >
              <span className="shelf-cat__mark wb-medallion" aria-hidden="true">
                <Icon weight="duotone" focusable="false" />
              </span>
              <span className="shelf-cat__body">
                <span className="shelf-cat__label">
                  {copy.explore.categories[id]}
                </span>
                <span
                  className="shelf-cat__count"
                  data-shelf-read-progress={id}
                >
                  {shelfProgressLabel(
                    countReadByCategory(readIds, id),
                    countByCategory(id),
                    anyRead,
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="shelf__bar">
        <button
          type="button"
          className="wb-btn wb-btn--ghost shelf__fav-filter"
          data-active={favoritesOnly}
          aria-pressed={favoritesOnly}
          onClick={() => {
            playSound('tap');
            void hapticTap();
            // T-FIX21: My favorites shows every saved story, so the shelf goes
            // back to All. Turning a shelf on later turns favorites off.
            setFavoritesOnly((current) => !current);
            setCategory('all');
            nextPickRound();
          }}
        >
          <Heart
            weight={favoritesOnly ? 'fill' : 'duotone'}
            aria-hidden="true"
            focusable="false"
          />
          <span>{copy.explore.favorites}</span>
          {favorites.length > 0 && (
            <span className="shelf__fav-count">{favorites.length}</span>
          )}
        </button>

        <button
          type="button"
          className="wb-btn wb-btn--ghost shelf__surprise"
          data-surprise-me
          onClick={surpriseMe}
        >
          <Shuffle
            weight="duotone"
            aria-hidden="true"
            focusable="false"
          />
          <span>{copy.explore.surpriseMe}</span>
        </button>
      </div>

      {!hasFilter && pickedForYou.length > 0 && (
        <section
          className="shelf-trail"
          data-picked-for-you
          aria-labelledby="shelf-trail-label"
        >
          <p className="shelf-trail__label" id="shelf-trail-label">
            {copy.explore.pickedForYou}
          </p>
          <ul className="shelf-trail__list">
            {pickedForYou.map((pick) => {
              const article = pick.article;
              const reasonText = trailReasonText(pick.reason);
              const saved = favorites.includes(article.id);

              return (
                <li
                  key={article.id}
                  className="shelf-trail-card"
                  data-trail-card={article.id}
                  data-category={article.category}
                >
                  <button
                    type="button"
                    className="shelf-trail-card__open"
                    data-trail-open={article.id}
                    aria-haspopup="dialog"
                    onClick={(event) =>
                      showArticle(
                        article.id,
                        reasonText,
                        false,
                        false,
                        event.currentTarget,
                      )
                    }
                  >
                    <span className="shelf-trail-card__media">
                      <img
                        className="shelf-trail-card__photo"
                        src={articlePhotoSrc(article)}
                        alt=""
                        width="800"
                        height="533"
                        loading="lazy"
                        decoding="async"
                        style={photoFocusStyle(article)}
                        data-trail-photo={article.id}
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
                    <span className="shelf-trail-card__badge">
                      {copy.explore.categories[article.category]}
                    </span>
                    <span className="shelf-trail-card__title">
                      {article.title}
                    </span>
                    <span
                      className="shelf-trail-card__reason"
                      data-trail-reason
                    >
                      {reasonText}
                    </span>
                    <span className="shelf-trail-card__more" aria-hidden="true">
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
                    data-trail-favorite={article.id}
                    aria-pressed={saved}
                    aria-label={
                      saved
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
                      weight={saved ? 'fill' : 'duotone'}
                      aria-hidden="true"
                      focusable="false"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {results.length > 0 && (
        <p className="shelf__results" data-shelf-results aria-live="polite">
          {results.length === 1
            ? copy.explore.resultOne
            : format(copy.explore.results, { count: results.length })}
        </p>
      )}

      {results.length === 0 ? (
        <div className="shelf__empty" data-shelf-empty>
          <RexMascot pose="magnifying" className="rex--empty" />
          <p data-shelf-empty-note>
            {favoritesOnly && !query && category === 'all'
              ? copy.explore.favoritesEmpty
              : emptyHelp?.kind === 'favorites'
                ? format(copy.explore.noFavoriteMatches, {
                    query: query.trim(),
                  })
                : emptyHelp?.kind === 'shelf'
                  ? format(copy.explore.noShelfMatches, {
                      query: query.trim(),
                      shelf: copy.explore.categories[
                        emptyHelp.category
                      ].toLowerCase(),
                    })
                  : copy.explore.noResults}
          </p>
          {emptyHelp && (
            <button
              type="button"
              className="wb-btn wb-btn--ghost shelf__empty-search-all"
              data-shelf-search-all
              onClick={searchAllStories}
            >
              <MagnifyingGlass
                weight="bold"
                aria-hidden="true"
                focusable="false"
              />
              <span>{copy.explore.searchAllStories}</span>
            </button>
          )}
          {tryPicks.length > 0 && (
            <div className="shelf__try" data-shelf-try>
              <ul className="shelf__try-list">
                {tryPicks.map(({ article }) => (
                  <li key={article.id}>
                    <button
                      type="button"
                      className="wb-btn wb-btn--ghost shelf__try-card"
                      data-shelf-try-card={article.id}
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
                      <span className="shelf__try-media" aria-hidden="true">
                        <img
                          src={articlePhotoSrc(article)}
                          alt=""
                          width="800"
                          height="533"
                          loading="lazy"
                          decoding="async"
                          style={photoFocusStyle(article)}
                        />
                      </span>
                      <span className="shelf__try-body">
                        <span className="shelf__try-badge">
                          {copy.explore.categories[article.category]}
                        </span>
                        <span className="shelf__try-title">
                          {article.title}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button
            type="button"
            className="wb-btn wb-btn--ghost shelf__empty-surprise"
            data-shelf-empty-surprise
            onClick={surpriseMe}
          >
            <Shuffle weight="duotone" aria-hidden="true" focusable="false" />
            <span>{copy.explore.surpriseMe}</span>
          </button>
        </div>
      ) : (
        <ul className="shelf__grid" ref={gridRef}>
          {results.map((article) => (
            <li
              key={article.id}
              className="shelf-card"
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
                    src={articlePhotoSrc(article)}
                    alt=""
                    width="800"
                    height="533"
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
                <span className="shelf-card__hook">{article.hook}</span>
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
            onClose={stepBackArticle}
          />
        </ErrorBoundary>
      )}
      {activeArticle &&
        storyPath.slice(1).map((id, index) => (
          <StoryHistoryStep key={`${index}-${id}`} onBack={stepBackArticle} />
        ))}
    </div>
  );
}
