import { useState } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import {
  articleThumbSrc,
  loadReadIds,
  STARTER_ARTICLES,
} from '../content/explore';
import { copy, format } from '../i18n';
import { playSound } from '../platform/sound';
import type { NotebookStamp } from '../storage/notebookPages';
import { Modal } from './Modal';
import { RexMascot } from './RexMascot';
import { newestStamps } from './StoryStamps';

const STAMP_SIZES: ReadonlyArray<{
  id: NotebookStamp['size'];
  label: string;
}> = [
  { id: 'small', label: copy.notebook.stampSizeSmall },
  { id: 'medium', label: copy.notebook.stampSizeMedium },
  { id: 'large', label: copy.notebook.stampSizeBig },
];

type NotebookStampPickerProps = {
  size: NotebookStamp['size'];
  pickedStamp: string | null;
  onPickSize: (size: NotebookStamp['size']) => void;
  onPickStamp: (stampId: string) => void;
  onClose: () => void;
};

/**
 * T9c-4b-3: the Field Notebook stamp picker. It reads the earned list each
 * time it opens, shows only earned stamps newest first, and remembers the
 * chosen size and stamp in FieldNotebook while the Notebook stays open.
 */
export function NotebookStampPicker({
  size,
  pickedStamp,
  onPickSize,
  onPickStamp,
  onClose,
}: NotebookStampPickerProps) {
  const [earned] = useState(() =>
    newestStamps(loadReadIds(), STARTER_ARTICLES.length),
  );

  const close = () => {
    onClose();
  };

  const goBack = () => {
    playSound('back');
    close();
  };

  return (
    <Modal
      variant="fullscreen"
      labelledBy="notebook-stamps-title"
      onClose={close}
      barClassName="reader__bar stamps__top-bar"
      panelClassName="overlay__panel--reader stamps-page"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-notebook-stamps-back
            onClick={goBack}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.notebook.entriesBack}</span>
          </button>
        </div>
      }
    >
      <div
        className="stamps notebook__stamp-picker"
        data-notebook-stamps-panel
      >
        <p className="overlay__eyebrow">{copy.tabs.notebook.label}</p>
        <h2 className="overlay__title" id="notebook-stamps-title">
          {copy.notebook.stampsTitle}
        </h2>

        {earned.length === 0 ? (
          <div className="notebook__stamps-empty" data-notebook-stamps-empty>
            <RexMascot pose="peeking" />
            <p className="stamps__hint">{copy.notebook.stampEmpty}</p>
          </div>
        ) : (
          <>
            <div
              className="notebook__stamp-sizes"
              role="group"
              aria-label={copy.notebook.stampSizeLabel}
              data-notebook-stamp-sizes
            >
              {STAMP_SIZES.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className="wb-btn wb-btn--ghost notebook__stamp-size"
                  data-notebook-stamp-size={entry.id}
                  aria-pressed={size === entry.id}
                  onClick={() => onPickSize(entry.id)}
                >
                  {entry.label}
                </button>
              ))}
            </div>

            <ul className="stamps__list" data-notebook-stamp-list>
              {earned.map((article, index) => (
                <li
                  key={article.id}
                  className="stamps__item"
                  data-stamp-id={article.id}
                  data-stamp-earned="true"
                >
                  <button
                    type="button"
                    className="stamps__open"
                    data-notebook-stamp-pick={article.id}
                    aria-pressed={pickedStamp === article.id}
                    onClick={() => onPickStamp(article.id)}
                  >
                    <span className="stamps__ring" aria-hidden="true">
                      <img
                        className="stamps__photo"
                        src={articleThumbSrc(article)}
                        alt=""
                        decoding="async"
                        loading={index < 12 ? undefined : 'lazy'}
                        width={96}
                        height={96}
                      />
                    </span>
                    <span className="stamps__name">{article.title}</span>
                  </button>
                  <span className="sr-only">
                    {format(copy.trophies.stampsAlt, {
                      title: article.title,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}
