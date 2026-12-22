import { useCallback, useEffect, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  Binoculars,
  BookOpen,
  Books,
  Cake,
  CalendarCheck,
  CalendarDots,
  CastleTurret,
  Compass,
  Crown,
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
  visibleBadges,
  type BadgeId,
  type ProgressReport,
  type StarChartConstellation,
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
  'stories-100': Crown,
  'stories-250': Binoculars,
  'animals-expert': PawPrint,
  'space-expert': Rocket,
  'history-expert': CastleTurret,
  'dinosaurs-expert': Footprints,
  'first-star': Star,
  'stars-10': Medal,
  'deep-diver': Anchor,
  'first-drawing': PaintBrush,
  'first-card': NotePencil,
  'days-3': Sun,
  'days-7': CalendarDots,
  'days-14': CalendarCheck,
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

const SKY_WIDTH = 160;
const SKY_HEIGHT = 90;

/** Fixed star shapes for the bundled shelf sizes, plus a zigzag for packs. */
const CURATED_SKY_POINTS: Record<
  number,
  ReadonlyArray<readonly [number, number]>
> = {
  1: [[80, 44]],
  2: [[48, 58], [112, 30]],
  3: [[30, 62], [80, 20], [130, 58]],
  4: [[24, 56], [60, 20], [110, 30], [136, 68]],
  5: [[20, 60], [44, 22], [80, 48], [116, 18], [142, 58]],
};

function skyPoints(count: number): Array<{ x: number; y: number }> {
  const curated = CURATED_SKY_POINTS[count];
  if (curated) return curated.map(([x, y]) => ({ x, y }));
  if (count <= 0) return skyPoints(3);
  const cols = 5;
  const rows = Math.ceil(count / cols);
  const marginX = 18;
  const marginY = 16;
  const points: Array<{ x: number; y: number }> = [];
  for (let index = 0; index < count; index += 1) {
    const row = Math.floor(index / cols);
    const col = index % cols;
    const offset =
      rows > 1 ? (row * (SKY_HEIGHT - marginY * 2)) / (rows - 1) : 0;
    let x =
      marginX + (col * (SKY_WIDTH - marginX * 2)) / (cols - 1);
    if (row % 2 === 1) x = SKY_WIDTH - x;
    points.push({ x, y: marginY + offset });
  }
  return points;
}

function starPolygon(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
): string {
  const coords: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    coords.push(
      `${(cx + Math.cos(angle) * radius).toFixed(1)},${(
        cy +
        Math.sin(angle) * radius
      ).toFixed(1)}`,
    );
  }
  return coords.join(' ');
}

/** One shelf's sky: stars light one by one as its Quick Quizzes are done. */
function ConstellationSky({
  constellation,
}: {
  constellation: StarChartConstellation;
}) {
  const { shelf, stars, lit, total } = constellation;
  const soon = total === 0;
  const points = skyPoints(total);
  const outer = soon ? 6.2 : total > 9 ? 4.6 : total > 5 ? 5.8 : 7.4;
  const inner = outer * 0.46;
  const shelfName = copy.trophies.shelves[shelf];
  const label = soon
    ? format(copy.trophies.starChart.skySoonLabel, { shelf: shelfName })
    : format(copy.trophies.starChart.skyLabel, {
        shelf: shelfName,
        lit,
        total,
      });

  return (
    <svg
      className="star-chart__svg"
      viewBox={`0 0 ${SKY_WIDTH} ${SKY_HEIGHT}`}
      role="img"
      aria-label={label}
    >
      {points.slice(0, -1).map((from, index) => {
        const to = points[index + 1];
        const lineLit = Boolean(
          !soon && stars[index]?.lit && stars[index + 1]?.lit,
        );
        return (
          <line
            key={`line-${index}`}
            className="star-chart__line"
            data-star-line
            data-lit={soon ? 'placeholder' : lineLit}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
          />
        );
      })}
      {points.map((point, index) => {
        const story = stars[index];
        const litStar = Boolean(!soon && story?.lit);
        return (
          <polygon
            key={story?.storyId ?? `sky-star-${index}`}
            className="star-chart__star"
            data-star-story={story?.storyId}
            data-lit={soon ? 'placeholder' : litStar}
            points={starPolygon(point.x, point.y, outer, inner)}
          />
        );
      })}
    </svg>
  );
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

  // One shared helper keeps My Trophies and Parents' Corner in step (T-FIX23).
  const visible = visibleBadges(report ? report.badges : []);
  const badges = visible.badges;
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
            onClick={close}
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
          <>
            <section
              className="trophies__chart"
              data-star-chart
              aria-labelledby="star-chart-title"
            >
              <div className="trophies__chart-head">
                <h3
                  className="trophies__section-title"
                  id="star-chart-title"
                >
                  {copy.trophies.starChart.title}
                </h3>
                <p className="trophies__chart-intro" data-star-chart-intro>
                  {copy.trophies.starChart.intro}
                </p>
              </div>
              <div className="star-chart__grid">
                {report.stats.starChart.constellations.map((constellation) => (
                  <div
                    key={constellation.shelf}
                    className="star-chart__constellation"
                    data-constellation={constellation.shelf}
                    data-lit-count={constellation.lit}
                    data-star-total={constellation.total}
                  >
                    <ConstellationSky constellation={constellation} />
                    <p className="star-chart__name">
                      {copy.trophies.shelves[constellation.shelf]}
                    </p>
                    <p
                      className="star-chart__count"
                      data-constellation-count={constellation.shelf}
                    >
                      {constellation.total > 0
                        ? format(copy.trophies.starChart.count, {
                            lit: constellation.lit,
                            total: constellation.total,
                          })
                        : copy.trophies.starChart.soon}
                    </p>
                  </div>
                ))}
                <div
                  className="star-chart__wonder"
                  data-wonder-star
                  data-unlocked={report.stats.starChart.wonderStarUnlocked}
                >
                  <span
                    className="wb-medallion wb-medallion--brass star-chart__wonder-medallion"
                    aria-hidden="true"
                  >
                    <Star weight="fill" focusable="false" />
                  </span>
                  <div className="star-chart__wonder-text">
                    <p className="star-chart__wonder-title">
                      {copy.trophies.starChart.wonderStar}
                    </p>
                    <p
                      className="star-chart__wonder-note"
                      data-wonder-star-note
                    >
                      {format(
                        report.stats.starChart.wonderStarUnlocked
                          ? copy.trophies.starChart.wonderUnlocked
                          : copy.trophies.starChart.wonderLocked,
                        { total: report.stats.starChart.totalStars },
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </section>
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
          </>
        )}
      </div>
    </Modal>

    {daysOldOpen && <DaysOld onClose={closeDaysOld} />}
    </>
  );
}
