import type { RefObject } from 'react';
import {
  Bank,
  Footprints,
  Gear,
  Globe,
  Heartbeat,
  Leaf,
  PawPrint,
  Planet,
  Shuffle,
} from '@phosphor-icons/react';
import {
  EXPLORE_SHELVES,
  countByCategory,
  countReadByCategory,
} from '../content/explore';
import { shelfColorStyle, type ShelfIcon, type ShelfId } from '../content/shelves';
import { copy } from '../i18n';
import { useScrollFade } from '../hooks/useScrollFade';
import { ExploreSearch } from './ExploreSearch';
import { shelfProgressLabel } from './ExploreRows';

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

type ExploreControlsProps = {
  isPhone: boolean;
  searchRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  onSearchFocus: () => void;
  onClear: () => void;
  readIds: string[];
  onOpenShelf: (id: ShelfId) => void;
  onSurprise: () => void;
};

/**
 * T-POLISH17: Explore search, shelf chips and actions. Surprise me sits beside
 * the search box on phones and tablets, above the shelf grid.
 * T-NEW7a: every chip opens its own list page, so none stays picked on home.
 * T-NEW8b: only shelf chips stay in the row; My favorites and All stories
 * moved to their own rows at the end of the home part.
 */
export function ExploreControls({
  isPhone,
  searchRef,
  query,
  onQueryChange,
  onSearchFocus,
  onClear,
  readIds,
  onOpenShelf,
  onSurprise,
}: ExploreControlsProps) {
  const anyRead = readIds.length > 0;
  const { wrapRef: catsWrapRef, rowRef: catsRef } = useScrollFade<HTMLDivElement>(
    isPhone,
    [readIds],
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

  return (
    <>
      <div className="shelf__search-row">
        {search}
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
        </div>
      </div>
    </>
  );
}
