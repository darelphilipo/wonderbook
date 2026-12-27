import { Heart } from '@phosphor-icons/react';
import { copy, format } from '../i18n';

type FavoriteButtonProps = {
  articleId: string;
  title: string;
  saved: boolean;
  /** The data attribute name used by the card that owns this heart. */
  dataName: string;
  onToggle: () => void;
};

/**
 * T-PREP2: the one story-card heart shared by ExploreShelf and ExploreTrail.
 * Same class, label, pressed state and tab position as before.
 */
export function FavoriteButton({
  articleId,
  title,
  saved,
  dataName,
  onToggle,
}: FavoriteButtonProps) {
  return (
    <button
      type="button"
      className="wb-btn wb-btn--ghost shelf-card__fav"
      {...{ [dataName]: articleId }}
      aria-pressed={saved}
      aria-label={
        saved
          ? format(copy.explore.removeFavorite, { title })
          : format(copy.explore.saveFavorite, { title })
      }
      onClick={onToggle}
    >
      <Heart
        weight={saved ? 'fill' : 'duotone'}
        aria-hidden="true"
        focusable="false"
      />
    </button>
  );
}
