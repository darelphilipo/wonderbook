import { useState } from 'react';
import { ArrowLeft, Stamp } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { playSound } from '../platform/sound';
import {
  articleThumbSrc,
  loadReadIds,
  STARTER_ARTICLES,
} from '../content/explore';
import { SHELVES } from '../content/shelves';
import { Modal } from './Modal';

/**
 * T9c-4a: My Stamps shows one round photo stamp per Starter story the kid
 * finished. The stamp is cut from the story photo, so it needs no new assets.
 * Unearned stamps stay a soft outline with the story name, never a padlock.
 * T-SCALE4b: Stamps are grouped by shelf with a shelf count. Only the first
 * shelf loads photos at once; later shelves use lazy loading while scrolling.
 * Back steps out one level through Modal + useOverlayHistory.
 */
export function NotebookStamps({ onClose }: { onClose: () => void }) {
  const [readIds] = useState(() => new Set(loadReadIds()));
  const earnedCount = STARTER_ARTICLES.filter((article) =>
    readIds.has(article.id),
  ).length;
  const shelfGroups = SHELVES.map((shelf, index) => {
    const articles = STARTER_ARTICLES.filter(
      (article) => article.category === shelf.id,
    );
    const earned = articles.filter((article) =>
      readIds.has(article.id),
    ).length;
    return { shelf, articles, earned, eager: index === 0 };
  });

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

        <div className="stamps__groups">
          {shelfGroups.map(({ shelf, articles, earned: shelfEarned, eager }) => {
            const label = copy.explore.categories[shelf.labelKey];
            const headingId = `stamps-shelf-${shelf.id}`;
            return (
              <section
                key={shelf.id}
                className="stamps__shelf"
                data-stamp-shelf={shelf.id}
                aria-labelledby={headingId}
              >
                <div className="stamps__shelf-head">
                  <h3 className="stamps__shelf-title" id={headingId}>
                    {label}
                  </h3>
                  <span className="stamps__shelf-count" data-stamp-shelf-count>
                    {format(copy.explore.shelfReadProgress, {
                      current: shelfEarned,
                      total: articles.length,
                    })}
                  </span>
                </div>
                <ul className="stamps__list" aria-labelledby={headingId}>
                  {articles.map((article) => {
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
                              loading={eager ? undefined : 'lazy'}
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
                            ? format(copy.notebook.stampsAlt, {
                                title: article.title,
                              })
                            : `${article.title}. ${copy.notebook.stampsLocked}`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
