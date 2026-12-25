import { useEffect, useMemo, useState } from 'react';
import { copy, format } from '../i18n';
import {
  calculateProgress,
  evaluateBadges,
  loadBadgeDates,
  loadProgressSnapshot,
  visibleBadges,
} from '../content/progress';
import { readingLogLastDays } from '../storage/readingLog';

type ParentsSummary = {
  badgesEarned: number;
  badgeTotal: number;
  stories: number;
  stars: number;
  cards: number;
  drawings: number;
  days: number;
};

/** Seven-day reading log with the read-only progress summary (T-ARCH3c). */
export function ReadingLogPanel({ readerName }: { readerName?: string }) {
  const [summary, setSummary] = useState<ParentsSummary | null>(null);

  const logDays = useMemo(() => readingLogLastDays(7), []);

  // Badge and stats summary is read-only: no badge dates are saved here.
  useEffect(() => {
    let cancelled = false;
    const loadSummary = async () => {
      const stats = calculateProgress(await loadProgressSnapshot());
      const visible = visibleBadges(evaluateBadges(stats, loadBadgeDates()));
      if (cancelled) return;
      setSummary({
        badgesEarned: visible.earned,
        badgeTotal: visible.total,
        stories: stats.stories.total,
        stars: stats.quizStars,
        cards: stats.factCards,
        drawings: stats.drawings,
        days: stats.daysExplored,
      });
    };
    void loadSummary().catch(() => {
      if (!cancelled) setSummary(null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const logToday = logDays.length > 0 ? logDays[logDays.length - 1] : null;
  const logMaxMinutes = Math.max(1, ...logDays.map((day) => day.minutes));

  return (
    <section
      className="parents-log"
      data-parents-log
      aria-labelledby="parents-log-title"
    >
      <h3 className="parents-log__title" id="parents-log-title">
        {readerName
          ? format(copy.readers.logTitle, { name: readerName })
          : copy.parents.readingLogTitle}
      </h3>
      <p className="parents-log__body">{copy.parents.readingLogBody}</p>
      <p className="parents-log__today" data-parents-log-today>
        {format(copy.parents.readingLogToday, {
          minutes: logToday?.minutes ?? 0,
        })}
      </p>
      <ul className="parents-log__bars">
        {logDays.map((day) => {
          const dayName = copy.parents.readingLogDays[day.dayIndex];
          const height =
            day.minutes > 0
              ? Math.max(8, Math.round((day.minutes / logMaxMinutes) * 100))
              : 4;
          return (
            <li
              key={day.dateKey}
              className="parents-log__day"
              data-log-bar={day.dateKey}
              data-minutes={day.minutes}
            >
              <span className="parents-log__track" aria-hidden="true">
                <span
                  className="parents-log__fill"
                  style={{ height: `${height}%` }}
                />
              </span>
              <span className="parents-log__count" aria-hidden="true">
                {day.minutes}
              </span>
              <span className="parents-log__label" aria-hidden="true">
                {dayName}
              </span>
              <span className="sr-only">
                {format(copy.parents.readingLogBar, {
                  day: dayName,
                  minutes: day.minutes,
                })}
              </span>
            </li>
          );
        })}
      </ul>
      {summary && (
        <div className="parents-log__summary" data-parents-summary>
          <h4 className="parents-log__summary-title">
            {copy.parents.summaryTitle}
          </h4>
          <p
            className="parents-log__summary-badges"
            data-parents-summary-badges
          >
            {format(copy.parents.summaryBadges, {
              earned: summary.badgesEarned,
              total: summary.badgeTotal,
            })}
          </p>
          <dl className="parents-log__stats">
            {(
              [
                [
                  'stories',
                  summary.stories === 1
                    ? copy.parents.statStoriesOne
                    : copy.parents.statStories,
                  summary.stories,
                ],
                [
                  'stars',
                  summary.stars === 1
                    ? copy.parents.statStarsOne
                    : copy.parents.statStars,
                  summary.stars,
                ],
                ['cards', copy.parents.statCards, summary.cards],
                ['drawings', copy.parents.statDrawings, summary.drawings],
                [
                  'days',
                  summary.days === 1
                    ? copy.parents.statDaysOne
                    : copy.parents.statDays,
                  summary.days,
                ],
              ] as const
            ).map(([key, label, value]) => (
              <div className="parents-log__stat" key={key} data-parents-stat={key}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
