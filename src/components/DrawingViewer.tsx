import { ArrowLeft, Trash } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import type { SavedNotebookPage } from '../storage/notebookPages';
import { Modal } from './Modal';

/**
 * T-NEW26b: the big saved-drawing viewer, moved out of MyEntries so each
 * screen file stays small. It keeps every data hook, Back layer and action.
 */
export function DrawingViewer({
  page,
  date,
  linked,
  armed,
  error,
  onBack,
  onDelete,
  onKeep,
}: {
  page: SavedNotebookPage;
  date: string;
  linked: boolean;
  armed: boolean;
  error: 'delete' | 'keep' | null;
  onBack: () => void;
  onDelete: () => void;
  onKeep: () => void;
}) {
  return (
    <Modal
      variant="fullscreen"
      labelledBy="notebook-drawing-title"
      describedBy="notebook-drawing-date"
      onClose={onBack}
      barClassName="reader__bar entries__top-bar"
      panelClassName="overlay__panel--reader entries-page"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-notebook-drawing-back
            onClick={onBack}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.notebook.entriesBack}</span>
          </button>
        </div>
      }
    >
      <div className="drawing-viewer" data-notebook-drawing-viewer>
        <p className="overlay__eyebrow">{copy.tabs.notebook.label}</p>
        <h2 className="overlay__title" id="notebook-drawing-title">
          {copy.notebook.drawingViewerTitle}
        </h2>
        <p className="overlay__body" id="notebook-drawing-date">
          {format(copy.notebook.drawingViewerDate, { date })}
        </p>

        {page.thumbnail ? (
          <img
            className="drawing-viewer__image"
            data-notebook-drawing-image
            src={page.thumbnail}
            alt={copy.notebook.drawingAlt}
            style={{ background: page.paper }}
          />
        ) : (
          <div
            className="drawing-viewer__image drawing-viewer__image--blank"
            aria-hidden="true"
            style={{ background: page.paper }}
          />
        )}

        {error && (
          <p
            className="notebook__card-error"
            role="alert"
            data-notebook-drawing-error={error}
          >
            {error === 'keep'
              ? copy.notebook.keepDrawingFailed
              : copy.notebook.drawingDeleteFailed}
          </p>
        )}

        {linked && armed && (
          <p
            className="notebook__card-error"
            role="status"
            data-notebook-drawing-linked-warning
          >
            {copy.notebook.deleteDrawingUsed}
          </p>
        )}

        <div className="drawing-viewer__actions">
          <button
            type="button"
            className="wb-btn wb-btn--gold drawing-viewer__btn"
            data-notebook-keep-drawing
            onClick={onKeep}
          >
            {copy.notebook.keepDrawing}
          </button>
          <button
            type="button"
            className="wb-btn wb-btn--ghost drawing-viewer__btn drawing-viewer__delete"
            data-notebook-drawing-delete
            data-armed={armed}
            onClick={onDelete}
          >
            <Trash weight="duotone" aria-hidden="true" focusable="false" />
            <span>
              {armed
                ? linked
                  ? copy.notebook.deleteDrawingUsedConfirm
                  : copy.notebook.deleteDrawingConfirm
                : copy.notebook.deleteDrawing}
            </span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
