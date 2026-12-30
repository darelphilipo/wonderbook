import { useLayoutEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Heart,
  Planet,
  Shuffle,
} from '@phosphor-icons/react';
import {
  STARTER_ARTICLES,
  countByCategory,
  countReadByCategory,
} from '../content/explore';
import type { TrailSignals } from '../content/recommend';
import { shelfById, shelfColorStyle } from '../content/shelves';
import { copy, format } from '../i18n';
import { useExploreList } from '../hooks/useExploreList';
import type { CategoryFilter } from './ExploreSearch';
import { ExploreEmptySearch } from './ExploreSearch';
import { ShelfTopStrip } from './PhoneTopStrip';
import { RingPhoto } from './RingPhoto';
import { StoryGrid } from './StoryGrid';
import { loadExploreVisibleCount } from './explorePlace';
import type { ReadingLevel } from '../storage/preferences';
import { useKeepScrollOnResize } from '../hooks/useKeepScrollOnResize';
import { usePhoneLayout } from '../hooks/usePhoneLayout';

type ShelfPageProps = {
  category: CategoryFilter;
  favoritesOnly: boolean;
  shelfFavoritesOnly: boolean;
  favorites: string[];
  readIds: string[];
  readingLevel: ReadingLevel;
  trailSignals: TrailSignals;
  onBack: () => void;
  onOpenArticle: (articleId: string, tapped: HTMLElement | null) => void;
  onToggleFavorite: (articleId: string) => void;
  onToggleShelfFavorites: () => void;
  onOpenOrrery: () => void;
  onSurpriseMe: () => void;
  onVisibleCountChange: (count: number) => void;
  /** T-NEW8a: focus the title on a fresh open, not after a tab return. */
  autoFocusTitle: boolean;
};

/** The right side of the ring is off the screen and the sheet can cover its
 * bottom, so the yellow runs from the bottom left up to the right edge. */
const SHELF_RING_SEEN = { from: 225, sweep: 150 };

/**
 * T-NEW7a: one shelf, All stories or My favorites as its own page inside
 * Explore. The window scrolls, the old header and bottom bar stay, and Back
 * is the one exit. T-NEW7b adds the ring photo on shelf pages only.
 */
export function ShelfPage({
  category,
  favoritesOnly,
  shelfFavoritesOnly,
  favorites,
  readIds,
  readingLevel,
  trailSignals,
  onBack,
  onOpenArticle,
  onToggleFavorite,
  onToggleShelfFavorites,
  onOpenOrrery,
  onSurpriseMe,
  onVisibleCountChange,
  autoFocusTitle,
}: ShelfPageProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const isPhone = usePhoneLayout();
  useKeepScrollOnResize();
  const keepScrollRef = useRef<number | null>(null);
  const list = useExploreList({
    query: '',
    shelf: favoritesOnly ? 'all' : category,
    favoritesOnly: favoritesOnly || shelfFavoritesOnly,
    favorites,
    readingLevel,
    initialVisibleCount: loadExploreVisibleCount('shelf'),
  });

  useLayoutEffect(() => {
    if (autoFocusTitle) titleRef.current?.focus({ preventScroll: true });
  }, [autoFocusTitle]);

  useLayoutEffect(() => {
    onVisibleCountChange(list.visibleCount);
  }, [list.visibleCount, onVisibleCountChange]);

  // Adding cards never moves the page. Keep the exact scroll spot after Show
  // more adds its next 24 cards below.
  useLayoutEffect(() => {
    if (keepScrollRef.current === null) return;
    const scrollY = keepScrollRef.current;
    keepScrollRef.current = null;
    window.scrollTo(0, scrollY);
  }, [list.visibleCount]);

  const isPlainPage = favoritesOnly || category === 'all';
  const isSpacePage = !favoritesOnly && category === 'space';
  const isShelfPage = !favoritesOnly && category !== 'all';
  const shelfHasFavorite =
    isShelfPage &&
    STARTER_ARTICLES.some(
      (article) =>
        article.category === category && favorites.includes(article.id),
    );
  const showFavoritesToggle =
    isShelfPage && (shelfHasFavorite || shelfFavoritesOnly);
  const showSurprise = !favoritesOnly || list.total > 0;
  const title = favoritesOnly
    ? copy.explore.favorites
    : category === 'all'
      ? copy.explore.allStories
      : copy.explore.categories[category];
  const totalOnPage = favoritesOnly
    ? STARTER_ARTICLES.filter((article) => favorites.includes(article.id))
        .length
    : category === 'all'
      ? STARTER_ARTICLES.length
      : countByCategory(category);
  const readOnPage = favoritesOnly
    ? STARTER_ARTICLES.filter(
        (article) =>
          favorites.includes(article.id) && readIds.includes(article.id),
      ).length
    : category === 'all'
      ? STARTER_ARTICLES.filter((article) => readIds.includes(article.id))
          .length
      : countReadByCategory(readIds, category);
  const photoStory = isPlainPage
    ? undefined
    : STARTER_ARTICLES.find(
        (article) => article.id === shelfById(category)?.photoStory,
      );
  const done = totalOnPage > 0 ? readOnPage / totalOnPage : 0;

  const showMoreResults = () => {
    keepScrollRef.current = window.scrollY;
    list.showMore();
  };

  return (
    <div className="shelf-page" data-explore-shelf data-shelf-page>
      {!isPhone && (
        <ShelfTopStrip
          color={
            isPlainPage
              ? 'var(--bg-header)'
              : shelfColorStyle(category)['--cat-dark']
          }
        />
      )}
      <header
        className={`shelf-page__top${
          isPlainPage ? ' shelf-page__top--plain' : ''
        }`}
        style={isPlainPage ? undefined : shelfColorStyle(category)}
        data-shelf-page-top
      >
        <button
          type="button"
          className="shelf-page__back"
          data-shelf-back
          aria-label={copy.explore.back}
          onClick={onBack}
        >
          <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
        </button>
        {photoStory && (
          <div className="shelf-page__ring" data-shelf-ring>
            <RingPhoto
              photo={photoStory}
              size={268}
              done={done}
              seenArc={SHELF_RING_SEEN}
            />
          </div>
        )}
        <div className="shelf-page__head">
          <h2
            className="shelf-page__title"
            id="shelf-page-title"
            ref={titleRef}
            tabIndex={-1}
            data-shelf-page-title
          >
            {title}
          </h2>
          <p className="shelf-page__count" data-shelf-read-count>
            {format(copy.explore.shelfReadCount, {
              current: readOnPage,
              total: totalOnPage,
            })}
          </p>
        </div>
      </header>

      <div className="shelf-page__sheet">
        {(showSurprise || showFavoritesToggle) && (
          <div className="shelf-page__actions" data-shelf-page-actions>
            {showSurprise && (
              <button
                type="button"
                className="wb-btn wb-btn--gold shelf-page__surprise"
                data-surprise-me
                aria-label={copy.explore.surpriseMe}
                onClick={onSurpriseMe}
              >
                <Shuffle
                  weight="bold"
                  aria-hidden="true"
                  focusable="false"
                />
                <span>{copy.explore.surpriseMe}</span>
              </button>
            )}
            {showFavoritesToggle && (
              <button
                type="button"
                className="wb-btn wb-btn--ghost shelf-page__favorites"
                data-shelf-favorites-toggle
                aria-pressed={shelfFavoritesOnly}
                onClick={onToggleShelfFavorites}
              >
                <Heart
                  weight={shelfFavoritesOnly ? 'fill' : 'bold'}
                  aria-hidden="true"
                  focusable="false"
                />
                <span>{copy.explore.favorites}</span>
              </button>
            )}
          </div>
        )}

        {isSpacePage && list.total > 0 && (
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
              onClick={onOpenOrrery}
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

        {list.total > 0 && (
          <p className="shelf__results" data-shelf-results aria-live="polite">
            {list.total === 1
              ? copy.explore.resultOne
              : format(copy.explore.results, { count: list.total })}
          </p>
        )}

        {list.total === 0 ? (
          <ExploreEmptySearch
            category={favoritesOnly ? 'all' : category}
            favoritesOnly={favoritesOnly || shelfFavoritesOnly}
            trailSignals={trailSignals}
            onOpenArticle={onOpenArticle}
          />
        ) : (
          <StoryGrid
            shownResults={list.shownResults}
            matchLines={list.matchLines}
            favorites={favorites}
            readIds={readIds}
            motionOn={favoritesOnly}
            bigSmall
            hasMoreResults={list.total > list.visibleCount}
            onOpen={onOpenArticle}
            onToggleFavorite={onToggleFavorite}
            onShowMore={showMoreResults}
          />
        )}
      </div>
    </div>
  );
}
