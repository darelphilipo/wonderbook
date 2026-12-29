import { useEffect } from 'react';

/**
 * Turning the tablet changes the layout width, and Chrome may scroll the page
 * to keep part of the top banner in the same spot. Keep the kid's numeric
 * place instead (T-NEW21c).
 */
export function useKeepScrollOnResize(): void {
  useEffect(() => {
    let width = window.innerWidth;
    let place = window.scrollY;

    const onScroll = () => {
      // Ignore the browser's own jump while the width is changing.
      if (window.innerWidth === width) place = window.scrollY;
    };
    const onResize = () => {
      const changed = window.innerWidth !== width;
      width = window.innerWidth;
      if (!changed) return;
      window.scrollTo(0, place);
      window.requestAnimationFrame(() => window.scrollTo(0, place));
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, []);
}
