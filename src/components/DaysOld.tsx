import { useMemo, useState } from 'react';
import { ArrowLeft, Minus, Plus } from '@phosphor-icons/react';
import {
  birthdayInfo,
  daysInMonth,
  type BirthDate,
} from '../content/daysOld';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';

type Unit = 'month' | 'day' | 'year';

const MIN_AGE_YEARS = 100;

/**
 * T17: offline "How Many Days Old Am I?" mini-activity. Three 56px steppers
 * pick month, day and year; the answer uses local calendar math and the screen
 * keeps nothing on device. Closing or pressing Back clears the picked date.
 */
export function DaysOld({ onClose }: { onClose: () => void }) {
  const [today] = useState(() => new Date());
  const currentYear = today.getFullYear();
  const minYear = currentYear - MIN_AGE_YEARS;
  const maxYear = currentYear;

  const [birth, setBirth] = useState<BirthDate>(() => ({
    year: Math.max(minYear, currentYear - 8),
    month: 1,
    day: 1,
  }));

  const info = useMemo(() => birthdayInfo(birth, today), [birth, today]);
  const maxDay = daysInMonth(birth.year, birth.month);
  const months = copy.daysOld.months;
  const monthName = months[birth.month - 1] ?? String(birth.month);

  const step = (unit: Unit, delta: number) => {
    playSound('tap');
    void hapticTap();
    setBirth((prev) => {
      if (unit === 'month') {
        const month = ((prev.month - 1 + delta + 12) % 12) + 1;
        return {
          ...prev,
          month,
          day: Math.min(prev.day, daysInMonth(prev.year, month)),
        };
      }
      if (unit === 'day') {
        const limit = daysInMonth(prev.year, prev.month);
        const day = Math.min(limit, Math.max(1, prev.day + delta));
        return { ...prev, day };
      }
      const year = Math.min(maxYear, Math.max(minYear, prev.year + delta));
      return {
        ...prev,
        year,
        day: Math.min(prev.day, daysInMonth(year, prev.month)),
      };
    });
  };

  const nextText =
    info.status === 'ok'
      ? info.isBirthdayToday
        ? copy.daysOld.birthdayToday
        : info.nextBirthdayIn === 1
          ? copy.daysOld.nextBirthdayOne
          : format(copy.daysOld.nextBirthday, { days: info.nextBirthdayIn })
      : '';

  const close = () => {
    playSound('tap');
    onClose();
  };

  return (
    <Modal
      variant="fullscreen"
      labelledBy="days-old-title"
      onClose={onClose}
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-days-old-back
            onClick={close}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.readerBack}</span>
          </button>
        </div>
      }
    >
      <div className="days-old" data-days-old>
        <p className="overlay__eyebrow days-old__eyebrow">
          {copy.daysOld.eyebrow}
        </p>
        <h2 className="overlay__title days-old__title" id="days-old-title">
          {copy.daysOld.title}
        </h2>
        <p className="days-old__subtitle">{copy.daysOld.subtitle}</p>

        <div
          className="days-old__picker"
          role="group"
          aria-label={copy.daysOld.pickerLabel}
        >
          <div className="days-old__unit" data-days-unit="month">
            <p className="days-old__unit-label">{copy.daysOld.month}</p>
            <button
              type="button"
              className="wb-btn wb-btn--ghost days-old__step"
              data-days-step="month-before"
              aria-label={copy.daysOld.monthBefore}
              onClick={() => step('month', -1)}
            >
              <Minus weight="bold" aria-hidden="true" focusable="false" />
            </button>
            <p
              className="days-old__value days-old__value--month"
              data-days-value="month"
              aria-live="polite"
            >
              {monthName}
            </p>
            <button
              type="button"
              className="wb-btn wb-btn--ghost days-old__step"
              data-days-step="month-after"
              aria-label={copy.daysOld.monthAfter}
              onClick={() => step('month', 1)}
            >
              <Plus weight="bold" aria-hidden="true" focusable="false" />
            </button>
          </div>

          <div className="days-old__unit" data-days-unit="day">
            <p className="days-old__unit-label">{copy.daysOld.day}</p>
            <button
              type="button"
              className="wb-btn wb-btn--ghost days-old__step"
              data-days-step="day-before"
              aria-label={copy.daysOld.dayBefore}
              disabled={birth.day <= 1}
              onClick={() => step('day', -1)}
            >
              <Minus weight="bold" aria-hidden="true" focusable="false" />
            </button>
            <p
              className="days-old__value"
              data-days-value="day"
              aria-live="polite"
            >
              {birth.day}
            </p>
            <button
              type="button"
              className="wb-btn wb-btn--ghost days-old__step"
              data-days-step="day-after"
              aria-label={copy.daysOld.dayAfter}
              disabled={birth.day >= maxDay}
              onClick={() => step('day', 1)}
            >
              <Plus weight="bold" aria-hidden="true" focusable="false" />
            </button>
          </div>

          <div className="days-old__unit" data-days-unit="year">
            <p className="days-old__unit-label">{copy.daysOld.year}</p>
            <button
              type="button"
              className="wb-btn wb-btn--ghost days-old__step"
              data-days-step="year-before"
              aria-label={copy.daysOld.yearBefore}
              disabled={birth.year <= minYear}
              onClick={() => step('year', -1)}
            >
              <Minus weight="bold" aria-hidden="true" focusable="false" />
            </button>
            <p
              className="days-old__value"
              data-days-value="year"
              aria-live="polite"
            >
              {birth.year}
            </p>
            <button
              type="button"
              className="wb-btn wb-btn--ghost days-old__step"
              data-days-step="year-after"
              aria-label={copy.daysOld.yearAfter}
              disabled={birth.year >= maxYear}
              onClick={() => step('year', 1)}
            >
              <Plus weight="bold" aria-hidden="true" focusable="false" />
            </button>
          </div>
        </div>

        {info.status === 'future' ? (
          <p
            className="days-old__future"
            data-days-old-future
            role="status"
          >
            {copy.daysOld.future}
          </p>
        ) : (
          <>
            <section
              className="days-old__result"
              data-days-old-result
              aria-live="polite"
            >
              <p className="days-old__result-label">
                {copy.daysOld.resultLabel}
              </p>
              <p className="days-old__days">
                <span
                  className="days-old__count"
                  data-days-old-count={info.daysOld}
                >
                  {info.daysOld.toLocaleString('en-US')}
                </span>
                <span className="days-old__days-unit">
                  {info.daysOld === 1
                    ? copy.daysOld.daysUnitOne
                    : copy.daysOld.daysUnit}
                </span>
              </p>
              <p
                className="days-old__next"
                data-days-old-next={
                  info.isBirthdayToday ? 'today' : String(info.nextBirthdayIn)
                }
              >
                {nextText}
              </p>
            </section>

            <section className="days-old__fact" data-days-old-fact>
              <p className="days-old__fact-label">
                {copy.daysOld.factLabel}
              </p>
              <p className="days-old__fact-text" data-days-old-fact-text>
                {info.fact}
              </p>
            </section>
          </>
        )}

        <p className="days-old__note">{copy.daysOld.privacyNote}</p>

        <button
          type="button"
          className="btn-primary wb-btn wb-btn--gold days-old__close"
          data-days-old-close
          onClick={close}
        >
          {copy.daysOld.close}
        </button>
      </div>
    </Modal>
  );
}
