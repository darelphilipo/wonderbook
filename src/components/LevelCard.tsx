import { useState } from 'react';
import { Star } from '@phosphor-icons/react';
import {
  MAX_LEVEL,
  xpForLevel,
  type LevelProgress,
} from '../content/levels';
import { copy, format } from '../i18n';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * T-LEVEL1b: the reading level card at the top of My Trophies. It shows the
 * level number inside a big brass star medallion, the kid title, a bar for the
 * XP earned into this level and the stories still needed for the next level.
 * The bar fills with one short calm animation unless reduced motion is on.
 */
export function LevelCard({ progress }: { progress: LevelProgress }) {
  const [animate] = useState(() => !prefersReducedMotion());
  const maxed = progress.level >= MAX_LEVEL;
  const finished = progress.nextGoal === 'finished';
  const full = maxed || finished;
  const levelStartXp = xpForLevel(progress.level);
  const levelSpan = full
    ? 1
    : Math.max(1, progress.xpForNextLevel - levelStartXp);
  const percent = full
    ? 100
    : Math.max(0, Math.min(100, Math.round((progress.xpIntoLevel / levelSpan) * 100)));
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

  return (
    <section
      className="level-card"
      data-level-card
      aria-labelledby="level-card-title"
    >
      <span
        className="wb-medallion wb-medallion--brass level-card__medallion"
        role="img"
        aria-label={format(copy.levels.card.levelLabel, {
          level: progress.level,
        })}
        data-level-medallion
      >
        <Star weight="fill" focusable="false" aria-hidden="true" />
        <span className="level-card__number" data-level-number aria-hidden="true">
          {progress.level}
        </span>
      </span>
      <div className="level-card__body">
        <p className="level-card__eyebrow">{copy.levels.card.eyebrow}</p>
        <h3 className="level-card__title" id="level-card-title" data-level-title>
          {progress.title}
        </h3>
        <div
          className="level-card__bar"
          role="progressbar"
          aria-label={format(copy.levels.card.progressLabel, {
            level: progress.level,
          })}
          aria-valuemin={0}
          aria-valuemax={full ? 100 : levelSpan}
          aria-valuenow={full ? 100 : progress.xpIntoLevel}
        >
          <span
            className="level-card__bar-fill"
            data-level-bar
            data-animate={animate ? 'true' : 'false'}
            style={{ width: `${percent}%` }}
          />
        </div>
        <p
          className="level-card__next"
          data-level-next
          data-level-next-kind={maxed ? 'max' : progress.nextGoal}
        >
          {nextText}
        </p>
      </div>
    </section>
  );
}
