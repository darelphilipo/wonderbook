/**
 * Rate on Google Play (T13b).
 *
 * The in-app review pop-up is never used: Google limits when it may appear, so
 * a button that opens it could do nothing. Instead, the Parents' Corner button
 * opens the WonderBook Play Store page in the store, with no plugin and no
 * Android change because Capacitor hands outside links to Android.
 */
import { Capacitor } from '@capacitor/core';

export const PLAY_PAGE =
  'https://play.google.com/store/apps/details?id=com.darelphilipo.wonderbook';

/** True only in the Android app shell, never on the web or in tests. */
export function canRateApp(): boolean {
  try {
    return Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/** Open the Play Store listing. The app stays open behind the Play Store. */
export function openPlayPage(): void {
  try {
    window.location.href = PLAY_PAGE;
  } catch {
    // Opening the store is best effort; never break Parents' Corner.
  }
}
