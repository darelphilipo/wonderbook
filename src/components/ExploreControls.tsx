import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';
import {
  Bank,
  Footprints,
  Heart,
  PawPrint,
  Planet,
  Shuffle,
  SquaresFour,
} from '@phosphor-icons/react';
import {
  STARTER_ARTICLES,
  countByCategory,
  countReadByCategory,
  startedWithFavorites,
} from '../content/explore';
import {
  SHELVES,
  shelfColorStyle,
  type ShelfIcon,
  type ShelfId,
} from '../content/shelves';
import { copy, format } from '../i18n';
import { useScrollFade } from '../hooks/useScrollFade';
import { ExploreSearch, type CategoryFilter } from './ExploreSearch';

const SHELF_ICONS = {
  PawPrint,
  Planet,
  Bank,
  Footprints,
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
  category: CategoryFilter;
  favoritesOnly: boolean;
  favoritesCount: number;
  readIds: string[];
  onPickAll: () => void;
  onPickShelf: (id: ShelfId) => void;
  onToggleFavorites: () => void;
  onSurprise: () => void;
};

/**
 * T-POLISH17: Explore search, shelf chips and actions. Phones put Surprise me
 * beside the search box and My favorites right after All in the shelf row so
 * the first story card fits above the bottom bar. Tablets keep the full-width
 * search, 5-up shelf grid and separate action row.
 */
export function ExploreControls({
  isPhone,
  searchRef,
  query,
  onQueryChange,
  onSearchFocus,
  onClear,
  category,
  favoritesOnly,
  favoritesCount,
  readIds,
  onPickAll,
  onPickShelf,
  onToggleFavorites,
  onSurprise,
}: ExploreControlsProps) {
  const anyRead = readIds.length > 0;
  // T-KID1: phones keep My favorites last in the shelf row until a start that
  // already has a saved heart, so topic shelves show sooner for a new kid.
  const favoritesAfterAll = startedWithFavorites();
  const { wrapRef: catsWrapRef, rowRef: catsRef } = useScrollFade<HTMLDivElement>(
    isPhone,
    [readIds, favoritesCount, category, favoritesOnly],
  );

  // T-POLISH20b: when Explore opens or the shelf changes, bring the picked
  // chip fully into view inside its own row. Only the row scrolls sideways,
  // so the page scroll place never moves.
  useLayoutEffect(() => {
    const row = catsRef.current;
    if (!isPhone || !row) return;
    const active = row.querySelector<HTMLElement>('[data-active="true"]');
    if (!active) return;
    const rowBox = row.getBoundingClientRect();
    const chipBox = active.getBoundingClientRect();
    const pad = 4;
    let next = row.scrollLeft;
    if (chipBox.left < rowBox.left + pad) {
      next -= rowBox.left + pad - chipBox.left;
    } else if (chipBox.right > rowBox.right - pad) {
      next += chipBox.right - (rowBox.right - pad);
    }
    next = Math.min(
      Math.max(0, next),
      Math.max(0, row.scrollWidth - row.clientWidth),
    );
    if (Math.abs(next - row.scrollLeft) >= 1) row.scrollLeft = next;
  }, [
    isPhone,
    catsRef,
    category,
    favoritesOnly,
    favoritesCount,
    readIds,
  ]);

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
      data-active={favoritesOnly}
      aria-pressed={favoritesOnly}
      onClick={onToggleFavorites}
    >
      <Heart
        weight={favoritesOnly ? 'fill' : 'duotone'}
        aria-hidden="true"
        focusable="false"
      />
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
      data-active={favoritesOnly}
      aria-pressed={favoritesOnly}
      onClick={onToggleFavorites}
    >
      <span className="shelf-cat__mark wb-medallion" aria-hidden="true">
        <Heart
          weight={favoritesOnly ? 'fill' : 'duotone'}
          focusable="false"
        />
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
      {isPhone ? (
        <div className="shelf__search-row">
          {search}
          {surpriseButton}
        </div>
      ) : (
        search
      )}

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
            data-active={!favoritesOnly && category === 'all'}
            aria-pressed={!favoritesOnly && category === 'all'}
            onClick={onPickAll}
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

          {SHELVES.map((shelf) => {
            const id = shelf.id;
            const Icon = SHELF_ICONS[shelf.icon];

            return (
              <button
                key={id}
                type="button"
                className="shelf-cat"
                style={shelfColorStyle(id)}
                data-category={id}
                data-active={category === id}
                aria-pressed={category === id}
                onClick={() => onPickShelf(id)}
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

      {!isPhone && (
        <div className="shelf__bar">
          {favoritesButton}
          {surpriseButton}
        </div>
      )}
    </>
  );
}
