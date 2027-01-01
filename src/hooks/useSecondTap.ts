import { useMemo, useRef, type MouseEvent as ReactMouseEvent } from 'react';

const SECOND_TAP_MS = 400;
const SECOND_TAP_DISTANCE = 40;

/**
 * A button that swaps the page under the finger (Next, Play again) leaves the
 * second tap of a double tap on an answer that just came up. `mark` the button,
 * then `isSecondTap` tells an answer to ignore that tap. A tap anywhere else,
 * or from a keyboard, always counts.
 */
export function useSecondTap() {
  const lastRef = useRef<{ x: number; y: number; at: number } | null>(null);
  return useMemo(
    () => ({
      mark(event: ReactMouseEvent) {
        lastRef.current = {
          x: event.clientX,
          y: event.clientY,
          at: performance.now(),
        };
      },
      isSecondTap(event: ReactMouseEvent): boolean {
        const last = lastRef.current;
        return (
          event.detail !== 0 &&
          last !== null &&
          performance.now() - last.at < SECOND_TAP_MS &&
          Math.hypot(event.clientX - last.x, event.clientY - last.y) <
            SECOND_TAP_DISTANCE
        );
      },
    }),
    [],
  );
}
