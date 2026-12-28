import type { RefObject } from 'react';
import type { ShelfId } from '../content/shelves';
import { ExploreSearch } from './ExploreSearch';
import { ShelfTiles } from './ShelfTiles';

type ExploreControlsProps = {
  searchRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  onSearchFocus: () => void;
  onClear: () => void;
  readIds: string[];
  onOpenShelf: (id: ShelfId) => void;
};

/**
 * T-POLISH17: Explore search, shelf chips and actions.
 * T-NEW7a: every chip opens its own list page, so none stays picked on home.
 * T-NEW8b: only shelf chips stay in the row; My favorites and All stories
 * moved to their own rows at the end of the home part.
 * T-NEW8c: the shelf row became a heading and a grid of shelf tiles.
 * T-NEW9b: Surprise me moved to the yellow SurpriseCard, so the search box
 * takes the whole row.
 */
export function ExploreControls({
  searchRef,
  query,
  onQueryChange,
  onSearchFocus,
  onClear,
  readIds,
  onOpenShelf,
}: ExploreControlsProps) {
  return (
    <>
      <div className="shelf__search-row">
        <ExploreSearch
          inputRef={searchRef}
          query={query}
          onQueryChange={onQueryChange}
          onSearchFocus={onSearchFocus}
          onClear={onClear}
        />
      </div>

      <ShelfTiles readIds={readIds} onOpenShelf={onOpenShelf} />
    </>
  );
}
