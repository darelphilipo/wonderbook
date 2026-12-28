import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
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
/** T-FIX54c: hold starts with one repeat, then speeds up on each step. */
const HOLD_START_MS = 350;
const HOLD_ACCEL = 0.78;
const HOLD_MIN_MS = 70;

function nextBirth(
  prev: BirthDate,
  unit: Unit,
  delta: number,
  minYear: number,
  maxYear: number,
): BirthDate {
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
    return { ...prev, day: Math.min(limit, Math.max(1, prev.day + delta)) };
  }
  const year = Math.min(maxYear, Math.max(minYear, prev.year + delta));
  return {
    ...prev,
    year,
    day: Math.min(prev.day, daysInMonth(year, prev.month)),
  };
}

function atEdge(
  next: BirthDate,
  unit: Unit,
  delta: number,
  minYear: number,
  maxYear: number,
): boolean {
  if (unit === 'day') {
    return delta > 0
      ? next.day >= daysInMonth(next.year, next.month)
      : next.day <= 1;
  }
  if (unit === 'year') {
    return delta > 0 ? next.year >= maxYear : next.year <= minYear;
  }
  return false;
}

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
  const birthRef = useRef(birth);
  const holdRef = useRef<{ timer: number | null; pointerId: number | null }>({
    timer: null,
    pointerId: null,
  });

  const info = useMemo(() => birthdayInfo(birth, today), [birth, today]);
  const maxDay = daysInMonth(birth.year, birth.month);
  const months = copy.daysOld.months;
  const monthName = months[birth.month - 1] ?? String(birth.month);

  const stopHold = useCallback(() => {
    const hold = holdRef.current;
    if (hold.timer !== null) {
      window.clearTimeout(hold.timer);
      hold.timer = null;
    }
    hold.pointerId = null;
  }, []);

  useEffect(() => stopHold, [stopHold]);

  // Returns true while a held button may keep stepping.
  const applyStep = (unit: Unit, delta: number, feel = true): boolean => {
    const prev = birthRef.current;
    const next = nextBirth(prev, unit, delta, minYear, maxYear);
    if (
      next.year === prev.year &&
      next.month === prev.month &&
      next.day === prev.day
    ) {
      return false;
    }
    if (feel) {
      playSound('tap');
      void hapticTap();
    }
    birthRef.current = next;
    setBirth(next);
    return !atEdge(next, unit, delta, minYear, maxYear);
  };

  const startHold =
    (unit: Unit, delta: number) =>
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      stopHold();
      const hold = holdRef.current;
      hold.pointerId = event.pointerId;
      let keepGoing = applyStep(unit, delta);
      if (!keepGoing) {
        stopHold();
        return;
      }
      const schedule = (delay: number) => {
        hold.timer = window.setTimeout(() => {
          hold.timer = null;
          if (hold.pointerId === null) return;
          keepGoing = applyStep(unit, delta, false);
          if (!keepGoing) {
            stopHold();
            return;
          }
          schedule(Math.max(HOLD_MIN_MS, Math.round(delay * HOLD_ACCEL)));
        }, delay);
      };
      schedule(HOLD_START_MS);
    };

  const moveHold = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const hold = holdRef.current;
    if (hold.pointerId === null || event.pointerId !== hold.pointerId) return;
    const box = event.currentTarget.getBoundingClientRect();
    const outside =
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom;
    if (outside) stopHold();
  };

  const stepProps = (unit: Unit, delta: number) => ({
    onPointerDown: startHold(unit, delta),
    onPointerUp: stopHold,
    onPointerCancel: stopHold,
    onPointerLeave: stopHold,
    onPointerMove: moveHold,
    onContextMenu: (event: ReactMouseEvent) => event.preventDefault(),
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
      // Pointer taps already step on pointer down; keyboard/AT clicks step here.
      if (event.detail === 0) applyStep(unit, delta);
    },
  });

  const nextText =
    info.status === 'ok'
      ? info.isBirthdayToday
        ? copy.daysOld.birthdayToday
        : info.nextBirthdayIn === 1
          ? copy.daysOld.nextBirthdayOne
          : format(copy.daysOld.nextBirthday, { days: info.nextBirthdayIn })
      : '';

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
            onClick={goBack}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.daysOld.close}</span>
          </button>
        </div>
      }
    >
      <div className="days-old" data-days-old>
        <h2 className="overlay__title days-old__title" id="days-old-title">
          {copy.daysOld.title}
        </h2>
        <p className="days-old__subtitle">{copy.daysOld.subtitle}</p>
        <p className="days-old__hold-hint" data-days-old-hold-hint>
          {copy.daysOld.holdHint}
        </p>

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
              data-days-step="month-after"
              aria-label={copy.daysOld.monthAfter}
              {...stepProps('month', 1)}
            >
              <Plus weight="bold" aria-hidden="true" focusable="false" />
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
              data-days-step="month-before"
              aria-label={copy.daysOld.monthBefore}
              {...stepProps('month', -1)}
            >
              <Minus weight="bold" aria-hidden="true" focusable="false" />
            </button>
          </div>

          <div className="days-old__unit" data-days-unit="day">
            <p className="days-old__unit-label">{copy.daysOld.day}</p>
            <button
              type="button"
              className="wb-btn wb-btn--ghost days-old__step"
              data-days-step="day-after"
              aria-label={copy.daysOld.dayAfter}
              disabled={birth.day >= maxDay}
              {...stepProps('day', 1)}
            >
              <Plus weight="bold" aria-hidden="true" focusable="false" />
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
              data-days-step="day-before"
              aria-label={copy.daysOld.dayBefore}
              disabled={birth.day <= 1}
              {...stepProps('day', -1)}
            >
              <Minus weight="bold" aria-hidden="true" focusable="false" />
            </button>
          </div>

          <div className="days-old__unit" data-days-unit="year">
            <p className="days-old__unit-label">{copy.daysOld.year}</p>
            <button
              type="button"
              className="wb-btn wb-btn--ghost days-old__step"
              data-days-step="year-after"
              aria-label={copy.daysOld.yearAfter}
              disabled={birth.year >= maxYear}
              {...stepProps('year', 1)}
            >
              <Plus weight="bold" aria-hidden="true" focusable="false" />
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
              data-days-step="year-before"
              aria-label={copy.daysOld.yearBefore}
              disabled={birth.year <= minYear}
              {...stepProps('year', -1)}
            >
              <Minus weight="bold" aria-hidden="true" focusable="false" />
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
              <p
                className="days-old__days"
                data-days-old-result-line
                data-days-old-count={info.daysOld}
              >
                {info.daysOld === 1
                  ? copy.daysOld.resultOne
                  : format(copy.daysOld.result, {
                      days: info.daysOld.toLocaleString('en-US'),
                    })}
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
      </div>
    </Modal>
  );
}
