import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';
import { RexMascot } from './RexMascot';

type TimeUpProps = {
  minutes: number;
  onClose: () => void;
};

/**
 * Friendly Time's Up card shown when the grown-up's daily screen-time limit is
 * reached. Kid-simple words, no shame, and Back dismisses it like any overlay.
 */
export function TimeUp({ minutes, onClose }: TimeUpProps) {
  return (
    <Modal
      variant="dialog"
      labelledBy="timeup-title"
      describedBy="timeup-body"
      onClose={onClose}
    >
      <div className="timeup" data-time-up>
        <RexMascot pose="teaching" className="timeup__rex" />
        <p className="overlay__eyebrow">{copy.timeUp.eyebrow}</p>
        <h2 className="overlay__title" id="timeup-title">
          {copy.timeUp.title}
        </h2>
        <p className="overlay__body" id="timeup-body">
          {format(copy.timeUp.body, { minutes })}
        </p>
        <button
          type="button"
          className="wb-btn wb-btn--gold overlay__dismiss"
          data-time-up-close
          onClick={() => {
            playSound('tap');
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
