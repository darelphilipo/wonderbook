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
