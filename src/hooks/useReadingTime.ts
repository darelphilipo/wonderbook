import { useCallback, useEffect, useRef, useState } from 'react';
import { addReadingSeconds } from '../storage/readingLog';
import {
  loadScreenTime,
  overReadingLimit,
  recordScreenTime,
  type ScreenTimeLimit,
} from '../storage/screenTime';
import { saveLimitForAllReaders } from '../storage/profiles';

/** How often reading seconds are flushed to local storage. */
const TICK_MS = 10_000;

/**
 * A single timer step can never add more than 30 seconds, so changing the
 * device clock forward cannot wipe a whole daily limit in one jump.
 */
const MAX_STEP_SECONDS = 30;

export type ReadingTime = {
  limitMinutes: ScreenTimeLimit;
  usedSeconds: number;
  usedMinutes: number;
  limitSeconds: number;
  timeUp: boolean;
  overLimit: boolean;
  setLimitMinutes: (limit: ScreenTimeLimit) => void;
  forceTimeUp: () => boolean;
  dismissTimeUp: () => void;
  resetReadingTime: () => void;
};

/**
 * Counts minutes read while a story is open and enforces the grown-up's daily
 * screen-time limit. Both the log and the used-seconds total are saved locally
 * every few seconds and flushed when the story closes or the app hides.
 */
export function useReadingTime(reading: boolean): ReadingTime {
  const initialRef = useRef<ReturnType<typeof loadScreenTime> | null>(null);
  if (initialRef.current === null) initialRef.current = loadScreenTime();
  const initial = initialRef.current;

  const [limitMinutes, setLimitMinutesState] = useState<ScreenTimeLimit>(
    initial.limitMinutes,
  );
  const [usedSeconds, setUsedSeconds] = useState<number>(initial.usedSeconds);
  const [timeUp, setTimeUp] = useState(false);

  const usedRef = useRef(initial.usedSeconds);
  const limitRef = useRef(initial.limitMinutes);
  const lastTickRef = useRef<number | null>(null);

  /**
   * T-FIX40: re-read the saved total so a new local day starts at zero even
   * when the app stayed open all night (common on Android tablets). Without
   * this, yesterday's seconds kept the kid locked out the next morning.
   */
  const syncUsed = useCallback(() => {
    const stored = loadScreenTime();
    usedRef.current = stored.usedSeconds;
    setUsedSeconds(stored.usedSeconds);
    if (!overReadingLimit(stored.usedSeconds, limitRef.current)) {
      setTimeUp(false);
    }
    return stored;
  }, []);

  /**
   * Saves the seconds read since the last tick. `showTimeUp` stays off for the
   * bookkeeping flush taken as a story closes: that last step must never pop
   * the Time's Up card back open right after the kid dismissed it.
   */
  const flush = useCallback((now: number, showTimeUp = true) => {
    if (lastTickRef.current === null) return;
    const elapsedMs = now - lastTickRef.current;
    lastTickRef.current = now;
    if (elapsedMs <= 0) return;

    const seconds = Math.min(elapsedMs / 1000, MAX_STEP_SECONDS);
    if (seconds <= 0) return;

    const date = new Date(now);
    addReadingSeconds(seconds, undefined, date);
    const next = recordScreenTime(seconds, limitRef.current, date);
    usedRef.current = next.usedSeconds;
    setUsedSeconds(next.usedSeconds);
    if (showTimeUp && overReadingLimit(next.usedSeconds, limitRef.current)) {
      setTimeUp(true);
    }
  }, []);

  useEffect(() => {
    if (!reading) {
      if (lastTickRef.current !== null) {
        flush(Date.now(), false);
        lastTickRef.current = null;
      }
      return;
    }

    // A story can start on a brand new day, so read the saved total first.
    syncUsed();
    if (overReadingLimit(usedRef.current, limitRef.current)) {
      setTimeUp(true);
      return;
    }

    let timer: number | null = null;
    const startTimer = () => {
      if (timer === null) {
        timer = window.setInterval(() => flush(Date.now()), TICK_MS);
      }
    };
    const stopTimer = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    lastTickRef.current = Date.now();
    startTimer();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (lastTickRef.current !== null) flush(Date.now());
        // Clear the anchor and stop ticking while hidden so backgrounded
        // time never counts as reading minutes.
        lastTickRef.current = null;
        stopTimer();
      } else if (lastTickRef.current === null) {
        // Re-anchor on return without adding the hidden gap, and pick up a
        // fresh day's saved total first (T-FIX40).
        syncUsed();
        if (!overReadingLimit(usedRef.current, limitRef.current)) {
          lastTickRef.current = Date.now();
          startTimer();
        }
      }
    };
    const onPageHide = () => flush(Date.now());

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      stopTimer();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      if (lastTickRef.current !== null) {
        flush(Date.now(), false);
        lastTickRef.current = null;
      }
    };
  }, [reading, flush, syncUsed]);

  // T-FIX40: with no story open there is no reading timer listening, so an app
  // left open past midnight (or resumed the next morning) also re-reads the
  // saved day here. An active reading timer keeps its own live count.
  useEffect(() => {
    const syncOnReturn = () => {
      if (document.visibilityState === 'hidden') return;
      if (lastTickRef.current !== null) return;
      syncUsed();
    };
    document.addEventListener('visibilitychange', syncOnReturn);
    window.addEventListener('focus', syncOnReturn);
    return () => {
      document.removeEventListener('visibilitychange', syncOnReturn);
      window.removeEventListener('focus', syncOnReturn);
    };
  }, [syncUsed]);

  const setLimitMinutes = useCallback((nextLimit: ScreenTimeLimit) => {
    saveLimitForAllReaders(nextLimit);
    limitRef.current = nextLimit;
    setLimitMinutesState(nextLimit);
    // Extra time from Parents' Corner unlocks the Time's Up card right away.
    if (!overReadingLimit(usedRef.current, nextLimit)) setTimeUp(false);
  }, []);

  const forceTimeUp = useCallback(() => {
    // Re-read first: on a new day the kid is allowed to read again. Return
    // true only while still over the limit so the caller can carry on after
    // midnight (T-FIX50).
    syncUsed();
    if (overReadingLimit(usedRef.current, limitRef.current)) {
      setTimeUp(true);
      return true;
    }
    return false;
  }, [syncUsed]);

  const dismissTimeUp = useCallback(() => setTimeUp(false), []);

  const resetReadingTime = useCallback(() => {
    lastTickRef.current = null;
    usedRef.current = 0;
    limitRef.current = 0;
    setUsedSeconds(0);
    setLimitMinutesState(0);
    setTimeUp(false);
  }, []);

  return {
    limitMinutes,
    usedSeconds,
    usedMinutes: Math.floor(usedSeconds / 60),
    limitSeconds: limitMinutes * 60,
    timeUp,
    overLimit: overReadingLimit(usedSeconds, limitMinutes),
    setLimitMinutes,
    forceTimeUp,
    dismissTimeUp,
    resetReadingTime,
  };
}
