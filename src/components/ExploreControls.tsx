import type { RefObject } from 'react';
import { Shuffle } from '@phosphor-icons/react';
import type { ShelfId } from '../content/shelves';
import { copy } from '../i18n';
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
  onSurprise: () => void;
};

/**
 * T-POLISH17: Explore search, shelf chips and actions. Surprise me sits beside
 * the search box on phones and tablets, above the shelf grid.
 * T-NEW7a: every chip opens its own list page, so none stays picked on home.
 * T-NEW8b: only shelf chips stay in the row; My favorites and All stories
 * moved to their own rows at the end of the home part.
 * T-NEW8c: the shelf row became a heading and a grid of shelf tiles.
 */
export function ExploreControls({
  searchRef,
  query,
  onQueryChange,
  onSearchFocus,
  onClear,
  readIds,
  onOpenShelf,
  onSurprise,
}: ExploreControlsProps) {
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

      <ShelfTiles readIds={readIds} onOpenShelf={onOpenShelf} />
    </>
  );
}
