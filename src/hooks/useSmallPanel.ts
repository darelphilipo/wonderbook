import { useEffect, type RefObject } from 'react';
import { useOverlayHistory } from './useOverlayHistory';

/**
 * One rule for every small panel that opens beside its button (`Aa`, the
 * brush sizes). Back closes only the panel. A tap outside `boxRef` only closes
 * it too, and never also presses the button under the finger.
 */
export function useSmallPanel(
  open: boolean,
  boxRef: RefObject<HTMLElement | null>,
  close: () => void,
  closeFromBack: () => void = close,
): void {
  useOverlayHistory(open, closeFromBack);

  useEffect(() => {
    if (!open) return;
    const isOutside = (event: Event) =>
      event.target instanceof Node && !boxRef.current?.contains(event.target);
    const onClick = (event: MouseEvent) => {
      if (!isOutside(event)) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    // The browser cancels the touch when the finger starts to scroll.
    const onScrollStart = (event: PointerEvent) => {
      if (isOutside(event)) close();
    };
    // A line on the drawing paper is not a tap: it is drawn, and the panel goes.
    const onDraw = (event: PointerEvent) => {
      if (event.target instanceof HTMLCanvasElement) close();
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('pointercancel', onScrollStart);
    document.addEventListener('pointerdown', onDraw);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointercancel', onScrollStart);
      document.removeEventListener('pointerdown', onDraw);
    };
  }, [open, boxRef, close]);
}
