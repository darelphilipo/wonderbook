import { useCallback, useEffect, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  Binoculars,
  BookOpen,
  Books,
  Cake,
  CalendarCheck,
  CalendarDots,
  CastleTurret,
  CheckCircle,
  Compass,
  Crown,
  Footprints,
  Gear,
  Globe,
  Heartbeat,
  Leaf,
  NotePencil,
  PaintBrush,
  PawPrint,
  Rocket,
  ShootingStar,
  Sparkle,
  Star,
  Sun,
  Trophy,
} from '@phosphor-icons/react';
import { articleThumbSrc, loadReadIds, STARTER_ARTICLES } from '../content/explore';
import type { LevelProgress } from '../content/levels';
import {
  ACTIVE_PROGRESS_SHELVES,
  BADGE_RULES,
  loadProgress,
  visibleBadges,
  type BadgeId,
  type ProgressReport,
} from '../content/progress';
import { shelfColorStyle } from '../content/shelves';
import { THEMES, type ThemeId } from '../content/themes';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { loadLevelProgress } from '../storage/levels';
import { DaysOld } from './DaysOld';
import type { CategoryFilter } from './ExploreSearch';
import { LevelCard } from './LevelCard';
import { Modal } from './Modal';
import { newestStamps, StoryStamps } from './StoryStamps';

/** T-LEVEL1d: where a not-yet badge takes the kid when tapped. */
export type TrophyTarget =
  | { tab: 'explore'; shelf: CategoryFilter }
  | { tab: 'notebook' };

/** Shelf badges open their shelf, drawing/card badges open Notebook, and
 * reading badges open Explore on All. */
function badgeTarget(id: BadgeId): TrophyTarget {
  const rule = BADGE_RULES.find((item) => item.id === id);
  if (rule?.metric === 'drawings' || rule?.metric === 'cards') {
    return { tab: 'notebook' };
  }
  if (rule?.metric === 'shelf' && rule.shelf) {
    return { tab: 'explore', shelf: rule.shelf };
  }
  return { tab: 'explore', shelf: 'all' };
}

/** One jewel medallion icon for each local badge, keyed by badge id. */
const BADGE_ICONS = {
  'first-story': BookOpen,
  'stories-5': Books,
  'stories-10': Compass,
  'stories-25': Sparkle,
  'stories-50': Trophy,
  'stories-100': Crown,
  'stories-250': Binoculars,
  'animals-expert': PawPrint,
  'space-expert': Rocket,
  'history-expert': CastleTurret,
  'dinosaurs-expert': Footprints,
  'body-expert': Heartbeat,
  'earth-expert': Leaf,
  'machines-expert': Gear,
  'world-expert': Globe,
  'first-star': Star,
  'stars-10': ShootingStar,
  'deep-diver': Anchor,
  'first-drawing': PaintBrush,
  'first-card': NotePencil,
  'days-3': Sun,
  'days-7': CalendarDots,
  'days-14': CalendarCheck,
} as const satisfies Record<BadgeId, unknown>;

type BadgeKind = 'shelf' | 'reading' | 'quiz' | 'notebook' | 'day';

/** Which jewel color an earned badge gets (T-KID2). */
function badgeKind(id: BadgeId): BadgeKind {
  const rule = BADGE_RULES.find((item) => item.id === id);
  if (!rule) return 'reading';
  if (rule.metric === 'shelf') return 'shelf';
  if (rule.metric === 'stars') return 'quiz';
  if (rule.metric === 'drawings' || rule.metric === 'cards') return 'notebook';
  if (rule.metric === 'days') return 'day';
  return 'reading';
}

/** Shelf Expert badges borrow their shelf jewel color. */
function badgeShelf(id: BadgeId): string | null {
  const rule = BADGE_RULES.find((item) => item.id === id);
  return rule?.metric === 'shelf' && rule.shelf ? rule.shelf : null;
}

const BADGE_ORDER = new Map<string, number>(
  BADGE_RULES.map((rule, index) => [rule.id, index]),
);

/**
 * T-KID2: earned badges first, newest first. The rest show the closest to
 * done first so a kid sees the easiest next win at the top and on the left.
 */
function sortBadgesForDisplay(badges: ProgressReport['badges']) {
  return [...badges].sort((a, b) => {
    if (a.earned !== b.earned) return a.earned ? -1 : 1;
    if (a.earned && b.earned) {
      const dateA = a.earnedDate ?? '';
      const dateB = b.earnedDate ?? '';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
    } else if (a.remaining !== b.remaining) {
      return a.remaining - b.remaining;
    }
    return (
      (BADGE_ORDER.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
      (BADGE_ORDER.get(b.id) ?? Number.MAX_SAFE_INTEGER)
    );
  });
}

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
}: {
  onClose: () => void;
  onOpenTarget: (target: TrophyTarget) => void;
  onOpenStory: (storyId: string) => void;
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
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
  const badges = sortBadgesForDisplay(visible.badges);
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
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-trophies-back
            onClick={goBack}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.trophies.back}</span>
          </button>
        </div>
      }
    >
      <div className="trophies" data-trophies-panel>
        <h2 className="overlay__title" id="trophies-title">
          {copy.trophies.title}
        </h2>

        {!failed && report && level && (
          <>
            <LevelCard progress={level} />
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
          <div
            className="trophies__look"
            data-theme-picker
            role="group"
            aria-labelledby="trophies-look-label"
          >
            <p className="trophies__about-label" id="trophies-look-label">
              {copy.themes.pick}
            </p>
            <div className="trophies__look-options">
              {THEMES.map((entry) => {
                const picked = theme === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className="trophies__look-option"
                    data-theme-option={entry.id}
                    aria-pressed={picked}
                    onClick={() => {
                      playSound('tap');
                      void hapticTap();
                      onThemeChange(entry.id);
                    }}
                  >
                    <span
                      className="trophies__look-preview"
                      data-theme-preview={entry.id}
                      aria-hidden="true"
                    />
                    <span className="trophies__look-name">
                      {copy.themes[entry.nameKey]}
                    </span>
                    {picked && (
                      <span
                        className="trophies__look-check"
                        data-theme-check={entry.id}
                        aria-hidden="true"
                      >
                        <CheckCircle weight="fill" focusable="false" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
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
          <>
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
                  const kind = badgeKind(badge.id);
                  const shelf = badgeShelf(badge.id);
                  const earnedDate = friendlyDate(badge.earnedDate);
                  const unitCopy = copy.progress.badges[badge.id];
                  const unit =
                    badge.remaining === 1
                      ? unitCopy.unitOne
                      : unitCopy.unitMany;
                  const target = badge.earned ? null : badgeTarget(badge.id);
                  const badgeContent = (
                    <>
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
                    </>
                  );
                  return (
                    <li
                      key={badge.id}
                      className="trophies__badge-cell"
                      data-trophy-badge={badge.id}
                      data-earned={badge.earned}
                      data-badge-group={kind}
                      style={shelf ? shelfColorStyle(shelf) : undefined}
                    >
                      {target ? (
                        <button
                          type="button"
                          className="trophies__badge trophies__badge--target"
                          data-trophy-open={badge.id}
                          onClick={() => onOpenTarget(target)}
                        >
                          {badgeContent}
                          <span
                            className="trophies__badge-go"
                            data-trophy-arrow
                            aria-hidden="true"
                          >
                            <ArrowRight weight="bold" focusable="false" />
                          </span>
                        </button>
                      ) : (
                        <div className="trophies__badge">{badgeContent}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
          </>
        )}
      </div>
    </Modal>

    {daysOldOpen && <DaysOld onClose={closeDaysOld} />}
    {stampsOpen && (
      <StoryStamps onClose={closeStamps} onOpenStory={onOpenStory} />
    )}
    </>
  );
}
