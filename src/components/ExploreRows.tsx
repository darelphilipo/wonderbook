import { CaretRight, Heart, SquaresFour } from '@phosphor-icons/react';
import { STARTER_ARTICLES } from '../content/explore';
import { copy, format } from '../i18n';

/** T-POLISH17: every shelf shows one progress format. Until the kid reads a
 * story the rows show shelf sizes (`15 stories`); after that they show
 * `2 of 15` read so nothing looks unfinished. */
export function shelfProgressLabel(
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

type ExploreRowsProps = {
  favoritesCount: number;
  readIds: string[];
  onOpenFavorites: () => void;
  onOpenAll: () => void;
  /** T-NEW11: tablets use a round My favorites button instead. */
  showFavorites?: boolean;
};

/**
 * T-NEW8b: the two rows at the end of Explore home. My favorites keeps a red
 * heart and its saved count, then All stories with the shared read progress.
 */
export function ExploreRows({
  favoritesCount,
  readIds,
  onOpenFavorites,
  onOpenAll,
  showFavorites = true,
}: ExploreRowsProps) {
  return (
    <div className="shelf-rows" data-explore-rows>
      {showFavorites && (
        <button
          type="button"
          className="shelf-row shelf__fav-filter"
          onClick={onOpenFavorites}
        >
          <Heart
            weight="fill"
            aria-hidden="true"
            focusable="false"
            className="shelf-row__icon shelf-row__icon--heart"
          />
          <span className="shelf-row__label">{copy.explore.favorites}</span>
          <span className="shelf-row__count shelf__fav-count">
            {favoritesCount}
          </span>
          <CaretRight
            weight="bold"
            aria-hidden="true"
            focusable="false"
            className="shelf-row__arrow"
          />
        </button>
      )}

      <button
        type="button"
        className="shelf-row shelf-cat"
        data-category="all"
        onClick={onOpenAll}
      >
        <SquaresFour
          weight="duotone"
          aria-hidden="true"
          focusable="false"
          className="shelf-row__icon"
        />
        <span className="shelf-row__label shelf-cat__label">
          {copy.explore.allStories}
        </span>
        <span
          className="shelf-row__count shelf-cat__count"
          data-shelf-read-progress="all"
        >
          {shelfProgressLabel(
            readIds.length,
            STARTER_ARTICLES.length,
            readIds.length > 0,
          )}
        </span>
        <CaretRight
          weight="bold"
          aria-hidden="true"
          focusable="false"
          className="shelf-row__arrow"
        />
      </button>
    </div>
  );
}
