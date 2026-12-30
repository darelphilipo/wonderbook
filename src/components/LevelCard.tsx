import { useState } from 'react';
import {
  MAX_LEVEL,
  levelPercent,
  xpForLevel,
  type LevelProgress,
} from '../content/levels';
import type { ReaderPicture } from '../content/readers';
import { copy, format } from '../i18n';
import { RingPhoto } from './RingPhoto';
import { ReaderPictureMark } from './ReaderSwitcher';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * T-LEVEL1b / T-NEW18a: the reading level at the top of My Trophies, on the
 * flat Notebook-dark part of the page. The reader's picture sits in a 128px
 * ring that fills once toward the next level, with the kid title and one line
 * above the white sheet.
 */
export function LevelCard({
  progress,
  readerPicture,
  readerName,
}: {
  progress: LevelProgress;
  readerPicture: ReaderPicture;
  readerName: string;
}) {
  const [animate] = useState(() => !prefersReducedMotion());
  const maxed = progress.level >= MAX_LEVEL;
  const finished = progress.nextGoal === 'finished';
  const full = maxed || finished;
  const levelSpan = full ? 1 : Math.max(1, progress.xpForNextLevel - xpForLevel(progress.level));
  const percent = levelPercent(progress);
  const nextText = maxed
    ? format(copy.levels.card.maxLevel, { level: progress.level })
    : finished
      ? copy.levels.card.finished
      : progress.nextGoal === 'more'
        ? copy.levels.card.moreWays
        : progress.storiesToNext === 1
          ? format(copy.levels.card.storiesToNextOne, {
              level: progress.level + 1,
            })
          : format(copy.levels.card.storiesToNext, {
              count: progress.storiesToNext,
              level: progress.level + 1,
            });
  const period = /[.!?]$/.test(nextText) ? '' : '.';

  return (
    <section
      className="level-card"
      data-level-card
      aria-labelledby="level-card-title"
    >
      <p className="sr-only">{copy.levels.card.eyebrow}</p>
      <div
        className="level-card__ring"
        role="progressbar"
        aria-label={format(copy.levels.card.progressLabel, {
          level: progress.level,
        })}
        aria-valuemin={0}
        aria-valuemax={full ? 100 : levelSpan}
        aria-valuenow={full ? 100 : progress.xpIntoLevel}
        data-level-bar
        data-animate={animate ? 'true' : 'false'}
      >
        <span
          className="level-card__medallion"
          role="img"
          aria-label={format(copy.levels.card.levelLabel, {
            level: progress.level,
          })}
          data-level-medallion
        >
          <RingPhoto
            size={128}
            done={percent / 100}
            animate={animate}
            className="level-card__photo"
          >
            <span className="level-card__picture">
              <ReaderPictureMark picture={readerPicture} />
            </span>
          </RingPhoto>
        </span>
      </div>
      {readerName && (
        <p className="level-card__reader" data-level-reader>
          {format(copy.trophies.namedTitle, { name: readerName })}
        </p>
      )}
      <h3 className="level-card__title" id="level-card-title" data-level-title>
        {progress.title}
      </h3>
      <p className="level-card__next">
        <span className="level-card__level">
          {copy.levels.card.levelWord}{' '}
          <span data-level-number>{progress.level}</span>
        </span>
        {'. '}
        <span
          data-level-next
          data-level-next-kind={maxed ? 'max' : progress.nextGoal}
        >
          {nextText}
        </span>
        {period}
      </p>
    </section>
  );
}
