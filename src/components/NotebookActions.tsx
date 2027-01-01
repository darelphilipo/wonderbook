/**
 * T-FIX60 / T-STAMP1 / T-NEW25a: the Field Notebook action buttons.
 * On phones Undo, Redo, My saves and New page sit in one row of round pale
 * buttons above the drawing page, while Fact card sits in the dark tool box.
 * On tablets both rows keep their place at the bottom of the left tool rail.
 */
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  Books,
  NotePencil,
  Plus,
} from '@phosphor-icons/react';
import { copy } from '../i18n';

type NotebookActionsProps = {
  strokeCount: number;
  canUndo: boolean;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
  onNewPage: () => void;
  onOpenCard: () => void;
  onOpenEntries: () => void;
};

export function NotebookActions({
  strokeCount,
  canUndo,
  redoCount,
  onUndo,
  onRedo,
  onNewPage,
  onOpenCard,
  onOpenEntries,
}: NotebookActionsProps) {
  return (
    <>
      <div
        className="notebook__actions notebook__actions--top"
        data-notebook-actions-top
      >
        <button
          type="button"
          className="wb-btn wb-btn--ghost notebook__action notebook__action--round"
          data-notebook-undo
          aria-label={copy.notebook.undo}
          disabled={!canUndo}
          onClick={onUndo}
        >
          <ArrowCounterClockwise
            weight="bold"
            aria-hidden="true"
            focusable="false"
          />
          <span>{copy.notebook.undo}</span>
        </button>
        <button
          type="button"
          className="wb-btn wb-btn--ghost notebook__action notebook__action--round"
          data-notebook-redo
          aria-label={copy.notebook.redo}
          disabled={redoCount === 0}
          onClick={onRedo}
        >
          <ArrowClockwise
            weight="bold"
            aria-hidden="true"
            focusable="false"
          />
          <span>{copy.notebook.redo}</span>
        </button>
        <button
          type="button"
          className="wb-btn wb-btn--ghost notebook__action notebook__action--round"
          data-notebook-new
          aria-label={copy.notebook.newPage}
          disabled={strokeCount === 0}
          onClick={onNewPage}
        >
          <Plus weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.notebook.newPage}</span>
        </button>
      </div>

      <div
        className="notebook__actions notebook__actions--bottom"
        data-notebook-actions-bottom
      >
        <button
          type="button"
          className="wb-btn wb-btn--ghost notebook__action notebook__action--card"
          data-notebook-card-open
          aria-haspopup="dialog"
          onClick={onOpenCard}
        >
          <NotePencil weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.notebook.factCard}</span>
        </button>
        <button
          type="button"
          className="wb-btn wb-btn--ghost notebook__action notebook__action--pill"
          data-notebook-entries
          aria-haspopup="dialog"
          onClick={onOpenEntries}
        >
          <Books weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.notebook.entries}</span>
        </button>
      </div>
    </>
  );
}
