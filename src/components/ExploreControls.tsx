import type { RefObject } from 'react';
import {
  Bank,
  Footprints,
  Gear,
  Globe,
  Heart,
  Heartbeat,
  Leaf,
  PawPrint,
  Planet,
  Shuffle,
  SquaresFour,
} from '@phosphor-icons/react';
import {
  EXPLORE_SHELVES,
  STARTER_ARTICLES,
  countByCategory,
  countReadByCategory,
  startedWithFavorites,
} from '../content/explore';
import { shelfColorStyle, type ShelfIcon, type ShelfId } from '../content/shelves';
import { copy, format } from '../i18n';
import { useScrollFade } from '../hooks/useScrollFade';
import { ExploreSearch } from './ExploreSearch';

const SHELF_ICONS = {
  PawPrint,
  Planet,
  Bank,
  Footprints,
  Heartbeat,
  Leaf,
  Gear,
  Globe,
} as const satisfies Record<ShelfIcon, unknown>;

/** T-POLISH17: every chip uses one format. Until the kid reads a story the
 * chips show shelf sizes (`15 stories`); after that every chip, empty ones too,
 * shows the same `2 of 15` read count so no chip looks unfinished. */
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

type ExploreControlsProps = {
  isPhone: boolean;
  searchRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  onSearchFocus: () => void;
  onClear: () => void;
  favoritesCount: number;
  readIds: string[];
  onOpenAll: () => void;
  onOpenShelf: (id: ShelfId) => void;
  onOpenFavorites: () => void;
  onSurprise: () => void;
};

/**
 * T-POLISH17: Explore search, shelf chips and actions. Phones put Surprise me
 * beside the search box and My favorites right after All in the shelf row so
 * the first story card fits above the bottom bar. Tablets put both buttons
 * beside the search box, above the 5-up shelf grid.
 * T-NEW7a: every chip opens its own list page, so none stays picked on home.
 */
export function ExploreControls({
  isPhone,
  searchRef,
  query,
  onQueryChange,
  onSearchFocus,
  onClear,
  favoritesCount,
  readIds,
  onOpenAll,
  onOpenShelf,
  onOpenFavorites,
  onSurprise,
}: ExploreControlsProps) {
  const anyRead = readIds.length > 0;
  // T-KID1: phones keep My favorites last in the shelf row until a start that
  // already has a saved heart, so topic shelves show sooner for a new kid.
  const favoritesAfterAll = startedWithFavorites();
  const { wrapRef: catsWrapRef, rowRef: catsRef } = useScrollFade<HTMLDivElement>(
    isPhone,
    [readIds, favoritesCount],
  );

  const search = (
    <ExploreSearch
      inputRef={searchRef}
      query={query}
      onQueryChange={onQueryChange}
      onSearchFocus={onSearchFocus}
      onClear={onClear}
    />
  );

  const surpriseButton = (
    <button
      type="button"
      className="wb-btn wb-btn--ghost shelf__surprise"
      data-surprise-me
      aria-label={copy.explore.surpriseMe}
      onClick={onSurprise}
    >
      <Shuffle weight="duotone" aria-hidden="true" focusable="false" />
      <span>{copy.explore.surpriseMe}</span>
    </button>
  );

  const favoritesButton = (
    <button
      type="button"
      className="wb-btn wb-btn--ghost shelf__fav-filter"
      onClick={onOpenFavorites}
    >
      <Heart weight="bold" aria-hidden="true" focusable="false" />
      <span>{copy.explore.favorites}</span>
      {favoritesCount > 0 && (
        <span className="shelf__fav-count">{favoritesCount}</span>
      )}
    </button>
  );

  const favoritesChip = isPhone ? (
    <button
      type="button"
      className="shelf-fav-chip shelf__fav-filter"
      onClick={onOpenFavorites}
    >
      <span className="shelf-cat__mark wb-medallion" aria-hidden="true">
        <Heart weight="bold" focusable="false" />
      </span>
      <span className="shelf-cat__body">
        <span className="shelf-cat__label">{copy.explore.favorites}</span>
        {favoritesCount > 0 && (
          <span className="shelf-cat__count shelf__fav-count">
            {favoritesCount}
          </span>
        )}
      </span>
    </button>
  ) : null;

  return (
    <>
      <div className="shelf__search-row">
        {search}
        {!isPhone && favoritesButton}
        {surpriseButton}
      </div>

      <div
        className="shelf-scroll-wrap shelf__cats-wrap"
        ref={catsWrapRef}
        data-fade-left="false"
        data-fade-right="false"
      >
        <div
          className="shelf__cats"
          ref={catsRef}
          role="group"
          aria-label={copy.explore.categoriesLabel}
        >
          <button
            type="button"
            className="shelf-cat"
            style={shelfColorStyle('all')}
            data-category="all"
            onClick={onOpenAll}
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

          {favoritesAfterAll && favoritesChip}

          {EXPLORE_SHELVES.map((shelf) => {
            const id = shelf.id;
            const Icon = SHELF_ICONS[shelf.icon];

            return (
              <button
                key={id}
                type="button"
                className="shelf-cat"
                style={shelfColorStyle(id)}
                data-category={id}
                onClick={() => onOpenShelf(id)}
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

          {!favoritesAfterAll && favoritesChip}
        </div>
      </div>
    </>
  );
}
