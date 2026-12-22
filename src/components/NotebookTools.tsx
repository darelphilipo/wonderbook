/**
 * T-ARCH3a: the Field Notebook tool rail (colors, brush sizes, eraser, fill
 * bucket, paper tones and the action buttons). `FieldNotebook` owns the state;
 * this panel only draws it and reports taps back.
 */
import type { CSSProperties } from 'react';
import {
  ArrowCounterClockwise,
  Books,
  Eraser,
  NotePencil,
  PaintBucket,
  Plus,
  Stamp,
} from '@phosphor-icons/react';
import { copy } from '../i18n';
import { PAPERS, type PaperId } from '../storage/notebookDraft';
import { SKETCH_INK } from './notebookCanvas';

export type Tool = 'sketch' | 'thin' | 'medium' | 'thick' | 'eraser' | 'fill';

export const COLORS = [
  { id: 'charcoal', value: '#2b2118' },
  { id: 'red', value: '#c81d3a' },
  { id: 'blue', value: '#1d4ed8' },
  { id: 'green', value: '#15803d' },
  { id: 'orange', value: '#d9531e' },
  { id: 'purple', value: '#6d28d9' },
] as const;

export type ColorId = (typeof COLORS)[number]['id'];

export const BRUSHES: ReadonlyArray<{
  id: Exclude<Tool, 'eraser' | 'fill'>;
  width: number;
  label: string;
}> = [
  { id: 'sketch', width: 2.5, label: copy.notebook.brushSketch },
  { id: 'thin', width: 5, label: copy.notebook.brushThin },
  { id: 'medium', width: 11, label: copy.notebook.brushMedium },
  { id: 'thick', width: 20, label: copy.notebook.brushThick },
];

const PAPER_LABELS: Record<PaperId, string> = {
  cream: copy.notebook.paperCream,
  sand: copy.notebook.paperSand,
  sky: copy.notebook.paperSky,
  mint: copy.notebook.paperMint,
};

type NotebookToolsProps = {
  tool: Tool;
  color: string;
  paper: string;
  strokeCount: number;
  onPickColor: (value: string) => void;
  onPickTool: (tool: Tool) => void;
  onPickPaper: (value: string) => void;
  onUndo: () => void;
  onNewPage: () => void;
  onOpenCard: () => void;
  onOpenStamps: () => void;
  onOpenEntries: () => void;
};

export function NotebookTools({
  tool,
  color,
  paper,
  strokeCount,
  onPickColor,
  onPickTool,
  onPickPaper,
  onUndo,
  onNewPage,
  onOpenCard,
  onOpenStamps,
  onOpenEntries,
}: NotebookToolsProps) {
  return (
    <div
      className="notebook__rail"
      role="group"
      aria-label={copy.notebook.toolsLabel}
      data-notebook-tools
    >
      <div className="notebook__field">
        <span className="notebook__label">{copy.notebook.groupColor}</span>
        <div
          className="notebook__group"
          role="group"
          aria-label={copy.notebook.colorsLabel}
          data-notebook-colors
        >
          {COLORS.map((entry) => {
            const isActive =
              tool !== 'eraser' && tool !== 'sketch' && color === entry.value;
            return (
              <button
                key={entry.id}
                type="button"
                className="notebook__swatch wb-btn wb-btn--ghost"
                style={{ '--swatch': entry.value } as CSSProperties}
                data-notebook-color={entry.id}
                aria-pressed={isActive}
                aria-label={copy.notebook.colors[entry.id as ColorId]}
                onClick={() => onPickColor(entry.value)}
              >
                <span className="notebook__swatch-dot" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>

      <div className="notebook__field">
        <span className="notebook__label">{copy.notebook.groupSize}</span>
        <div
          className="notebook__group"
          role="group"
          aria-label={copy.notebook.brushesLabel}
          data-notebook-brushes
        >
          {BRUSHES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="notebook__tool wb-btn wb-btn--ghost"
              data-notebook-brush={entry.id}
              aria-pressed={tool === entry.id}
              aria-label={entry.label}
              onClick={() => onPickTool(entry.id)}
            >
              <span
                className="notebook__brush-dot"
                style={{
                  width: Math.max(4, Math.min(22, entry.width)),
                  height: Math.max(4, Math.min(22, entry.width)),
                  background: entry.id === 'sketch' ? SKETCH_INK : color,
                }}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </div>

      <div className="notebook__field">
        <span className="notebook__label">{copy.notebook.groupTools}</span>
        <div
          className="notebook__group"
          role="group"
          aria-label={copy.notebook.groupTools}
          data-notebook-tool-group
        >
          <button
            type="button"
            className="notebook__tool wb-btn wb-btn--ghost"
            data-notebook-brush="eraser"
            aria-pressed={tool === 'eraser'}
            aria-label={copy.notebook.eraser}
            onClick={() => onPickTool('eraser')}
          >
            <Eraser weight="duotone" aria-hidden="true" focusable="false" />
          </button>
          <button
            type="button"
            className="notebook__tool wb-btn wb-btn--ghost"
            data-notebook-brush="fill"
            data-notebook-fill
            aria-pressed={tool === 'fill'}
            aria-label={copy.notebook.fillBucket}
            onClick={() => onPickTool('fill')}
          >
            <PaintBucket weight="duotone" aria-hidden="true" focusable="false" />
          </button>
        </div>
      </div>

      <div className="notebook__field">
        <span className="notebook__label">{copy.notebook.groupPaper}</span>
        <div
          className="notebook__group"
          role="group"
          aria-label={copy.notebook.paperLabel}
          data-notebook-papers
        >
          {PAPERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="notebook__swatch notebook__swatch--paper wb-btn wb-btn--ghost"
              style={{ '--swatch': entry.value } as CSSProperties}
              data-notebook-paper-swatch={entry.id}
              aria-pressed={paper === entry.value}
              aria-label={PAPER_LABELS[entry.id]}
              onClick={() => onPickPaper(entry.value)}
            >
              <span className="notebook__swatch-dot" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>

      <div className="notebook__group notebook__group--actions">
        <button
          type="button"
          className="wb-btn wb-btn--ghost notebook__action"
          data-notebook-undo
          disabled={strokeCount === 0}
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
          className="wb-btn wb-btn--ghost notebook__action"
          data-notebook-new
          disabled={strokeCount === 0}
          onClick={onNewPage}
        >
          <Plus weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.notebook.newPage}</span>
        </button>
        <button
          type="button"
          className="wb-btn wb-btn--ghost notebook__action"
          data-notebook-card-open
          aria-haspopup="dialog"
          onClick={onOpenCard}
        >
          <NotePencil weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.notebook.factCard}</span>
        </button>
        <button
          type="button"
          className="wb-btn wb-btn--ghost notebook__action"
          data-notebook-stamps
          aria-haspopup="dialog"
          onClick={onOpenStamps}
        >
          <Stamp weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.notebook.stamps}</span>
        </button>
        <button
          type="button"
          className="wb-btn wb-btn--ghost notebook__action"
          data-notebook-entries
          aria-haspopup="dialog"
          onClick={onOpenEntries}
        >
          <Books weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.notebook.entries}</span>
        </button>
      </div>
    </div>
  );
}
