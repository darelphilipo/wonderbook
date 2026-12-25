import { useCallback, useEffect, useRef } from 'react';
import {
  openOverlayCount,
  subscribeOverlayChange,
} from '../components/Modal';
import { flipBarTint } from './barTint';

/** Time between the two flips of one redraw. */
const REPAINT_GAP_MS = 220;

/** Quiet time after the last scroll or page length change. */
const SETTLE_MS = 160;

/**
 * T-FIX55 / T-FIX64: On some Android phones the fixed top bar and bottom tab
 * bar keep their elements but skip painting after a long page goes away. Flip
 * a tiny data attribute on every fixed bar so the browser paints it again
 * without remounting. This runs after a tab switch, when the app comes back to
 * the screen, when a lazy tab has really appeared, when an overlay closes, and
 * once things are still after any scroll (page or story) or any change in page
 * length, such as a list that loads late (seen blank in Sound Lab).
 *
 * One redraw is always a full pair of flips. A request that lands in the
 * middle never cuts the pair short; a fresh pair follows it.
 */
export function useBarRepaint(activeTab: string): {
  /** Ask the bars to repaint again, e.g. when a lazy tab has appeared. */
  requestRepaint: () => void;
} {
  const previousTab = useRef(activeTab);
  const previousOverlayCount = useRef(openOverlayCount());
  const runningRef = useRef(false);
  const againRef = useRef(false);
  const aliveRef = useRef(true);

  const runPair = useCallback(() => {
    runningRef.current = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        flipBarTint();
        window.setTimeout(() => {
          flipBarTint();
          runningRef.current = false;
          if (againRef.current && aliveRef.current) {
            againRef.current = false;
            runPair();
          }
        }, REPAINT_GAP_MS);
      });
    });
  }, []);

  const requestRepaint = useCallback(() => {
    if (runningRef.current) againRef.current = true;
    else runPair();
  }, [runPair]);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (previousTab.current === activeTab) return;
    previousTab.current = activeTab;
    requestRepaint();
  }, [activeTab, requestRepaint]);

  useEffect(() => {
    let settleTimer = 0;
    const repaintWhenStill = () => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(requestRepaint, SETTLE_MS);
    };
    // Capture also hears stories and sheets, which scroll in their own box.
    const scrollOptions = { capture: true, passive: true };
    document.addEventListener('scroll', repaintWhenStill, scrollOptions);

    let pageHeight = document.body.offsetHeight;
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            const next = document.body.offsetHeight;
            if (next === pageHeight) return;
            pageHeight = next;
            repaintWhenStill();
          });
    observer?.observe(document.body);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') return;
      requestRepaint();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const unsubscribeOverlay = subscribeOverlayChange(() => {
      const next = openOverlayCount();
      const closed = next < previousOverlayCount.current;
      previousOverlayCount.current = next;
      if (closed) requestRepaint();
    });

    return () => {
      window.clearTimeout(settleTimer);
      document.removeEventListener('scroll', repaintWhenStill, scrollOptions);
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      unsubscribeOverlay();
    };
  }, [requestRepaint]);

  return { requestRepaint };
}
