import { useState } from 'react';
import { Heart } from '@phosphor-icons/react';
import { copy, format } from '../i18n';

type FavoriteButtonProps = {
  articleId: string;
  title: string;
  saved: boolean;
  /** The data attribute name used by the card that owns this heart. */
  dataName: string;
  /** Optional modifier for the same shared heart in another spot. */
  className?: string;
  onToggle: () => void;
};

/**
 * T-PREP2 / T-NEW5: the one story-card heart shared by ExploreShelf and
 * ExploreTrail. A white 56px circle top right on the photo card, with a small
 * one-time pop when a story is saved.
 */
export function FavoriteButton({
  articleId,
  title,
  saved,
  dataName,
  className,
  onToggle,
}: FavoriteButtonProps) {
  const [popping, setPopping] = useState(false);
  return (
    <button
      type="button"
      className={`wb-btn wb-btn--ghost shelf-card__fav${className ? ` ${className}` : ''}${popping ? ' shelf-card__fav--pop' : ''}`}
      {...{ [dataName]: articleId }}
      aria-pressed={saved}
      aria-label={
        saved
          ? format(copy.explore.removeFavorite, { title })
          : format(copy.explore.saveFavorite, { title })
      }
      onClick={() => {
        setPopping(!saved);
        onToggle();
      }}
      onAnimationEnd={() => setPopping(false)}
    >
      <Heart
        weight={saved ? 'fill' : 'bold'}
        aria-hidden="true"
        focusable="false"
      />
    </button>
  );
}
