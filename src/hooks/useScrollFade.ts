import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

export type ScrollFadeRefs<T extends HTMLElement> = {
  wrapRef: RefObject<HTMLDivElement | null>;
  rowRef: RefObject<T | null>;
};

/**
 * T-POLISH20b: shared edge fade for a sideways-scrolling phone row (shelf
 * chips and Picked for you). The fade only appears at an edge that still has
 * more cards past it, never at the start or the end. Tablets do not scroll
 * these rows, so both flags stay off.
 */
export function useScrollFade<T extends HTMLElement>(
  active: boolean,
  deps: readonly unknown[] = [],
): ScrollFadeRefs<T> {
  const wrapRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<T>(null);
  // Turning a tablet can draw the row again as a new element, so the fade
  // follows the row that is on the page now, not the first one.
  const [shownRow, setShownRow] = useState<T | null>(null);

  useLayoutEffect(() => {
    setShownRow(rowRef.current);
  });

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const row = rowRef.current;
    if (!wrap || !row) return;
    if (!active) {
      wrap.dataset.fadeLeft = 'false';
      wrap.dataset.fadeRight = 'false';
      return;
    }
    const update = () => {
      const max = row.scrollWidth - row.clientWidth;
      // Scroll snapping parks the start at 2px, so ignore a tiny offset.
      wrap.dataset.fadeLeft = row.scrollLeft > 4 ? 'true' : 'false';
      wrap.dataset.fadeRight =
        max > 4 && row.scrollLeft < max - 4 ? 'true' : 'false';
    };
    update();
    row.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(row);
    window.addEventListener('resize', update);
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) update();
    });
    return () => {
      cancelled = true;
      row.removeEventListener('scroll', update);
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
    // The caller lists what can change the row's overflow width or content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, shownRow, ...deps]);

  return { wrapRef, rowRef };
}

/**
 * T-INK4: scroll just one item inside a sideways row fully into view. Only
 * the row moves; the page scroll place never changes.
 */
export function scrollRowItemIntoView(
  row: HTMLElement,
  item: HTMLElement,
  pad = 4,
): void {
  const rowBox = row.getBoundingClientRect();
  const itemBox = item.getBoundingClientRect();
  let next = row.scrollLeft;
  if (itemBox.left < rowBox.left + pad) {
    next -= rowBox.left + pad - itemBox.left;
  } else if (itemBox.right > rowBox.right - pad) {
    next += itemBox.right - (rowBox.right - pad);
  }
  next = Math.min(
    Math.max(0, next),
    Math.max(0, row.scrollWidth - row.clientWidth),
  );
  if (Math.abs(next - row.scrollLeft) >= 1) row.scrollLeft = next;
}
