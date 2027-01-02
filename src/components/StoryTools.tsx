/**
 * T-PREP4b: the story bar (Back, Read Aloud, the heart and text size), moved
 * out of ArticleReader without changing copy, markup or behavior.
 */
import { ArrowLeft, Heart, House } from '@phosphor-icons/react';
import { copy, format } from '../i18n';

type StoryToolsProps = {
  title: string;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onBack: () => void;
  /** Phones, from the second story on: leaves the whole chain at once. */
  onGoHome?: () => void;
};

export function StoryTools({
  title,
  isFavorite,
  onToggleFavorite,
  onBack,
  onGoHome,
}: StoryToolsProps) {
  const favoriteLabel = isFavorite
    ? format(copy.explore.removeFavorite, { title })
    : format(copy.explore.saveFavorite, { title });

  return (
    <div className="reader__nav">
      <button
        type="button"
        className="wb-btn wb-btn--ghost reader__back"
        data-reader-back
        onClick={onBack}
      >
        <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
        <span>{copy.explore.readerBack}</span>
      </button>

      {onGoHome && (
        <button
          type="button"
          className="wb-btn wb-btn--ghost reader__back reader__home"
          data-reader-home
          onClick={onGoHome}
        >
          <House weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.explore.readerHome}</span>
        </button>
      )}

      <div className="reader__bar-tools">
        <button
          type="button"
          className="reader__tool"
          data-reader-favorite
          aria-pressed={isFavorite}
          aria-label={favoriteLabel}
          onClick={onToggleFavorite}
        >
          <Heart
            weight={isFavorite ? 'fill' : 'bold'}
            aria-hidden="true"
            focusable="false"
          />
        </button>
      </div>
    </div>
  );
}
