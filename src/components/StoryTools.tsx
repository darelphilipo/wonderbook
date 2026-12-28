/**
 * T-PREP4b: the story bar (Back, Read Aloud, the heart and text size), moved
 * out of ArticleReader without changing copy, markup or behavior.
 */
import { ArrowLeft, Heart } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import type { ReadAloudStatus } from '../platform/readAloud';
import { ReadAloudButton } from './ReadAloudButton';
import { ReaderSizeControl } from './ReaderSizeControl';

type StoryToolsProps = {
  articleId: string;
  title: string;
  isFavorite: boolean;
  canReadAloud: boolean;
  speechStatus: ReadAloudStatus;
  soundMuted: boolean;
  onToggleReadAloud: () => void;
  onToggleFavorite: () => void;
  scaleIndex: number;
  onScaleChange: (next: number) => void;
  onBack: () => void;
};

export function StoryTools({
  articleId,
  title,
  isFavorite,
  canReadAloud,
  speechStatus,
  soundMuted,
  onToggleReadAloud,
  onToggleFavorite,
  scaleIndex,
  onScaleChange,
  onBack,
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

      <div className="reader__bar-tools">
        {canReadAloud && (
          <ReadAloudButton
            status={speechStatus}
            muted={soundMuted}
            onPress={onToggleReadAloud}
          />
        )}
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

        <ReaderSizeControl
          key={articleId}
          scaleIndex={scaleIndex}
          onScaleChange={onScaleChange}
        />
      </div>
    </div>
  );
}
