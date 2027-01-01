import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';

type NotebookClearDialogProps = {
  onClear: () => void;
  onClose: () => void;
};

/**
 * Asks before the page is wiped. `Keep it` is the big gold button and the one
 * way out, so a kid who taps without reading keeps the drawing.
 */
export function NotebookClearDialog({
  onClear,
  onClose,
}: NotebookClearDialogProps) {
  return (
    <Modal
      variant="dialog"
      labelledBy="notebook-clear-title"
      describedBy="notebook-clear-body"
      onClose={onClose}
      panelClassName="notebook-clear-panel"
    >
      <div className="notebook-clear" data-notebook-clear-dialog>
        <h2 className="overlay__title" id="notebook-clear-title">
          {copy.notebook.clearTitle}
        </h2>
        <p className="overlay__body" id="notebook-clear-body">
          {copy.notebook.clearBody}
        </p>
        <button
          type="button"
          className="wb-btn wb-btn--gold overlay__dismiss"
          data-notebook-clear-keep
          onClick={() => {
            playSound('back');
            void hapticTap();
            onClose();
          }}
        >
          {copy.notebook.clearKeep}
        </button>
        <button
          type="button"
          className="wb-btn wb-btn--ghost notebook-clear__yes"
          data-notebook-clear-yes
          onClick={onClear}
        >
          {copy.notebook.clearYes}
        </button>
      </div>
    </Modal>
  );
}
