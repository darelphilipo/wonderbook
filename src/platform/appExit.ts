/**
 * Native-only Android app exit for the second root Back press (T-FIX5).
 *
 * The first Back press warns a kid with a short hint; a quick second press
 * should actually leave WonderBook instead of merely popping another history
 * guard entry. On the web this stays a no-op that only marks the requested
 * exit for Playwright. The native plugin is dynamic-imported only after
 * `Capacitor.isNativePlatform()` passes so the web bundle never fetches it.
 */
import { Capacitor } from '@capacitor/core';

let appModule:
  | Promise<typeof import('@capacitor/app') | null>
  | null = null;

function loadApp(): Promise<typeof import('@capacitor/app') | null> {
  if (!appModule) {
    appModule = import('@capacitor/app').catch(() => null);
  }
  return appModule;
}

/**
 * Ask the platform to leave the app. Never throws: leaving is best-effort and
 * a missing native bridge must never break Back handling.
 */
export async function requestAppExit(): Promise<void> {
  try {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.exitRequested = 'true';
    }

    if (!Capacitor.isNativePlatform()) return;

    const module = await loadApp();
    if (!module) return;
    await module.App.exitApp();
  } catch {
    // Exiting is optional; never surface an error to a kid.
  }
}

/** Same 2 second double-press window as the root WebView Back guard. */
const NATIVE_BACK_HINT_MS = 2000;

export type NativeBackHandlers = {
  onFirstBack: () => void;
  onExit: () => void;
};

export type NativeBackEvent = {
  canGoBack: boolean;
};

/**
 * Turns one Android hardware Back event into either a WebView history step or
 * the root double-press hint/exit pair. Exported so tests never need a phone.
 */
export function createNativeBackHandler(
  handlers: NativeBackHandlers,
  options: {
    now?: () => number;
    historyBack?: () => void;
  } = {},
): (event: NativeBackEvent) => void {
  const now = options.now ?? Date.now;
  const historyBack = options.historyBack ?? (() => window.history.back());
  let lastBackAt = 0;

  return ({ canGoBack }) => {
    if (canGoBack) {
      historyBack();
      return;
    }

    const at = now();
    const isSecondTap = at - lastBackAt <= NATIVE_BACK_HINT_MS;
    lastBackAt = isSecondTap ? 0 : at;

    if (isSecondTap) handlers.onExit();
    else handlers.onFirstBack();
  };
}

let activeNativeBackCleanup: (() => void) | null = null;

/**
 * Registers exactly one native `backButton` listener after the native check
 * passes (the plugin stays dynamically imported, never on the web shell).
 * Returns a cleanup function that removes the listener.
 */
export function installNativeBackButton(
  handlers: NativeBackHandlers,
): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  if (activeNativeBackCleanup) return activeNativeBackCleanup;

  const onBack = createNativeBackHandler(handlers);
  let cancelled = false;
  let removeListener: (() => void) | null = null;

  const cleanup = () => {
    cancelled = true;
    removeListener?.();
    removeListener = null;
    if (activeNativeBackCleanup === cleanup) {
      activeNativeBackCleanup = null;
    }
  };
  activeNativeBackCleanup = cleanup;

  void loadApp().then(async (module) => {
    if (!module || cancelled) return;
    try {
      const handle = await module.App.addListener('backButton', onBack);
      if (cancelled) {
        void handle.remove();
        return;
      }
      removeListener = () => {
        void handle.remove();
      };
    } catch {
      // Back handling is a safety net; a missing bridge must never break the app.
    }
  });

  return cleanup;
}
