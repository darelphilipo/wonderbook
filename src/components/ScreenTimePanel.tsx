import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  SCREEN_TIME_LIMITS,
  type ScreenTimeLimit,
} from '../storage/screenTime';

/** Daily screen-time limit choices for Parents' Corner (T-ARCH3c). */
export function ScreenTimePanel({
  screenLimit,
  usedSeconds,
  onScreenLimitChange,
}: {
  screenLimit: ScreenTimeLimit;
  usedSeconds: number;
  onScreenLimitChange: (limit: ScreenTimeLimit) => void;
}) {
  const remainingMinutes =
    screenLimit > 0
      ? Math.max(0, Math.ceil((screenLimit * 60 - usedSeconds) / 60))
      : 0;

  return (
    <section
      className="parents-timer"
      data-parents-timer
      aria-labelledby="parents-timer-title"
    >
      <h3 className="parents-timer__title" id="parents-timer-title">
        {copy.parents.screenTimeTitle}
      </h3>
      <p className="parents-timer__body">{copy.parents.screenTimeBody}</p>
      <div
        className="parents-switch parents-timer__options"
        role="group"
        aria-label={copy.parents.screenTimeTitle}
      >
        {SCREEN_TIME_LIMITS.map((limit) => (
          <button
            key={limit}
            type="button"
            className="wb-btn wb-btn--ghost parents-timer__option"
            data-parents-limit={limit}
            data-selected={screenLimit === limit}
            aria-pressed={screenLimit === limit}
            onClick={() => {
              playSound('tap');
              void hapticTap();
              onScreenLimitChange(limit);
            }}
          >
            {limit === 0
              ? copy.parents.screenTimeOff
              : format(copy.parents.screenTimeMinutes, {
                  minutes: limit,
                })}
          </button>
        ))}
      </div>
      <p
        className="parents-timer__status"
        data-parents-timer-status
        aria-live="polite"
      >
        {screenLimit === 0
          ? copy.parents.screenTimeOffNote
          : format(copy.parents.screenTimeRemaining, {
              minutes: remainingMinutes,
            })}
      </p>
    </section>
  );
}
