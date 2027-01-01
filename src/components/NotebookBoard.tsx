/**
 * T-ARCH10: the Field Notebook board (tool rail, action buttons, drawing
 * stage and save status). `FieldNotebook` owns the state and passes it in;
 * this view keeps the same markup and data hooks as before.
 */
import type { CSSProperties, PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { copy } from '../i18n';
import { PAPERS } from '../storage/notebookDraft';
import { NotebookActions } from './NotebookActions';
import { NotebookSavedNotice } from './NotebookSavedNotice';
import { NotebookTools, type Tool } from './NotebookTools';
import type { Page } from './notebookCanvas';

export type NotebookSaveState = 'saved' | 'saving' | 'error' | 'full';

type NotebookBoardProps = {
  page: Page;
  tool: Tool;
  color: string;
  extraColor: string | null;
  canUndo: boolean;
  pickedStamp: string | null;
  saveState: NotebookSaveState;
  savedNotice: boolean;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  onPickColor: (value: string) => void;
  onPickTool: (tool: Tool) => void;
  onPickBrush: () => void;
  onPickPaper: (value: string) => void;
  onOpenStamps: () => void;
  onOpenColors: () => void;
  onClear: () => void;
  onUndo: () => void;
  onRedo: () => void;
  redoCount: number;
  onNewPage: () => void;
  onOpenCard: () => void;
  onOpenEntries: () => void;
  onOpenSaved: () => void;
  onPointerDown: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerFinish: (event: ReactPointerEvent<HTMLCanvasElement>) => void;
};

export function NotebookBoard({
  page,
  tool,
  color,
  extraColor,
  canUndo,
  pickedStamp,
  saveState,
  savedNotice,
  canvasRef,
  onPickColor,
  onPickTool,
  onPickBrush,
  onPickPaper,
  onOpenStamps,
  onOpenColors,
  onClear,
  onUndo,
  onRedo,
  redoCount,
  onNewPage,
  onOpenCard,
  onOpenEntries,
  onOpenSaved,
  onPointerDown,
  onPointerMove,
  onPointerFinish,
}: NotebookBoardProps) {
  const statusText =
    saveState === 'error'
      ? copy.notebook.saveFailed
      : saveState === 'full'
        ? copy.notebook.savesFull
        : saveState === 'saving'
          ? copy.notebook.saving
          : tool === 'stamp'
            ? copy.notebook.stampHint
            : copy.notebook.saved;

  const strokeCount = page.strokes.length;
  const currentPaperId =
    PAPERS.find((entry) => entry.value === page.paper)?.id ?? 'cream';

  return (
    <div
      className="notebook__board"
      data-notebook-board
      data-notebook-strokes={strokeCount}
      data-notebook-paper={currentPaperId}
    >
      <div className="notebook__side">
        <NotebookTools
          tool={tool}
          color={color}
          extraColor={extraColor}
          canClear={strokeCount > 0}
          paper={page.paper}
          pickedStamp={pickedStamp}
          onPickColor={onPickColor}
          onPickTool={onPickTool}
          onPickBrush={onPickBrush}
          onPickPaper={onPickPaper}
          onOpenStamps={onOpenStamps}
          onOpenColors={onOpenColors}
          onClear={onClear}
        />
        <NotebookActions
          strokeCount={strokeCount}
          canUndo={canUndo}
          redoCount={redoCount}
          onUndo={onUndo}
          onRedo={onRedo}
          onNewPage={onNewPage}
          onOpenCard={onOpenCard}
          onOpenEntries={onOpenEntries}
        />
      </div>

      <div
        className={
          strokeCount > 0 && page.shape
            ? 'notebook__stage notebook__stage--shaped'
            : 'notebook__stage'
        }
        style={
          { '--paper': page.paper, '--page-shape': page.shape } as CSSProperties
        }
      >
        <canvas
          ref={canvasRef}
          className="notebook__canvas"
          data-notebook-canvas
          role="img"
          aria-label={copy.notebook.canvasLabel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerFinish}
          onPointerCancel={onPointerFinish}
        />
        {strokeCount === 0 && (
          <p className="notebook__hint" data-notebook-hint>
            {copy.notebook.emptyHint}
          </p>
        )}
        {savedNotice && <NotebookSavedNotice onOpen={onOpenSaved} />}
      </div>
      <p
        className="notebook__status"
        role="status"
        data-notebook-status={saveState}
      >
        {statusText}
      </p>
    </div>
  );
}
