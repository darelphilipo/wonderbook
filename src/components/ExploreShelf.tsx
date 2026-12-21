import { useAutoAnimate } from '@formkit/auto-animate/react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ArrowClockwise,
  ArrowLeft,
  ArrowRight,
  Bank,
  CaretDown,
  CheckCircle,
  CursorClick,
  Footprints,
  Heart,
  MagnifyingGlass,
  MagnifyingGlassPlus,
  NotePencil,
  PawPrint,
  Planet,
  QuestionMark,
  Ruler,
  Shuffle,
  Sparkle,
  SquaresFour,
  Star,
  X,
} from '@phosphor-icons/react';
import {
  EXPLORE_CATEGORIES,
  READER_FONT_SCALES,
  READER_RELATED_COUNT,
  STARTER_ARTICLES,
  articlePhotoAlt,
  articlePhotoSrc,
  countByCategory,
  countReadByCategory,
  earnStar,
  emptySearchHelp,
  filterArticles,
  hasEarnedStar,
  loadFavorites,
  loadReadIds,
  loadReaderSettings,
  loadScholarReadIds,
  loadStarIds,
  markScholarRead,
  markStoryRead,
  quizForTier,
  readerBody,
  relatedStories,
  saveFavorites,
  saveReadIds,
  saveReaderSettings,
  saveScholarReadIds,
  type ExploreArticle,
  type ExploreCategory,
  type QuizQuestion,
} from '../content/explore';
import {
  TRAIL_PICK_LIMIT,
  explainStory,
  explorePicks,
  loadTrailSignals,
  pickReasonNamesStory,
  pickSurpriseFromStorage,
  trailReasonText,
  tryAgainStories,
  type TrailPick,
} from '../content/recommend';
import { copy, format } from '../i18n';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  loadProgress,
  loadWelcomeSeenDay,
  saveWelcomeSeenDay,
  welcomeForDay,
} from '../content/progress';
import { localDateKey } from '../storage/readingLog';
import { Modal } from './Modal';
import { ErrorBoundary, crashIfRequested } from './ErrorBoundary';
import {
  clearStoryAnchor,
  rememberStoryAnchor,
  restoreExploreScroll,
} from './explorePlace';
import { PhotoLightbox } from './PhotoLightbox';
import { RexMascot } from './RexMascot';
import { StoryFactCard } from './StoryFactCard';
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

/**
 * T-FIX24: one Back step per Keep exploring hop. The reader Modal owns the
 * entry for the first story; each hop mounts one invisible step so Back walks
 * back through the story trail one story at a time.
 */
function StoryHistoryStep({ onBack }: { onBack: () => void }) {
  useOverlayHistory(true, onBack);
  return null;
}

function photoFocusStyle(article: ExploreArticle): CSSProperties | undefined {
  return article.photoFocus
    ? { objectPosition: article.photoFocus }
    : undefined;
}

/** Digit numbers in plain text, commas ignored, so `2,430` matches `2430`. */
function numberTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  for (const match of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    tokens.add(Number(match[0].replace(/,/g, '')).toString());
  }
  return tokens;
}

function normalizedWords(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * T-POLISH16a: Quick facts skips any bullet that repeats a number already
 * shown in the size_it_up ruler row, or repeats the whole ruler sentence,
 * so neither block says the same thing twice.
 */
function factsWithoutSizeRepeats(article: ExploreArticle): string[] {
  const sizeText = article.size_it_up ?? '';
  const sizeNumbers = numberTokens(sizeText);
  const sizePhrase = normalizedWords(sizeText);
  if (!sizePhrase) return article.facts;
  const kept = article.facts.filter((fact) => {
    const factPhrase = normalizedWords(fact);
    if (factPhrase && sizePhrase.includes(factPhrase)) return false;
    for (const number of numberTokens(fact)) {
      if (sizeNumbers.has(number)) return false;
    }
    return true;
  });
  return kept.length > 0 ? kept : article.facts;
}

type ArticleReaderProps = {
  article: ExploreArticle;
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
  onClose: () => void;
};

function ArticleReader({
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
  onClose,
}: ArticleReaderProps) {
  crashIfRequested('story');
  const [scaleIndex, setScaleIndex] = useState<number>(
    () => loadReaderSettings().scaleIndex,
  );
  const [sizeOpen, setSizeOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [storyRead, setStoryRead] = useState(isRead);
  const [scholarPreview, setScholarPreview] = useState(false);
  const [factCardOpen, setFactCardOpen] = useState(false);
  const [factCardSaved, setFactCardSaved] = useState(false);
  const [weirdOpen, setWeirdOpen] = useState(false);
  const sizeRef = useRef<HTMLDivElement>(null);
  const sizeToggleRef = useRef<HTMLButtonElement>(null);
  const readRef = useRef(isRead);
  const readerRef = useRef<HTMLDivElement>(null);
  const readerTier: ReadingLevel = scholarPreview ? 'scholar' : readingLevel;
  const showScholarOffer =
    readingLevel === 'explorer' && storyRead && !scholarPreview;

  // T-FIX13: the kid's own tap on "I read it!" marks the story read. The list
  // only grows, so a finished story never goes back to unread.
  const markReadNow = useCallback(() => {
    if (readRef.current) return;
    readRef.current = true;
    setStoryRead(true);
    // T-SCHOLAR1b: a story finished in Scholar mode counts for Deep Diver.
    if (readerTier === 'scholar') onMarkScholarRead(article.id);
    playSound('celebration');
    onMarkRead(article.id);
  }, [article.id, onMarkRead, onMarkScholarRead, readerTier]);

  // A story swap should not leave the text-size popover or a photo lightbox
  // open over the new one.
  useEffect(() => {
    readRef.current = isRead;
    setStoryRead(isRead);
    setSizeOpen(false);
    setPhotoOpen(false);
    setScholarPreview(false);
    setFactCardOpen(false);
    setFactCardSaved(false);
    setWeirdOpen(false);
  }, [article.id]);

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
    setScaleIndex(next);
    saveReaderSettings({ scaleIndex: next });
  };

  const lastScale = READER_FONT_SCALES.length - 1;
  const clampedScale = Math.min(Math.max(scaleIndex, 0), lastScale);
  const scale = READER_FONT_SCALES[clampedScale];

  // T-SCHOLAR1a: let an Explorer kid peek at the richer version in the same
  // reader, then jump back to the top without changing the saved level.
  const tryScholarVersion = () => {
    playSound('tap');
    void hapticTap();
    const body = readerRef.current?.closest<HTMLElement>('[data-modal-body]');
    // T-SCHOLAR1b: trying the Scholar version counts as a Scholar read.
    onMarkScholarRead(article.id);
    setScholarPreview(true);
    window.requestAnimationFrame(() => {
      body?.scrollTo({ top: 0 });
    });
  };

  const favoriteLabel = isFavorite
    ? format(copy.explore.removeFavorite, { title: article.title })
    : format(copy.explore.saveFavorite, { title: article.title });

  const trailSignals = loadTrailSignals();
  // T-FIX24: never offer a hop straight back to the story just left while
  // other stories can fill the two next-read cards.
  const avoidPrevious = previousArticleId ? [previousArticleId] : [];
  let related = relatedStories(article, READER_RELATED_COUNT, avoidPrevious);
  if (related.length === 0 && previousArticleId) {
    related = relatedStories(article);
  }
  const nextPicks = related.map((next) => ({
    article: next,
    reasonText: trailReasonText(explainStory(next, trailSignals).reason),
  }));
  const quizQuestions = quizForTier(article, readerTier);
  const weirdFact = article.weird_but_true?.trim();
  const quickFacts = factsWithoutSizeRepeats(article);
  // T-READER3a: a story with chunk_headings shows each short heading right
  // above its paragraph; a story without them keeps the single body paragraph.
  const chunkHeadings = (article.chunk_headings ?? [])
    .map((heading) => heading.trim())
    .filter(Boolean);
  const chunkParagraphs = readerBody(article, readerTier)
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const chunkedBody =
    chunkHeadings.length > 0 && chunkParagraphs.length > 0
      ? chunkParagraphs.map((text, index) => ({
          heading: chunkHeadings[index] ?? '',
          text,
        }))
      : null;

  return (
    <>
      <Modal
        variant="page"
        labelledBy="article-reader-title"
        onClose={onClose}
        resetKey={article.id}
        barClassName="reader__bar"
        topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-reader-back
            onClick={() => {
              playSound('tap');
              onClose();
            }}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.readerBack}</span>
          </button>

          <div className="reader__bar-tools">
            <button
              type="button"
              className="reader__tool"
              data-reader-favorite
              aria-pressed={isFavorite}
              aria-label={favoriteLabel}
              onClick={onToggleFavorite}
            >
              <Heart
                weight={isFavorite ? 'fill' : 'duotone'}
                aria-hidden="true"
                focusable="false"
              />
            </button>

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
                <span aria-hidden="true">Aa</span>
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
          </div>
        </div>
      }
    >
      <div
        ref={readerRef}
        className="reader"
        data-reader-scholar={scholarPreview ? 'true' : 'false'}
        style={{ '--reader-scale': scale } as CSSProperties}
      >
        <button
          type="button"
          className="reader__hero reader__hero--zoom"
          data-reader-photo-open
          aria-haspopup="dialog"
          aria-label={format(copy.explore.openPhoto, {
            title: article.title,
          })}
          onClick={() => {
            playSound('tap');
            void hapticTap();
            setPhotoOpen(true);
          }}
        >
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
        </button>
        <div className="story-column">
          <p
            className="overlay__eyebrow reader__eyebrow"
            data-reader-eyebrow
            data-category={article.category}
          >
            {copy.explore.categories[article.category]}
          </p>
          <h2
            className="overlay__title reader__title"
            id="article-reader-title"
          >
            {article.title}
          </h2>
          <p className="reader__hook">{article.hook}</p>
          {trailReason && (
            <p className="reader__reason" data-reader-reason>
              {trailReason}
            </p>
          )}

          <div className="reader__text" data-reader-text data-reader-tier={readerTier}>
            {chunkedBody ? (
              <div
                className="overlay__body reader__body reader__chunks"
                data-reader-body
              >
                {chunkedBody.map((section, index) => (
                  <div
                    key={`${article.id}-chunk-${index}`}
                    className="reader__chunk"
                    data-reader-chunk
                  >
                    {section.heading && (
                      <h3
                        className="reader__chunk-heading"
                        data-reader-chunk-heading
                      >
                        {section.heading}
                      </h3>
                    )}
                    <p className="reader__chunk-text">{section.text}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="overlay__body reader__body" data-reader-body>
                {readerBody(article, readerTier)}
              </p>
            )}

          <div className="reader__facts" data-reader-facts>
            <p className="story__facts-label">{copy.explore.factsLabel}</p>
            <ul className="story__facts">
              {article.size_it_up?.trim() && (
                <li
                  className="story__fact reader__size-it-up"
                  data-reader-size-it-up
                >
                  <span
                    className="reader__size-it-up-icon"
                    aria-hidden="true"
                  >
                    <Ruler weight="duotone" focusable="false" />
                  </span>
                  <span>{article.size_it_up.trim()}</span>
                </li>
              )}
              {quickFacts.map((fact) => (
                <li key={fact} className="story__fact">
                  {fact}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {weirdFact && (
          <section className="reader__weird" data-reader-weird>
            <button
              type="button"
              className="reader__weird-toggle"
              data-reader-weird-toggle
              aria-expanded={weirdOpen}
              aria-controls="reader-weird-fact"
              onClick={() => {
                playSound('tap');
                void hapticTap();
                setWeirdOpen((open) => !open);
              }}
            >
              <span
                className="wb-medallion reader__weird-mark"
                aria-hidden="true"
              >
                <Sparkle weight="duotone" focusable="false" />
              </span>
              <span className="reader__weird-label" data-reader-weird-label>
                {copy.explore.weirdLabel}
              </span>
              <CaretDown
                className="reader__weird-caret"
                weight="bold"
                aria-hidden="true"
                focusable="false"
                data-reader-weird-caret
              />
            </button>
            {weirdOpen && (
              <p
                className="reader__weird-text"
                id="reader-weird-fact"
                data-reader-weird-text
              >
                {weirdFact}
              </p>
            )}
          </section>
        )}

        {article.glossary && article.glossary.length > 0 && (
          <section
            className="reader__glossary"
            data-reader-glossary
            aria-label={copy.explore.wordToKnow}
          >
            <div className="reader__glossary-body">
              <p className="reader__glossary-label" data-reader-glossary-label>
                {copy.explore.wordToKnow}
              </p>
              <dl className="reader__glossary-list">
                {article.glossary.map((entry) => (
                  <div
                    key={entry.word}
                    className="reader__glossary-item"
                    data-glossary-word={entry.word}
                  >
                    <dt className="reader__glossary-word">{entry.word}</dt>
                    <dd className="reader__glossary-meaning">{entry.meaning}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <RexMascot pose="peeking" className="rex--glossary" />
          </section>
        )}

        {article.mystery?.trim() && (
          <section
            className="reader__mystery"
            data-reader-mystery
            aria-label={copy.explore.mysteryLabel}
          >
            <span
              className="wb-medallion reader__mystery-mark"
              aria-hidden="true"
            >
              <QuestionMark weight="duotone" focusable="false" />
            </span>
            <div className="reader__mystery-body">
              <p className="reader__mystery-label" data-reader-mystery-label>
                {copy.explore.mysteryLabel}
              </p>
              <p className="reader__mystery-text" data-reader-mystery-text>
                {article.mystery.trim()}
              </p>
            </div>
          </section>
        )}

        {quizQuestions.length > 0 && (
          <QuickQuiz
            key={`${article.id}-${readerTier}`}
            articleId={article.id}
            questions={quizQuestions}
            onStarEarned={onStarEarned}
          />
        )}

        {/* T-FIX13: a kid's own tap finishes the story, right above the next reads. */}
        <section
          className="reader__read-it"
          data-reader-read-it
          data-story-read={storyRead ? 'true' : 'false'}
          aria-label={copy.explore.readItButton}
        >
          {storyRead ? (
            <p
              className="reader__read-it-done"
              data-read-it-done
              role="status"
              aria-live="polite"
            >
              <CheckCircle
                className="reader__read-it-check"
                weight="fill"
                aria-hidden="true"
                focusable="false"
              />
              <span>{copy.explore.readItDone}</span>
            </p>
          ) : (
            <button
              type="button"
              className="wb-btn wb-btn--gold reader__read-it-btn"
              data-read-it
              onClick={markReadNow}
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
        </section>

        {/* T9c-3a: the story hands a ready-made card to the Field Notebook. */}
        <section className="reader__fact-card" data-reader-fact-card>
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__fact-card-btn"
            data-make-fact-card
            aria-haspopup="dialog"
            onClick={() => {
              playSound('tap');
              void hapticTap();
              setFactCardOpen(true);
            }}
          >
            <NotePencil weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.factCardButton}</span>
          </button>
          {factCardSaved && (
            <p
              className="reader__fact-card-saved"
              role="status"
              data-story-fact-card-saved
            >
              <CheckCircle
                weight="fill"
                aria-hidden="true"
                focusable="false"
              />
              <span>{copy.explore.factCardSaved}</span>
            </p>
          )}
        </section>

        {showScholarOffer && (
          <section className="reader__scholar" data-reader-scholar-offer>
            <button
              type="button"
              className="wb-btn wb-btn--ghost reader__scholar-btn"
              data-try-scholar
              onClick={tryScholarVersion}
            >
              <span>{copy.explore.tryScholar}</span>
            </button>
          </section>
        )}

        {nextPicks.length > 0 && (
          <section
            className="reader__next"
            data-reader-next
            aria-labelledby="reader-next-label"
          >
            <p
              className="reader__next-label"
              id="reader-next-label"
              data-reader-next-label
            >
              {copy.explore.keepExploring}
            </p>
            <ul className="reader__next-list">
              {nextPicks.map(({ article: next, reasonText }) => (
                <li key={next.id}>
                  <button
                    type="button"
                    className="reader__next-card"
                    data-reader-next-story={next.id}
                    onClick={() => onOpenArticle(next.id)}
                  >
                    <span
                      className="reader__next-badge"
                      data-category={next.category}
                    >
                      {copy.explore.categories[next.category]}
                    </span>
                    <span className="reader__next-title">{next.title}</span>
                    {next.hook.trim().endsWith('?') && (
                      <span
                        className="reader__next-hook"
                        data-reader-next-hook
                      >
                        {next.hook.trim()}
                      </span>
                    )}
                    <span
                      className="reader__next-reason"
                      data-reader-next-reason
                    >
                      {reasonText}
                    </span>
                    <span
                      className="reader__next-more"
                      data-reader-next-more
                    >
                      {copy.explore.openStory}
                      <ArrowRight
                        weight="bold"
                        aria-hidden="true"
                        focusable="false"
                      />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        </div>
      </div>
      </Modal>

      {factCardOpen && (
        <StoryFactCard
          article={article}
          onClose={() => setFactCardOpen(false)}
          onSaved={() => setFactCardSaved(true)}
        />
      )}

      {photoOpen && (
        <PhotoLightbox
          article={article}
          onClose={() => setPhotoOpen(false)}
        />
      )}
    </>
  );
}

/** One retry always changes the order so a kid never just replays positions. */
function shuffleChoices(previous: number[]): number[] {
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
function QuickQuiz({
  articleId,
  questions,
  onStarEarned,
}: {
  articleId: string;
  questions: QuizQuestion[];
  onStarEarned?: () => void;
}) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [orders, setOrders] = useState<number[][]>(() =>
    questions.map((question) => question.choices.map((_, index) => index)),
  );
  const [earnedNow, setEarnedNow] = useState(false);
  const [starSaved, setStarSaved] = useState(() => hasEarnedStar(articleId));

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
        <div className="reader__quiz-done" data-quiz-done>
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
