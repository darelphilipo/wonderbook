import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { Capacitor } from '@capacitor/core';

const RELOAD_KEY = 'wonderbook.partReload';
/** One automatic reload in this time, so a file that is really gone never loops. */
const RELOAD_REST_MS = 5 * 60 * 1000;
/** The Notebook saves 350ms after the last stroke, so let that finish first. */
const SAVE_WAIT_MS = 500;

/** True when an open web page may be older than the site it came from. */
function mayReload(now: number): boolean {
  if (Capacitor.isNativePlatform() || !navigator.onLine) return false;
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY));
    if (last > 0 && now - last < RELOAD_REST_MS) return false;
    window.sessionStorage.setItem(RELOAD_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

/** A lazy screen that can be loaded before the kid taps it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LazyPart<Part extends ComponentType<any>> = LazyExoticComponent<Part> & {
  warm: () => void;
};

/**
 * `React.lazy` for the big Kid Mode screens. On the website, a new version
 * replaces the files an open page still asks for, so the first failure loads
 * the page again. If it fails again, or in the Android app, where every file
 * is bundled, the error boundary shows its calm message.
 *
 * `warm()` loads the file early. A warm screen is handed to React at once,
 * with no waiting step, because React keeps an empty page up for 300ms after
 * even the shortest wait.
 */
// The same bound React.lazy uses, so each screen keeps its own props.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPart<Part extends ComponentType<any>>(
  load: () => Promise<{ default: Part }>,
): LazyPart<Part> {
  type Loaded = { default: Part };
  let ready: Loaded | null = null;

  const open = async (): Promise<Loaded> => {
    try {
      return await load();
    } catch (error) {
      if (!mayReload(Date.now())) throw error;
      window.setTimeout(() => window.location.reload(), SAVE_WAIT_MS);
      return new Promise<never>(() => {});
    }
  };

  const part = lazy(() => {
    const loaded = ready;
    if (!loaded) return open();
    // React only calls `then`, and accepts an answer given right away.
    return {
      then: (done: (value: Loaded) => void) => done(loaded),
    } as unknown as Promise<Loaded>;
  });

  return Object.assign(part, {
    warm: () => {
      load().then(
        (loaded) => {
          ready = loaded;
        },
        () => {
          // A missing file shows its own calm line when the screen is opened.
        },
      );
    },
  });
}
