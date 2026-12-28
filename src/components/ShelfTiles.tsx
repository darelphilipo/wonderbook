import { Heart, MagnifyingGlass, Shuffle } from '@phosphor-icons/react';
import {
  EXPLORE_SHELVES,
  STARTER_ARTICLES,
  countByCategory,
  countReadByCategory,
} from '../content/explore';
import { shelfColorStyle, type ShelfId } from '../content/shelves';
import { copy } from '../i18n';
import { RingPhoto } from './RingPhoto';
import { shelfProgressLabel } from './ExploreRows';

type ShelfTilesProps = {
  readIds: string[];
  onOpenShelf: (id: ShelfId) => void;
  /** T-NEW11: tablets put three round actions beside Pick a shelf. */
  isPhone?: boolean;
  onSurprise?: () => void;
  onOpenFavorites?: () => void;
  onOpenSearch?: () => void;
};

/**
 * T-NEW8c: the home shelf chips became tiles. Each tile is one flat shelf
 * color with the name top left, the count bottom left and a small RingPhoto
 * bottom right. A tile opens its own shelf page, so none stays picked.
 * T-NEW11: tablets also get round Surprise me, My favorites and Search buttons
 * beside the Pick a shelf heading, so the yellow card and the favorites row
 * stay on phones only.
 */
export function ShelfTiles({
  readIds,
  onOpenShelf,
  isPhone = true,
  onSurprise,
  onOpenFavorites,
  onOpenSearch,
}: ShelfTilesProps) {
  const anyRead = readIds.length > 0;

  return (
    <>
      <div className="shelf-head">
        <h2 className="shelf-tiles__title" data-shelf-tiles-title>
          {copy.explore.pickShelf}
        </h2>
        {!isPhone && (
          <div className="shelf-head__actions">
            <button
              type="button"
              className="shelf-round shelf-round--gold"
              data-surprise-me
              aria-label={copy.explore.surpriseMe}
              onClick={onSurprise}
            >
              <Shuffle weight="bold" aria-hidden="true" focusable="false" />
            </button>
            <button
              type="button"
              className="shelf-round shelf__fav-filter"
              aria-label={copy.explore.favorites}
              onClick={onOpenFavorites}
            >
              <Heart weight="bold" aria-hidden="true" focusable="false" />
            </button>
            <button
              type="button"
              className="shelf-round"
              data-search-open
              aria-label={copy.explore.searchLabel}
              onClick={onOpenSearch}
            >
              <MagnifyingGlass
                weight="bold"
                aria-hidden="true"
                focusable="false"
              />
            </button>
          </div>
        )}
      </div>
      <div
        className="shelf-tiles"
        role="group"
        aria-label={copy.explore.categoriesLabel}
        data-shelf-tiles
      >
        {EXPLORE_SHELVES.map((shelf) => {
          const id = shelf.id;
          const read = countReadByCategory(readIds, id);
          const total = countByCategory(id);
          const photo = STARTER_ARTICLES.find(
            (article) => article.id === shelf.photoStory,
          );

          return (
            <button
              key={id}
              type="button"
              className="shelf-cat shelf-tile"
              style={shelfColorStyle(id)}
              data-category={id}
              onClick={() => onOpenShelf(id)}
            >
              <span className="shelf-cat__label">
                {copy.explore.categories[id]}
              </span>
              <span
                className="shelf-cat__count"
                data-shelf-read-progress={id}
              >
                {shelfProgressLabel(read, total, anyRead)}
              </span>
              {photo && (
                <RingPhoto
                  photo={photo}
                  size={64}
                  done={total > 0 ? read / total : 0}
                  className="shelf-tile__ring"
                />
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
