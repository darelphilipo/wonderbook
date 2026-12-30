import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { loadTodayWins } from '../storage/readingLog';
import { Modal } from './Modal';
import { RexMascot } from './RexMascot';

type TimeUpProps = {
  minutes: number;
  onClose: () => void;
};

/** Kid-simple line for today's stories and stars; empty when nothing yet. */
function todayWinsLine(stories: number, stars: number): string {
  const lines = copy.timeUp;
  if (stories > 0 && stars > 0) {
    if (stories === 1 && stars === 1) return lines.winsBothOne;
    if (stories === 1) {
      return format(lines.winsBothManyStars, { stars });
    }
    if (stars === 1) {
      return format(lines.winsBothManyStories, { stories });
    }
    return format(lines.winsBothMany, { stories, stars });
  }
  if (stories > 0) {
    return stories === 1
      ? lines.winsStoriesOne
      : format(lines.winsStoriesMany, { stories });
  }
  if (stars > 0) {
    return stars === 1
      ? lines.winsStarsOne
      : format(lines.winsStarsMany, { stars });
  }
  return '';
}

/**
 * Friendly Time's Up card shown when the grown-up's daily screen-time limit is
 * reached. Kid-simple words, no shame, and Back dismisses it like any overlay.
 */
export function TimeUp({ minutes, onClose }: TimeUpProps) {
  const today = loadTodayWins();
  const wins = todayWinsLine(today.storyIds.length, today.starIds.length);
  return (
    <Modal
      variant="dialog"
      labelledBy="timeup-title"
      describedBy="timeup-body"
      onClose={onClose}
      panelClassName="timeup-panel"
    >
      <div className="timeup" data-time-up>
        <RexMascot pose="sleepy" className="timeup__rex" />
        <p className="overlay__eyebrow">{copy.timeUp.eyebrow}</p>
        <h2 className="overlay__title" id="timeup-title">
          {copy.timeUp.title}
        </h2>
        <p className="overlay__body" id="timeup-body">
          {format(copy.timeUp.body, { minutes })}
        </p>
        {wins && (
          <p className="timeup__wins" data-time-up-wins>
            {wins}
          </p>
        )}
        <button
          type="button"
          className="wb-btn wb-btn--gold overlay__dismiss"
          data-time-up-close
          onClick={() => {
            playSound('back');
            void hapticTap();
            onClose();
          }}
        >
          {copy.timeUp.close}
        </button>
      </div>
    </Modal>
  );
}
