import { useEffect, useLayoutEffect, useRef } from 'react';

const OVERLAY_KEY = 'wonderbookOverlay';
const EXIT_GUARD_KEY = 'wonderbookExitGuard';

/** How long a second root Back press still counts as the same double tap. */
const EXIT_HINT_MS = 2000;

/**
 * Module-level overlay bookkeeping shared by every overlay and the root guard.
 * Keeping it outside React avoids stale closures when two hooks react to the
 * same `popstate` event in the same tick. The stack is ordered oldest-to-newest
 * so nested overlays close one level per Back press.
 */
let overlayStack: string[] = [];
let exitGuardMounted = false;
let exitGuardEntryId = '';
/**
 * True while we walk history back over entries pushed by closed overlays.
 * Rather than trusting a counter to stay balanced, every programmatic pop
 * reconciles the top of history with the live overlay stack.
 */
let syncingHistory = false;
/** True for the duration of a `popstate` event caused by our own trim. */
let programmaticPopEvent = false;

function makeEntryId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function currentState(): Record<string, unknown> | null {
  return window.history.state as Record<string, unknown> | null;
}

function overlayEntryId(state: Record<string, unknown> | null): string | null {
  const id = state?.[OVERLAY_KEY];
  return typeof id === 'string' ? id : null;
}

function guardEntryId(state: Record<string, unknown> | null): string | null {
  const id = state?.[EXIT_GUARD_KEY];
  return typeof id === 'string' ? id : null;
}

function isStaleOverlayEntry(state: Record<string, unknown> | null): boolean {
  const id = overlayEntryId(state);
  return id !== null && !overlayStack.includes(id);
}

function pushOverlayEntry(id: string): void {
  window.history.pushState({ [OVERLAY_KEY]: id }, '');
}

function ensureGuardEntry(): void {
  if (!exitGuardMounted || !exitGuardEntryId) return;
  if (guardEntryId(currentState()) === exitGuardEntryId) return;
  window.history.pushState({ [EXIT_GUARD_KEY]: exitGuardEntryId }, '');
}

/**
 * Brings the browser history back in line after one of our own Back steps.
 *
 * Rapidly closing and reopening an overlay can leave a pending `history.back`
 * landing below the new overlay (or even truncating its freshly pushed entry).
 * We step back over stale closed-overlay entries, and otherwise rebuild only
 * the live overlay entries (plus the root guard) above where we landed.
 */
function reconcileHistoryAfterTrim(): void {
  const state = currentState();

  if (isStaleOverlayEntry(state)) {
    window.history.back();
    return;
  }

  const topId = overlayStack[overlayStack.length - 1];
  if (topId) {
    const currentOverlay = overlayEntryId(state);
    if (currentOverlay === topId) {
      syncingHistory = false;
      return;
    }

    const currentIndex =
      currentOverlay === null ? -1 : overlayStack.indexOf(currentOverlay);
    if (currentIndex === -1) {
      ensureGuardEntry();
      for (const id of overlayStack) pushOverlayEntry(id);
    } else {
      for (let i = currentIndex + 1; i < overlayStack.length; i += 1) {
        pushOverlayEntry(overlayStack[i]);
      }
    }
    syncingHistory = false;
    return;
  }

  // No overlays left: keep the exit guard on top so a later Back still only
  // asks once instead of dropping a kid out of the app.
  ensureGuardEntry();
  syncingHistory = false;
}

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

  // Layout effects push and trim before paint, so a quick Back press right
  // after opening (or hopping between stories) sees the history entry.
  useLayoutEffect(() => {
    if (!isOpen) return;

    const entryId = makeEntryId(OVERLAY_KEY);
    entryIdRef.current = entryId;
    overlayStack.push(entryId);

    pushOverlayEntry(entryId);

    const handlePopState = () => {
      // Our own history trim can land below this overlay (for instance when a
      // new one opened while the programmatic Back was still in flight). Only
      // a real kid/grown-up Back press may dismiss an open overlay.
      if (programmaticPopEvent || syncingHistory) return;
      const state = currentState();
      // A programmatic Back from a child overlay landed on this overlay's own
      // history entry, so this overlay must stay open.
      if (overlayEntryId(state) === entryId) return;
      // Only the topmost overlay reacts to a single Back press.
      if (overlayStack[overlayStack.length - 1] !== entryId) return;
      // Browser/Android Back moved off the entry we pushed: dismiss this overlay.
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      overlayStack = overlayStack.filter((id) => id !== entryId);
      const state = currentState();
      // Closed from UI (not via Back): drop the entry we pushed. One trim is
      // enough even for overlapping close/open calls; reconciliation repairs
      // any entries that landed out of order once the traversal completes.
      if (overlayEntryId(state) === entryId && !syncingHistory) {
        syncingHistory = true;
        window.history.back();
      }
    };
  }, [isOpen]);
}

export type BackExitHandlers = {
  /** First root Back press: stay in the app and show a short hint. */
  onFirstBack: () => void;
  /** Second root Back press inside the window: let the app leave. */
  onExit: () => void;
};

/**
 * Double-tap-to-exit guard for the app root (T2).
 *
 * With no overlay open, Android/Browser Back would leave WonderBook. This hook
 * keeps one guard history entry so the first Back press only shows a hint, and
 * a second press within `EXIT_HINT_MS` is allowed through (on Android it asks
 * the native shell to exit). It reuses an existing guard entry after a reload
 * so cold starts never stack duplicates, and it ignores Back presses that
 * close an overlay.
 */
export function useBackExitGuard(
  enabled: boolean,
  handlers: BackExitHandlers,
): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const lastBackAtRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const { history } = window;
    const existing = currentState();
    const reusedId = guardEntryId(existing) ?? '';
    const entryId = reusedId || makeEntryId(EXIT_GUARD_KEY);

    if (!reusedId) {
      history.pushState({ [EXIT_GUARD_KEY]: entryId }, '');
    }

    exitGuardMounted = true;
    exitGuardEntryId = entryId;

    const handlePopState = () => {
      if (syncingHistory) {
        // This pop belongs to our own overlay-close trim: never show the exit
        // hint for it, and let the reconciler restore the right top entry.
        programmaticPopEvent = true;
        queueMicrotask(() => {
          programmaticPopEvent = false;
        });
        reconcileHistoryAfterTrim();
        return;
      }

      const state = currentState();
      // Landed on a guard entry: an overlay just closed, so stay quiet.
      if (guardEntryId(state) !== null) return;
      // An overlay is still open and owns this Back press.
      if (overlayStack.length > 0) return;

      const now = Date.now();
      const isSecondTap = now - lastBackAtRef.current <= EXIT_HINT_MS;
      lastBackAtRef.current = isSecondTap ? 0 : now;

      if (!isSecondTap) {
        // Hold the app open and re-arm the guard for the next press.
        history.pushState({ [EXIT_GUARD_KEY]: entryId }, '');
        handlersRef.current.onFirstBack();
        return;
      }

      handlersRef.current.onExit();
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      exitGuardMounted = false;
      exitGuardEntryId = '';
      syncingHistory = false;
      const state = currentState();
      // Only our own guard entry is dropped; anything below it is real history.
      if (guardEntryId(state) === entryId) {
        history.back();
      }
    };
  }, [enabled]);
}
