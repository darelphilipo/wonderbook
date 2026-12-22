/**
 * T-ARCH7-style split / T-FIX47: the short note that tells the kid where a
 * saved drawing went, with its 56px Open button into My saves.
 */
import { copy } from '../i18n';

export function NotebookSavedNotice({ onOpen }: { onOpen: () => void }) {
  return (
    <div
      className="notebook__saved"
      role="status"
      data-notebook-saved-notice
    >
      <span className="notebook__saved-text">
        {copy.notebook.savedToSaves}
      </span>
      <button
        type="button"
        className="wb-btn wb-btn--gold notebook__saved-open"
        data-notebook-saved-open
        onClick={onOpen}
      >
        {copy.notebook.savedOpen}
      </button>
    </div>
  );
}
