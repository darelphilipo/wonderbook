import type { CSSProperties } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import { MORE_COLORS } from '../content/paintColors';
import { copy } from '../i18n';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';

type NotebookColorPickerProps = {
  color: string;
  onPickColor: (value: string) => void;
  onClose: () => void;
};

/** The `More colors` page: 24 big dots, one tap picks and goes back to draw. */
export function NotebookColorPicker({
  color,
  onPickColor,
  onClose,
}: NotebookColorPickerProps) {
  return (
    <Modal
      variant="fullscreen"
      labelledBy="notebook-more-colors-title"
      onClose={onClose}
      barClassName="reader__bar stamps__top-bar"
      panelClassName="overlay__panel--reader stamps-page"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-notebook-more-colors-back
            onClick={() => {
              playSound('back');
              onClose();
            }}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.notebook.entriesBack}</span>
          </button>
        </div>
      }
    >
      <div className="paints" data-notebook-more-colors-panel>
        <h2 className="overlay__title" id="notebook-more-colors-title">
          {copy.notebook.moreColors}
        </h2>
        <div
          className="paints__grid"
          role="group"
          aria-label={copy.notebook.colorsLabel}
        >
          {MORE_COLORS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="paints__pick"
              style={{ '--swatch': entry.value } as CSSProperties}
              data-notebook-more-color={entry.id}
              aria-pressed={color === entry.value}
              aria-label={copy.notebook.colors[entry.id]}
              onClick={() => onPickColor(entry.value)}
            >
              <span className="paints__dot" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
