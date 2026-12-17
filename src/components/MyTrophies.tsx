import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Books,
  Cake,
  CalendarDots,
  CastleTurret,
  Compass,
  Footprints,
  Medal,
  NotePencil,
  PaintBrush,
  PawPrint,
  Rocket,
  Sparkle,
  Star,
  Sun,
  Trophy,
} from '@phosphor-icons/react';
import {
  ACTIVE_PROGRESS_SHELVES,
  loadProgress,
  type BadgeId,
  type ProgressReport,
} from '../content/progress';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { DaysOld } from './DaysOld';
import { Modal } from './Modal';

/** One jewel medallion icon for each local badge, keyed by badge id. */
const BADGE_ICONS = {
  'first-story': BookOpen,
  'stories-5': Books,
  'stories-10': Compass,
  'stories-25': Sparkle,
  'stories-50': Trophy,
  'animals-expert': PawPrint,
  'space-expert': Rocket,
  'history-expert': CastleTurret,
  'dinosaurs-expert': Footprints,
  'first-star': Star,
  'stars-10': Medal,
  'first-drawing': PaintBrush,
  'first-card': NotePencil,
  'days-3': Sun,
  'days-7': CalendarDots,
  'days-14': Medal,
} as const satisfies Record<BadgeId, unknown>;

/** Turn a stored `YYYY-MM-DD` badge date into a short kid-readable date. */
function friendlyDate(dateKey: string | null): string {
  if (!dateKey) return '';
  const parts = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) return dateKey;
  const date = new Date(
    Number(parts[1]),
    Number(parts[2]) - 1,
    Number(parts[3]),
  );
  if (Number.isNaN(date.getTime())) return dateKey;
  try {
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return dateKey;
  }
}

/**
 * T-PROG2: My Trophies is a read-only window onto the kid's local progress.
 * Stats, shelf bars and the badge shelf all come from `content/progress.ts`,
 * which saves any newly earned badge date on open. Back-aware through Modal
 * and `useOverlayHistory`, with one left Back exit.
 */
export function MyTrophies({ onClose }: { onClose: () => void }) {
  const [report, setReport] = useState<ProgressReport | null>(null);
  const [failed, setFailed] = useState(false);
  const [daysOldOpen, setDaysOldOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void loadProgress()
      .then((next) => {
        if (active) setReport(next);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const close = () => {
    playSound('tap');
    void hapticTap();
    onClose();
  };

  const closeDaysOld = useCallback(() => setDaysOldOpen(false), []);

  // Empty shelves (a future pack) keep their badge hidden until they ship,
  // while any badge already earned stays on the shelf forever.
  const badges = report
    ? report.badges.filter((badge) => badge.goal > 0 || badge.earned)
    : [];
  const earnedCount = badges.filter((badge) => badge.earned).length;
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
      describedBy="trophies-intro"
      onClose={close}
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-trophies-back
            onClick={close}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.trophies.back}</span>
          </button>
        </div>
      }
    >
      <div className="trophies" data-trophies-panel>
        <p className="overlay__eyebrow">{copy.trophies.eyebrow}</p>
        <h2 className="overlay__title" id="trophies-title">
          {copy.trophies.title}
        </h2>
        <p className="overlay__body" id="trophies-intro">
          {copy.trophies.intro}
        </p>

        <section
          className="trophies__about"
          data-trophies-about
          aria-labelledby="trophies-about-label"
        >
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
        </section>

        {failed ? (
          <p
            className="entries__empty"
            role="alert"
            data-trophies-error
          >
            {copy.trophies.loadFailed}
          </p>
        ) : !report ? (
          <p className="entries__empty" data-trophies-loading>
            {copy.trophies.loading}
          </p>
        ) : (
          <div className="trophies__layout">
            <div className="trophies__side">
              <section
                className="trophies__stats"
                aria-label={copy.trophies.statsLabel}
              >
                <div className="trophies__stat" data-trophy-stat="stories">
                  <span className="trophies__stat-value">
                    {report.stats.stories.total}
                  </span>
                  <span className="trophies__stat-label">
                    {copy.trophies.stats.stories}
                  </span>
                </div>
                <div className="trophies__stat" data-trophy-stat="stars">
                  <span className="trophies__stat-value">
                    {report.stats.quizStars}
                  </span>
                  <span className="trophies__stat-label">
                    {copy.trophies.stats.stars}
                  </span>
                </div>
                <div className="trophies__stat" data-trophy-stat="days">
                  <span className="trophies__stat-value">
                    {report.stats.daysExplored}
                  </span>
                  <span className="trophies__stat-label">
                    {copy.trophies.stats.days}
                  </span>
                </div>
              </section>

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
                      const line = format(copy.trophies.shelfProgress, {
                        current,
                        total,
                        shelf: copy.trophies.shelves[shelf],
                      });
                      return (
                        <li
                          key={shelf}
                          className="trophies__shelf"
                          data-trophy-shelf={shelf}
                        >
                          <p className="trophies__shelf-line">{line}</p>
                          <div
                            className="trophies__bar"
                            role="progressbar"
                            aria-label={line}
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

            <section
              className="trophies__badges"
              aria-labelledby="trophies-badges-title"
            >
              <div className="trophies__badges-head">
                <h3
                  className="trophies__section-title"
                  id="trophies-badges-title"
                >
                  {copy.trophies.badgesTitle}
                </h3>
                <p className="trophies__count" data-trophy-earned-count>
                  {format(copy.trophies.earnedCount, {
                    earned: earnedCount,
                    total: badges.length,
                  })}
                </p>
              </div>

              {report.nextBadge && (
                <p className="trophies__next" data-trophy-next>
                  {report.nextBadge.message}
                </p>
              )}

              <ul className="trophies__grid">
                {badges.map((badge) => {
                  const Icon = BADGE_ICONS[badge.id];
                  const earnedDate = friendlyDate(badge.earnedDate);
                  const unitCopy = copy.progress.badges[badge.id];
                  const unit =
                    badge.remaining === 1
                      ? unitCopy.unitOne
                      : unitCopy.unitMany;
                  return (
                    <li
                      key={badge.id}
                      className="trophies__badge"
                      data-trophy-badge={badge.id}
                      data-earned={badge.earned}
                    >
                      <span
                        className="wb-medallion trophies__medallion"
                        data-trophy-medallion={badge.id}
                        aria-hidden="true"
                      >
                        <Icon weight="duotone" focusable="false" />
                      </span>
                      <h4 className="trophies__badge-title">{badge.title}</h4>
                      {badge.earned ? (
                        <p
                          className="trophies__badge-note"
                          data-trophy-earned-date={badge.id}
                        >
                          {earnedDate
                            ? format(copy.trophies.earnedOn, {
                                date: earnedDate,
                              })
                            : copy.trophies.earned}
                        </p>
                      ) : (
                        <p
                          className="trophies__badge-left"
                          data-trophy-left={badge.id}
                        >
                          {format(copy.progress.moreToGo, {
                            count: badge.remaining,
                            unit,
                          })}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}
      </div>
    </Modal>

    {daysOldOpen && <DaysOld onClose={closeDaysOld} />}
    </>
  );
}
