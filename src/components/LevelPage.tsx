import { useEffect } from 'react';
import { levelMascotFile, levelTitle } from '../content/levels';
import { useCelebrationConfetti } from '../hooks/useCelebrationConfetti';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { stop as stopReadAloud } from '../platform/readAloud';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';

type LevelPageProps = {
  level: number;
  onDismiss: () => void;
};

/**
 * T-NEW17b: a new reading level opens as its own calm full page. The mascot
 * sits in a yellow ring that fills once, then the level words and one yellow
 * `Got it` button stay in view. Back closes it the same way.
 */
export function LevelPage({ level, onDismiss }: LevelPageProps) {
  useCelebrationConfetti(`level:${level}`);

  // It covers the whole story, so the voice never reads on behind it.
  useEffect(() => stopReadAloud(), []);

  const eyebrow = copy.levels.celebration.eyebrow;
  const title = format(copy.levels.celebration.title, { level });
  const praise = format(copy.levels.celebration.praise, {
    title: levelTitle(level),
  });

  const dismiss = () => {
    playSound('tap');
    void hapticTap();
    onDismiss();
  };

  return (
    <Modal
      variant="fullscreen"
      labelledBy="level-celebration-title"
      describedBy="level-celebration-praise"
      onClose={onDismiss}
      panelClassName="level-page"
      barClassName="level-page__bar"
      topBar={<span aria-hidden="true" />}
    >
      <div className="level-page__inner" data-level-celebration={level}>
        <div className="level-page__scroll">
          <div className="level-page__content">
            <p className="sr-only" role="status">
              {eyebrow}: {title}. {praise}
            </p>
            <div className="level-page__ring">
              <svg
                className="level-page__ring-svg"
                viewBox="0 0 100 100"
                focusable="false"
                aria-hidden="true"
              >
                <circle
                  className="level-page__ring-track"
                  cx="50"
                  cy="50"
                  r="47.5"
                />
                <circle
                  className="level-page__ring-done"
                  cx="50"
                  cy="50"
                  r="47.5"
                  pathLength="100"
                />
              </svg>
              <img
                className="rex rex--celebrating level-page__rex"
                src={`${import.meta.env.BASE_URL}media/mascot/${levelMascotFile(level)}`}
                alt=""
                aria-hidden="true"
                draggable={false}
                width="560"
                height="560"
                decoding="async"
                data-rex-pose="level"
              />
            </div>
            <p className="level-page__eyebrow">{eyebrow}</p>
            <h1 className="level-page__title" id="level-celebration-title">
              {title}
            </h1>
            <p
              className="level-page__praise"
              id="level-celebration-praise"
              data-level-praise
            >
              {praise}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="wb-btn wb-btn--gold level-page__button"
          data-badge-dismiss
          onClick={dismiss}
        >
          {copy.progress.celebration.dismiss}
        </button>
      </div>
    </Modal>
  );
}
