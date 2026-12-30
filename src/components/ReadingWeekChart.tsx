import { copy, format } from '../i18n';
import type { ReadingLogDay } from '../storage/readingLog';

type ReadingWeekChartProps = {
  days: ReadingLogDay[];
  title?: string;
  titleId?: string;
};

/** Seven-day reading minutes chart, shared by the top of Parents' Corner
 * and the Daily Reading Log section. */
export function ReadingWeekChart({
  days,
  title,
  titleId = 'parents-week-title',
}: ReadingWeekChartProps) {
  const maxMinutes = Math.max(1, ...days.map((day) => day.minutes));
  const totalMinutes = days.reduce((sum, day) => sum + day.minutes, 0);

  const bars = (
    <ul className="parents-week__bars">
      {days.map((day) => {
        const dayName = copy.parents.readingLogDays[day.dayIndex];
        const height =
          day.minutes > 0
            ? Math.max(8, Math.round((day.minutes / maxMinutes) * 100))
            : 4;
        return (
          <li
            key={day.dateKey}
            className="parents-week__day"
            data-log-bar={day.dateKey}
            data-minutes={day.minutes}
          >
            <span className="parents-week__count" aria-hidden="true">
              {day.minutes}
            </span>
            <span className="parents-week__bar-area" aria-hidden="true">
              <span
                className="parents-week__bar"
                style={{ height: `${height}%` }}
              />
            </span>
            <span className="parents-week__label" aria-hidden="true">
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
  );

  if (!title) return <div className="parents-week">{bars}</div>;

  return (
    <section
      className="parents-week"
      data-parents-week
      aria-labelledby={titleId}
    >
      <div className="parents-week__head">
        <h3 className="parents-week__title" id={titleId}>
          {title}
        </h3>
        <span className="parents-week__total" data-parents-week-total>
          {format(copy.parents.weekMinutesTotal, { minutes: totalMinutes })}
        </span>
      </div>
      {bars}
    </section>
  );
}
