/**
 * One place that says "the app left the screen" (Home button, screen lock or
 * another app). Everything that makes a sound listens here, so nothing keeps
 * talking or calling in the background. Android can miss the page event, so
 * the native app state is used too. A callback may run twice for one exit.
 */
import { Capacitor } from '@capacitor/core';

const callbacks = new Set<() => void>();
let installed = false;

function notify(): void {
  for (const callback of [...callbacks]) callback();
}

function install(): void {
  if (installed) return;
  installed = true;
  try {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') notify();
    });
    if (Capacitor.isNativePlatform()) {
      void import('@capacitor/app')
        .then(({ App }) =>
          App.addListener('appStateChange', ({ isActive }) => {
            if (!isActive) notify();
          }),
        )
        .catch(() => undefined);
    }
  } catch {
    // Best effort: a missing event must never break a tap.
  }
}

export function onAppHidden(callback: () => void): void {
  callbacks.add(callback);
  install();
}
