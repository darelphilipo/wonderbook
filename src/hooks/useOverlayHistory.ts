import { useEffect, useRef } from 'react';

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
/** `history.back()` calls we made ourselves, so the guard stays quiet for them. */
let programmaticBacks = 0;

function makeEntryId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function currentState(): Record<string, unknown> | null {
  return window.history.state as Record<string, unknown> | null;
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

  useEffect(() => {
    if (!isOpen) return;

    const entryId = makeEntryId(OVERLAY_KEY);
    entryIdRef.current = entryId;
    overlayStack.push(entryId);

    const { history } = window;
    history.pushState({ [OVERLAY_KEY]: entryId }, '');

    const handlePopState = () => {
      const state = currentState();
      // A programmatic Back from a child overlay landed on this overlay's own
      // history entry, so this overlay must stay open.
      if (state && state[OVERLAY_KEY] === entryId) return;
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
      // Closed from UI (not via Back): drop the entry we pushed. Tell the root
      // guard this Back is ours so it does not show "press Back again to leave".
      if (state && state[OVERLAY_KEY] === entryId) {
        if (exitGuardMounted) programmaticBacks += 1;
        history.back();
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
 * a second press within `EXIT_HINT_MS` is allowed through. It reuses an
 * existing guard entry after a reload so cold starts never stack duplicates,
 * and it ignores Back presses that close an overlay.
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
    const reusedId =
      existing && typeof existing[EXIT_GUARD_KEY] === 'string'
        ? (existing[EXIT_GUARD_KEY] as string)
        : '';
    const entryId = reusedId || makeEntryId(EXIT_GUARD_KEY);

    if (!reusedId) {
      history.pushState({ [EXIT_GUARD_KEY]: entryId }, '');
    }

    exitGuardMounted = true;

    const handlePopState = () => {
      if (programmaticBacks > 0) {
        programmaticBacks -= 1;
        return;
      }

      const state = currentState();
      // Landed on a guard entry: an overlay just closed, so stay quiet.
      if (state && typeof state[EXIT_GUARD_KEY] === 'string') return;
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
      programmaticBacks = 0;
      const state = currentState();
      // Only our own guard entry is dropped; anything below it is real history.
      if (state && state[EXIT_GUARD_KEY] === entryId) {
        history.back();
      }
    };
  }, [enabled]);
}
