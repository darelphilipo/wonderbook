import { useCallback, useEffect, useRef, useState } from 'react';

/** T-POLISH13: how long the "Saved to My saves" note stays near the canvas. */
const SAVED_NOTICE_MS = 6000;

/**
 * T9c-4b-1: the "Saved to My saves" note and its timer. T-FIX59 keeps the note
 * paused while a celebration card is open and starts its full time again once
 * the card closes.
 */
export function useSavedNotice(celebrationOpen: boolean) {
  const [savedNotice, setSavedNotice] = useState(false);
  const savedNoticeTimerRef = useRef<number | null>(null);
  const savedNoticePendingRef = useRef(false);
  const celebrationOpenRef = useRef(celebrationOpen);

  /** Hide the "Saved to My saves" note and drop its timer. */
  const clearSavedNotice = useCallback(() => {
    savedNoticePendingRef.current = false;
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
      savedNoticeTimerRef.current = null;
    }
    setSavedNotice(false);
  }, []);

  /** Start the full 6 seconds again for the saved note. */
  const armSavedNoticeTimer = useCallback(() => {
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
    }
    savedNoticeTimerRef.current = window.setTimeout(() => {
      savedNoticeTimerRef.current = null;
      savedNoticePendingRef.current = false;
      setSavedNotice(false);
    }, SAVED_NOTICE_MS);
  }, []);

  /** T-POLISH13: tell the kid where the drawing went, then let it fade away. */
  const showSavedNotice = useCallback(() => {
    savedNoticePendingRef.current = true;
    // T-FIX59: the First Drawing card takes the same phone spot, so the saved
    // note waits and then gets its full 6 seconds after the card closes.
    if (celebrationOpenRef.current) {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
      setSavedNotice(false);
      return;
    }
    setSavedNotice(true);
    armSavedNoticeTimer();
  }, [armSavedNoticeTimer]);

  // T-FIX59: pause the saved note while a celebration card is open and start
  // its full time again once the card closes.
  useEffect(() => {
    celebrationOpenRef.current = celebrationOpen;
    if (celebrationOpen) {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
      setSavedNotice(false);
      return;
    }
    if (savedNoticePendingRef.current) {
      setSavedNotice(true);
      armSavedNoticeTimer();
    }
  }, [celebrationOpen, armSavedNoticeTimer]);

  useEffect(
    () => () => {
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
        savedNoticeTimerRef.current = null;
      }
    },
    [],
  );

  return { savedNotice, showSavedNotice, clearSavedNotice };
}
