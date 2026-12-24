import { useCallback, useEffect, useRef, useState } from 'react';
import {
  openOverlayCount,
  subscribeOverlayChange,
} from '../components/Modal';

export type BarRepaint = 'a' | 'b';

/** Delay for the second repaint flip after the short initial one. */
const REPAINT_DELAY_MS = 250;

type RepaintControl = {
  repaint: BarRepaint;
  /** Ask the bars to repaint again, e.g. when a lazy tab has appeared. */
  requestRepaint: () => void;
};

/**
 * T-FIX55 / T-FIX64: On some Android phones the fixed top bar and bottom tab
 * bar keep their elements but skip painting after a long page goes away. Flip
 * a tiny data attribute on both bars after a tab switch, when the app comes
 * back to the screen, when a lazy tab has really appeared, and when a story or
 * full-screen page closes, so the browser repaints them without remounting.
 */
export function useBarRepaint(activeTab: string): RepaintControl {
  const [repaint, setRepaint] = useState<BarRepaint>('a');
  const previousTab = useRef(activeTab);
  const previousOverlayCount = useRef(openOverlayCount());
  const aliveRef = useRef(true);
  const firstFrameRef = useRef<number | null>(null);
  const secondFrameRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const pendingRef = useRef(false);

  const clearPending = useCallback(() => {
    if (firstFrameRef.current !== null) {
      cancelAnimationFrame(firstFrameRef.current);
    }
    if (secondFrameRef.current !== null) {
      cancelAnimationFrame(secondFrameRef.current);
    }
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }
    firstFrameRef.current = null;
    secondFrameRef.current = null;
    timeoutRef.current = null;
  }, []);

  const flip = useCallback(() => {
    if (!aliveRef.current) return;
    setRepaint((current) => (current === 'a' ? 'b' : 'a'));
  }, []);

  const scheduleRepaint = useCallback(
    (coalesce: boolean) => {
      if (!aliveRef.current) return;
      // A lazy tab that appears during the first pair joins that pair; a tab
      // whose file arrives later gets its own fresh pair after it appears.
      if (coalesce && pendingRef.current) return;
      clearPending();
      pendingRef.current = true;
      firstFrameRef.current = requestAnimationFrame(() => {
        firstFrameRef.current = null;
        secondFrameRef.current = requestAnimationFrame(() => {
          secondFrameRef.current = null;
          flip();
        });
      });
      timeoutRef.current = window.setTimeout(() => {
        timeoutRef.current = null;
        pendingRef.current = false;
        flip();
      }, REPAINT_DELAY_MS);
    },
    [clearPending, flip],
  );

  const requestRepaint = useCallback(() => {
    scheduleRepaint(true);
  }, [scheduleRepaint]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      clearPending();
    };
  }, [clearPending]);

  useEffect(() => {
    if (previousTab.current === activeTab) return;
    previousTab.current = activeTab;
    scheduleRepaint(false);
  }, [activeTab, scheduleRepaint]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') return;
      scheduleRepaint(false);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const unsubscribeOverlay = subscribeOverlayChange(() => {
      const next = openOverlayCount();
      const closed = next < previousOverlayCount.current;
      previousOverlayCount.current = next;
      if (closed) scheduleRepaint(false);
    });

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubscribeOverlay();
    };
  }, [scheduleRepaint]);

  return { repaint, requestRepaint };
}
