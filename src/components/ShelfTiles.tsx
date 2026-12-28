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
};

/**
 * T-NEW8c: the home shelf chips became tiles. Each tile is one flat shelf
 * color with the name top left, the count bottom left and a small RingPhoto
 * bottom right. A tile opens its own shelf page, so none stays picked.
 */
export function ShelfTiles({ readIds, onOpenShelf }: ShelfTilesProps) {
  const anyRead = readIds.length > 0;

  return (
    <>
      <h2 className="shelf-tiles__title" data-shelf-tiles-title>
        {copy.explore.pickShelf}
      </h2>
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
