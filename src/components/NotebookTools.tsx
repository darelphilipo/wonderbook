/**
 * T-ARCH3a: the Field Notebook tool rail (colors, brush sizes, eraser, fill
 * bucket and paper tones). `FieldNotebook` owns the state; this panel only
 * draws it and reports taps back. T-FIX60 keeps the action buttons in
 * `NotebookActions`.
 */
import { useLayoutEffect, type CSSProperties } from 'react';
import { Eraser, PaintBucket, Stamp } from '@phosphor-icons/react';
import {
  articleThumbSrc,
  STARTER_ARTICLES,
} from '../content/explore';
import { usePhoneLayout } from '../hooks/usePhoneLayout';
import {
  scrollRowItemIntoView,
  useScrollFade,
} from '../hooks/useScrollFade';
import { copy } from '../i18n';
import { PAPERS, type PaperId } from '../storage/notebookDraft';
import { SKETCH_INK } from './notebookCanvas';

export type Tool =
  | 'sketch'
  | 'thin'
  | 'medium'
  | 'thick'
  | 'eraser'
  | 'fill'
  | 'stamp';

export const COLORS = [
  { id: 'charcoal', value: '#2b2118' },
  { id: 'red', value: '#c81d3a' },
  { id: 'orange', value: '#d9531e' },
  { id: 'yellow', value: '#e8b500' },
  { id: 'green', value: '#15803d' },
  { id: 'blue', value: '#1d4ed8' },
  { id: 'purple', value: '#6d28d9' },
  { id: 'brown', value: '#7a4b24' },
] as const;

export type ColorId = (typeof COLORS)[number]['id'];

export const BRUSHES: ReadonlyArray<{
  id: Exclude<Tool, 'eraser' | 'fill' | 'stamp'>;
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
  pickedStamp: string | null;
  onPickColor: (value: string) => void;
  onPickTool: (tool: Tool) => void;
  onPickPaper: (value: string) => void;
  onOpenStamps: () => void;
};

export function NotebookTools({
  tool,
  color,
  paper,
  pickedStamp,
  onPickColor,
  onPickTool,
  onPickPaper,
  onOpenStamps,
}: NotebookToolsProps) {
  const activeStamp =
    tool === 'stamp' && pickedStamp
      ? STARTER_ARTICLES.find((article) => article.id === pickedStamp) ?? null
      : null;

  // T-INK4: on phones the eight colors share one sideways row with the shared
  // edge fade; the picked swatch scrolls fully into view.
  const isPhone = usePhoneLayout();
  const { wrapRef: colorsWrapRef, rowRef: colorsRowRef } =
    useScrollFade<HTMLDivElement>(isPhone, [color]);

  useLayoutEffect(() => {
    const row = colorsRowRef.current;
    if (!isPhone || !row) return;
    const activeId = COLORS.find((entry) => entry.value === color)?.id;
    if (!activeId) return;
    const active = row.querySelector<HTMLElement>(
      `[data-notebook-color="${activeId}"]`,
    );
    if (!active) return;
    scrollRowItemIntoView(row, active);
  }, [isPhone, color, colorsRowRef]);

  return (
    <div
      className="notebook__rail"
      role="group"
      aria-label={copy.notebook.toolsLabel}
      data-notebook-tools
    >
      <div className="notebook__field notebook__field--colors">
        <span className="notebook__label">{copy.notebook.groupColor}</span>
        <div
          className="shelf-scroll-wrap notebook__colors-wrap"
          ref={colorsWrapRef}
          data-fade-left="false"
          data-fade-right="false"
        >
          <div
            className="notebook__group"
            role="group"
            aria-label={copy.notebook.colorsLabel}
            data-notebook-colors
            ref={colorsRowRef}
          >
            {COLORS.map((entry) => {
              const isActive =
                tool !== 'eraser' &&
                tool !== 'sketch' &&
                tool !== 'stamp' &&
                color === entry.value;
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

      <div className="notebook__field">
        <span className="notebook__label">{copy.notebook.groupStamps}</span>
        <div
          className="notebook__group"
          role="group"
          aria-label={copy.notebook.groupStamps}
          data-notebook-stamps-group
        >
          <button
            type="button"
            className="notebook__tool wb-btn wb-btn--ghost"
            data-notebook-stamps
            aria-pressed={tool === 'stamp'}
            aria-label={copy.notebook.groupStamps}
            aria-haspopup="dialog"
            onClick={onOpenStamps}
          >
            {activeStamp ? (
              <span className="notebook__stamp-photo" aria-hidden="true">
                <img
                  className="stamps__photo"
                  src={articleThumbSrc(activeStamp)}
                  alt=""
                  width={40}
                  height={40}
                  decoding="async"
                />
              </span>
            ) : (
              <Stamp weight="duotone" aria-hidden="true" focusable="false" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
