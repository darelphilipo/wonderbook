import { Star } from '@phosphor-icons/react';
import { levelPercent } from '../content/levels';
import type { ReaderPicture } from '../content/readers';
import { copy, format } from '../i18n';
import { loadLevelProgress } from '../storage/levels';
import { RingPhoto } from './RingPhoto';
import { ReaderPictureMark } from './ReaderSwitcher';

/**
 * T-NEW21a: the reader's picture with the level ring and number. It sits on
 * Today's Discovery on phones and at the top of the tablet rail, and opens
 * My Trophies. It replaces the old header level button.
 */
export function TrophiesButton({
  level,
  readerPicture,
  onOpen,
  className,
}: {
  level: number;
  readerPicture: ReaderPicture;
  onOpen: () => void;
  className?: string;
}) {
  // Read the ring fill fresh on each render so progress grows inside a level.
  const percent = levelPercent(loadLevelProgress());
  const classes = ['trophies-trigger', className ?? ''].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      className={classes}
      data-trophies-trigger
      data-level={level}
      aria-haspopup="dialog"
      aria-label={format(copy.levels.card.levelLabel, { level })}
      onClick={onOpen}
    >
      <RingPhoto size={64} done={percent / 100} className="trophies-trigger__ring">
        <span
          className={`trophies-trigger__picture wb-medallion reader-picture--${readerPicture}`}
          aria-hidden="true"
        >
          <ReaderPictureMark picture={readerPicture} />
        </span>
      </RingPhoto>
      <span
        className="trophies-trigger__count"
        data-header-level
        aria-hidden="true"
      >
        {/* The star says this is a level, not a count of new messages. */}
        <Star weight="fill" focusable="false" data-level-star />
        {level}
      </span>
    </button>
  );
}
