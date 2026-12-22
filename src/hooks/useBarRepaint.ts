import { useEffect, useRef, useState } from 'react';

export type BarRepaint = 'a' | 'b';

/** Delay for the second repaint flip after the short initial one. */
const REPAINT_DELAY_MS = 250;

/**
 * T-FIX55: On some Android phones the sticky top bar and bottom tab bar keep
 * their elements but skip painting after a long Explore page unmounts. Flip a
 * tiny data attribute on both bars after a tab switch and when the app comes
 * back to the screen, so the browser repaints them without remounting.
 */
export function useBarRepaint(activeTab: string): BarRepaint {
  const [repaint, setRepaint] = useState<BarRepaint>('a');
  const previousTab = useRef(activeTab);

  useEffect(() => {
    let firstFrame: number | null = null;
    let secondFrame: number | null = null;
    let timeout: number | null = null;
    let alive = true;

    const flip = () => {
      if (!alive) return;
      setRepaint((current) => (current === 'a' ? 'b' : 'a'));
    };

    const clearPending = () => {
      if (firstFrame !== null) cancelAnimationFrame(firstFrame);
      if (secondFrame !== null) cancelAnimationFrame(secondFrame);
      if (timeout !== null) window.clearTimeout(timeout);
      firstFrame = null;
      secondFrame = null;
      timeout = null;
    };

    const scheduleRepaint = () => {
      clearPending();
      firstFrame = requestAnimationFrame(() => {
        firstFrame = null;
        secondFrame = requestAnimationFrame(() => {
          secondFrame = null;
          flip();
        });
      });
      timeout = window.setTimeout(() => {
        timeout = null;
        flip();
      }, REPAINT_DELAY_MS);
    };

    if (previousTab.current !== activeTab) {
      previousTab.current = activeTab;
      scheduleRepaint();
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') return;
      scheduleRepaint();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      alive = false;
      clearPending();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [activeTab]);

  return repaint;
}
