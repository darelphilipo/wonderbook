import { useState } from 'react';
import { ArrowLeft, Stamp } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { playSound } from '../platform/sound';
import {
  articleThumbSrc,
  loadReadIds,
  STARTER_ARTICLES,
} from '../content/explore';
import { Modal } from './Modal';

/**
 * T9c-4a: My Stamps shows one round photo stamp per Starter story the kid
 * finished. The stamp is cut from the story photo, so it needs no new assets.
 * Unearned stamps stay a soft outline with the story name, never a padlock.
 * Back steps out one level through Modal + useOverlayHistory.
 */
export function NotebookStamps({ onClose }: { onClose: () => void }) {
  const [readIds] = useState(() => new Set(loadReadIds()));
  const earnedCount = STARTER_ARTICLES.filter((article) =>
    readIds.has(article.id),
  ).length;

  const close = () => {
    playSound('tap');
    onClose();
  };

  return (
    <Modal
      variant="fullscreen"
      labelledBy="notebook-stamps-title"
      onClose={close}
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-notebook-stamps-back
            onClick={close}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.notebook.stampsBack}</span>
          </button>
        </div>
      }
    >
      <div className="stamps" data-notebook-stamps-panel>
        <p className="overlay__eyebrow">{copy.tabs.notebook.label}</p>
        <h2 className="overlay__title" id="notebook-stamps-title">
          {copy.notebook.stampsTitle}
        </h2>
        <p className="stamps__count" data-notebook-stamps-count>
          {format(copy.notebook.stampsCount, {
            earned: earnedCount,
            total: STARTER_ARTICLES.length,
          })}
        </p>
        <p className="stamps__hint">{copy.notebook.stampsHint}</p>

        <ul className="stamps__list" aria-label={copy.notebook.stampsGridLabel}>
          {STARTER_ARTICLES.map((article) => {
            const earned = readIds.has(article.id);
            return (
              <li
                key={article.id}
                className="stamps__item"
                data-stamp-id={article.id}
                data-stamp-earned={earned ? 'true' : 'false'}
              >
                <span className="stamps__ring" aria-hidden="true">
                  {earned ? (
                    <img
                      className="stamps__photo"
                      src={articleThumbSrc(article)}
                      alt=""
                      decoding="async"
                      width={96}
                      height={96}
                    />
                  ) : (
                    <Stamp
                      className="stamps__outline"
                      weight="duotone"
                      aria-hidden="true"
                      focusable="false"
                    />
                  )}
                </span>
                <span className="stamps__name">{article.title}</span>
                <span className="sr-only">
                  {earned
                    ? format(copy.notebook.stampsAlt, { title: article.title })
                    : `${article.title}. ${copy.notebook.stampsLocked}`}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Modal>
  );
}
