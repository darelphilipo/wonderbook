import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Cake } from '@phosphor-icons/react';
import { articleThumbSrc, loadReadIds, STARTER_ARTICLES } from '../content/explore';
import type { LevelProgress } from '../content/levels';
import {
  ACTIVE_PROGRESS_SHELVES,
  loadProgress,
  visibleBadges,
  type ProgressReport,
} from '../content/progress';
import type { ReaderPicture } from '../content/readers';
import type { ThemeId } from '../content/themes';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { loadLevelProgress } from '../storage/levels';
import { DaysOld } from './DaysOld';
import { LevelCard } from './LevelCard';
import { Modal } from './Modal';
import { newestStamps, StoryStamps } from './StoryStamps';
import { TrophyBadges, type TrophyTarget } from './TrophyBadges';
import { TrophyLooks } from './TrophyLooks';

export type { TrophyTarget } from './TrophyBadges';

/**
 * T-PROG2: My Trophies is a read-only window onto the kid's local progress.
 * Stats, shelf bars and the badge shelf all come from `content/progress.ts`,
 * and the level card comes from the saved story records in `storage/levels.ts`.
 * Opening saves any newly earned badge date. Back-aware through Modal and
 * `useOverlayHistory`, with one left Back exit.
 */
export function MyTrophies({
  onClose,
  onOpenTarget,
  onOpenStory,
  theme,
  onThemeChange,
  readerPicture,
}: {
  onClose: () => void;
  onOpenTarget: (target: TrophyTarget) => void;
  onOpenStory: (storyId: string) => void;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  readerPicture: ReaderPicture;
}) {
  const [report, setReport] = useState<ProgressReport | null>(null);
  const [level, setLevel] = useState<LevelProgress | null>(null);
  const [failed, setFailed] = useState(false);
  const [daysOldOpen, setDaysOldOpen] = useState(false);
  const [stampsOpen, setStampsOpen] = useState(false);
  const [readIds] = useState(() => loadReadIds());

  useEffect(() => {
    let active = true;
    void loadProgress()
      .then((next) => {
        if (!active) return;
        setReport(next);
        setLevel(loadLevelProgress());
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const close = () => {
    void hapticTap();
    onClose();
  };

  const goBack = () => {
    playSound('back');
    close();
  };

  const closeDaysOld = useCallback(() => setDaysOldOpen(false), []);
  const closeStamps = useCallback(() => setStampsOpen(false), []);

  const readSet = new Set(readIds);
  const earnedStampCount = STARTER_ARTICLES.filter((article) =>
    readSet.has(article.id),
  ).length;
  const newestStampList = newestStamps(readIds, 4);

  // One shared helper keeps My Trophies and Parents' Corner in step (T-FIX23).
  const visible = visibleBadges(report ? report.badges : []);
  const earnedCount = visible.earned;
  const shelves = report
    ? ACTIVE_PROGRESS_SHELVES.filter(
        (shelf) => report.stats.stories.shelfTotals[shelf] > 0,
      )
    : [];

  return (
    <>
    <Modal
      variant="fullscreen"
      labelledBy="trophies-title"
      onClose={close}
      barClassName="trophies__bar"
      panelClassName="trophies-page"
      topBar={
        <button
          type="button"
          className="wb-btn wb-btn--ghost trophies__back"
          data-trophies-back
          onClick={goBack}
        >
          <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.trophies.back}</span>
        </button>
      }
    >
      <div className="trophies" data-trophies-panel>
        <h2 className="sr-only" id="trophies-title">
          {copy.trophies.title}
        </h2>
        <div className="trophies__top">
          {!failed && report && level && (
            <LevelCard progress={level} readerPicture={readerPicture} />
          )}
        </div>
        <div className="trophies__sheet">
        {!failed && report && level && (
          <>
            <section
              className="trophies__stats"
              aria-label={copy.trophies.statsLabel}
            >
              <div className="trophies__stat" data-trophy-stat="stories">
                <span className="trophies__stat-value">
                  {report.stats.stories.total}
                </span>
                <span className="trophies__stat-label">
                  {report.stats.stories.total === 1
                    ? copy.trophies.stats.storiesOne
                    : copy.trophies.stats.stories}
                </span>
              </div>
              <div className="trophies__stat" data-trophy-stat="stars">
                <span className="trophies__stat-value">
                  {report.stats.quizStars}
                </span>
                <span className="trophies__stat-label">
                  {report.stats.quizStars === 1
                    ? copy.trophies.stats.starsOne
                    : copy.trophies.stats.stars}
                </span>
              </div>
              <div className="trophies__stat" data-trophy-stat="days">
                <span className="trophies__stat-value">
                  {report.stats.daysExplored}
                </span>
                <span className="trophies__stat-label">
                  {report.stats.daysExplored === 1
                    ? copy.trophies.stats.daysOne
                    : copy.trophies.stats.days}
                </span>
              </div>
            </section>
            <section
              className="trophies__stamps"
              data-trophies-stamps
              aria-labelledby="trophies-stamps-title"
            >
              <div className="trophies__stamps-head">
                <div className="trophies__stamps-heading">
                  <h3
                    className="trophies__section-title"
                    id="trophies-stamps-title"
                  >
                    {copy.trophies.stampsTitle}
                  </h3>
                  <p className="trophies__count" data-trophies-stamps-count>
                    {format(copy.trophies.stampsCount, {
                      earned: earnedStampCount,
                      total: STARTER_ARTICLES.length,
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  className="wb-btn wb-btn--ghost trophies__stamps-all"
                  data-trophies-stamps-see-all
                  aria-haspopup="dialog"
                  onClick={() => {
                    playSound('tap');
                    void hapticTap();
                    setStampsOpen(true);
                  }}
                >
                  {copy.trophies.stampsSeeAll}
                </button>
              </div>
              {newestStampList.length === 0 ? (
                <p
                  className="trophies__stamps-empty"
                  data-trophies-stamps-empty
                >
                  {copy.trophies.stampsEmpty}
                </p>
              ) : (
                <ul className="trophies__stamps-row">
                  {newestStampList.map((article) => (
                    <li key={article.id} className="trophies__stamp-cell">
                      <button
                        type="button"
                        className="trophies__stamp"
                        data-trophies-stamp={article.id}
                        onClick={() => onOpenStory(article.id)}
                      >
                        <span className="stamps__ring" aria-hidden="true">
                          <img
                            className="stamps__photo"
                            src={articleThumbSrc(article)}
                            alt=""
                            decoding="async"
                            width={64}
                            height={64}
                          />
                        </span>
                        <span className="sr-only">{article.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        <section
          className="trophies__about"
          data-trophies-about
          aria-labelledby="trophies-about-label"
        >
          <div className="trophies__about-head">
            <p className="trophies__about-label" id="trophies-about-label">
              {copy.trophies.allAboutMe}
            </p>
            <button
              type="button"
              className="wb-btn wb-btn--ghost trophies__days-old"
              data-days-old-open
              aria-haspopup="dialog"
              onClick={() => {
                playSound('tap');
                void hapticTap();
                setDaysOldOpen(true);
              }}
            >
              <Cake weight="duotone" aria-hidden="true" focusable="false" />
              <span>{copy.daysOld.open}</span>
            </button>
          </div>
          <TrophyLooks theme={theme} onThemeChange={onThemeChange} />
        </section>

        {failed ? (
          <p
            className="entries__empty"
            role="alert"
            data-trophies-error
          >
            {copy.trophies.loadFailed}
          </p>
        ) : !report || !level ? (
          <p className="entries__empty" data-trophies-loading>
            {copy.trophies.loading}
          </p>
        ) : (
          <div className="trophies__layout">
            <div className="trophies__side">
              {shelves.length > 0 && (
                <section
                  className="trophies__shelves"
                  aria-labelledby="trophies-shelves-title"
                >
                  <h3
                    className="trophies__section-title"
                    id="trophies-shelves-title"
                  >
                    {copy.trophies.shelvesTitle}
                  </h3>
                  <ul className="trophies__shelf-list">
                    {shelves.map((shelf) => {
                      const current = report.stats.stories.byShelf[shelf];
                      const total = report.stats.stories.shelfTotals[shelf];
                      const percent =
                        total > 0
                          ? Math.min(100, Math.round((current / total) * 100))
                          : 0;
                      const shelfName = copy.trophies.shelves[shelf];
                      const line = format(copy.trophies.shelfProgress, {
                        current,
                        total,
                      });
                      return (
                        <li
                          key={shelf}
                          className="trophies__shelf"
                          data-trophy-shelf={shelf}
                        >
                          <p className="trophies__shelf-line">
                            <span className="trophies__shelf-name">
                              {shelfName}
                            </span>
                            <span className="trophies__shelf-count">
                              {line}
                            </span>
                          </p>
                          <div
                            className="trophies__bar"
                            role="progressbar"
                            aria-label={`${shelfName} ${line}`}
                            aria-valuemin={0}
                            aria-valuemax={total}
                            aria-valuenow={current}
                          >
                            <span
                              className="trophies__bar-fill"
                              data-trophy-bar={shelf}
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>

            <TrophyBadges
              badges={visible.badges}
              earnedCount={earnedCount}
              nextBadge={report.nextBadge}
              onOpenTarget={onOpenTarget}
            />
          </div>
        )}
        </div>
      </div>
    </Modal>

    {daysOldOpen && <DaysOld onClose={closeDaysOld} />}
    {stampsOpen && (
      <StoryStamps onClose={closeStamps} onOpenStory={onOpenStory} />
    )}
    </>
  );
}
