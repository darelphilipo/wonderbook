import { useEffect, useRef } from 'react';

const OVERLAY_KEY = 'wonderbookOverlay';

/**
 * Wires an overlay into browser/Android Back navigation.
 *
 * Opening pushes one history entry tagged with a unique overlay id, so a Back
 * press (hardware or browser) fires `popstate` and closes the overlay instead
 * of leaving the app. Closing through UI removes the pushed entry so history
 * stays balanced. Every modal, lightbox or sub-view must use this hook.
 */
export function useOverlayHistory(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const entryIdRef = useRef('');

  useEffect(() => {
    if (!isOpen) return;

    const entryId = `${OVERLAY_KEY}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    entryIdRef.current = entryId;

    const { history } = window;
    history.pushState({ [OVERLAY_KEY]: entryId }, '');

    const handlePopState = () => {
      // Browser/Android Back landed on the entry we pushed: dismiss the overlay.
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      const state = history.state as Record<string, unknown> | null;
      // Closed from UI (not via Back): drop the entry we pushed.
      if (state && state[OVERLAY_KEY] === entryIdRef.current) {
        history.back();
      }
    };
  }, [isOpen]);
}
