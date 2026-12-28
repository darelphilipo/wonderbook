import { useState } from 'react';
import { ArrowLeft, Stamp } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { playSound } from '../platform/sound';
import {
  EXPLORE_SHELVES,
  articleThumbSrc,
  loadReadIds,
  STARTER_ARTICLES,
  type StoryIndexEntry,
} from '../content/explore';
import { Modal } from './Modal';

/** T-STAMP1: up to `limit` newest earned stamps, from the read list order. */
export function newestStamps(
  readIds: string[],
  limit: number,
): StoryIndexEntry[] {
  const byId = new Map(STARTER_ARTICLES.map((article) => [article.id, article]));
  const seen = new Set<string>();
  const newest: StoryIndexEntry[] = [];
  for (let index = readIds.length - 1; index >= 0 && newest.length < limit; index -= 1) {
    const id = readIds[index];
    if (seen.has(id)) continue;
    seen.add(id);
    const article = byId.get(id);
    if (article) newest.push(article);
  }
  return newest;
}

/**
 * T9c-4a / T-STAMP1: My Stamps shows one round photo stamp per Starter story
 * the kid finished. The stamp is cut from the story photo, so it needs no new
 * assets. Unearned stamps stay a soft outline with the story name, never a
 * padlock. Every stamp opens its story, earned or not.
 * T-SCALE4b: Stamps are grouped by shelf with a shelf count. Only the first
 * shelf loads photos at once; later shelves use lazy loading while scrolling.
 * Back steps out one level through Modal + useOverlayHistory.
 */
export function StoryStamps({
  onClose,
  onOpenStory,
}: {
  onClose: () => void;
  onOpenStory: (storyId: string) => void;
}) {
  const [readIds] = useState(() => new Set(loadReadIds()));
  const earnedCount = STARTER_ARTICLES.filter((article) =>
    readIds.has(article.id),
  ).length;
  const shelfGroups = EXPLORE_SHELVES.map((shelf, index) => {
    const articles = STARTER_ARTICLES.filter(
      (article) => article.category === shelf.id,
    );
    const earned = articles.filter((article) =>
      readIds.has(article.id),
    ).length;
    return { shelf, articles, earned, eager: index === 0 };
  });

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
      labelledBy="story-stamps-title"
      onClose={close}
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-story-stamps-back
            onClick={goBack}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.trophies.back}</span>
          </button>
        </div>
      }
    >
      <div className="stamps" data-story-stamps-panel>
        <p className="overlay__eyebrow">{copy.trophies.title}</p>
        <h2 className="overlay__title" id="story-stamps-title">
          {copy.trophies.stampsTitle}
        </h2>
        <p className="stamps__count" data-story-stamps-count>
          {format(copy.trophies.stampsCount, {
            earned: earnedCount,
            total: STARTER_ARTICLES.length,
          })}
        </p>
        <p className="stamps__hint">{copy.trophies.stampsHint}</p>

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
                        <button
                          type="button"
                          className="stamps__open"
                          data-stamp-open={article.id}
                          onClick={() => onOpenStory(article.id)}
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
                        </button>
                        <span className="sr-only">
                          {earned
                            ? format(copy.trophies.stampsAlt, {
                                title: article.title,
                              })
                            : `${article.title}. ${copy.trophies.stampsLocked}`}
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
