import type { ShelfId } from '../content/shelves';
import { ShelfTiles } from './ShelfTiles';

type ExploreControlsProps = {
  readIds: string[];
  onOpenShelf: (id: ShelfId) => void;
  isPhone: boolean;
  onSurprise: () => void;
  onOpenFavorites: () => void;
  onOpenSearch: () => void;
};

/**
 * T-POLISH17: Explore shelf chips and actions.
 * T-NEW7a: every chip opens its own list page, so none stays picked on home.
 * T-NEW8b: only shelf chips stay in the row; My favorites and All stories
 * moved to their own rows at the end of the home part.
 * T-NEW8c: the shelf row became a heading and a grid of shelf tiles.
 * T-NEW10a: search moved to its own page, opened from the Discovery photo.
 * T-NEW11: tablets get round actions beside the Pick a shelf heading.
 */
export function ExploreControls({
  readIds,
  onOpenShelf,
  isPhone,
  onSurprise,
  onOpenFavorites,
  onOpenSearch,
}: ExploreControlsProps) {
  return (
    <ShelfTiles
      readIds={readIds}
      onOpenShelf={onOpenShelf}
      isPhone={isPhone}
      onSurprise={onSurprise}
      onOpenFavorites={onOpenFavorites}
      onOpenSearch={onOpenSearch}
    />
  );
}
