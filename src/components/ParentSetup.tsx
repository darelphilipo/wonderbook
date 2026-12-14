import { useState } from 'react';
import {
  ArrowRight,
  BookOpenText,
  Compass,
} from '@phosphor-icons/react';
import { copy } from '../i18n';
import {
  READING_LEVELS,
  type ReadingLevel,
} from '../storage/preferences';

const LEVEL_ICONS = {
  explorer: Compass,
  scholar: BookOpenText,
} as const;

type ParentSetupProps = {
  initialReadingLevel: ReadingLevel;
  onComplete: (readingLevel: ReadingLevel) => void;
};

/**
 * One-time grown-up setup shown before Kid Mode on first launch. It only
 * chooses a reading level and hands the device to the kid — no purchases,
 * no links, no account prompts. The choice is saved locally by the caller.
 */
export function ParentSetup({
  initialReadingLevel,
  onComplete,
}: ParentSetupProps) {
  const [readingLevel, setReadingLevel] =
    useState<ReadingLevel>(initialReadingLevel);

  return (
    <main className="setup" data-parent-setup>
      <section className="setup__card" aria-labelledby="setup-title">
        <p className="setup__eyebrow">{copy.setup.eyebrow}</p>
        <h1 className="setup__title" id="setup-title">
          {copy.setup.title}
        </h1>
        <p className="setup__subtitle">{copy.setup.subtitle}</p>

        <fieldset className="setup__levels">
          <legend className="setup__legend">{copy.setup.levelsLabel}</legend>
          <div className="setup__options">
            {READING_LEVELS.map((level) => {
              const Icon = LEVEL_ICONS[level];
              const levelCopy = copy.setup.levels[level];
              const isSelected = readingLevel === level;

              return (
                <label
                  key={level}
                  className="setup__level"
                  data-level={level}
                  data-selected={isSelected}
                >
                  <input
                    className="setup__radio"
                    type="radio"
                    name="reading-level"
                    value={level}
                    checked={isSelected}
                    onChange={() => setReadingLevel(level)}
                  />
                  <span
                    className="wb-medallion setup__level-mark"
                    aria-hidden="true"
                  >
                    <Icon weight="duotone" focusable="false" />
                  </span>
                  <span className="setup__level-text">
                    <span className="setup__level-head">
                      <span className="setup__level-name">
                        {levelCopy.label}
                      </span>
                      <span className="setup__level-age">
                        {levelCopy.age}
                      </span>
                    </span>
                    <span className="setup__level-note">
                      {levelCopy.note}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <p className="setup__trust">{copy.setup.trust}</p>

        <button
          type="button"
          className="wb-btn wb-btn--gold setup__cta"
          onClick={() => onComplete(readingLevel)}
        >
          {copy.setup.cta}
          <ArrowRight weight="bold" aria-hidden="true" />
        </button>
      </section>
    </main>
  );
}
