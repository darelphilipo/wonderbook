/**
 * Native-only Android system bar icons (T-NEW1b).
 *
 * Android colors the clock and battery icons by the phone's own dark mode
 * unless the app asks for a style. While the dark header is on top the status
 * bar always gets light icons (`Dark`); the navigation bar follows the bottom
 * of the page, dark icons in Day and light icons in Space.
 *
 * Built like `haptics.ts`: nothing happens on the web, the plugin is checked
 * first and every call swallows its own errors so boot and theme changes are
 * never blocked.
 */
import {
  Capacitor,
  SystemBars,
  SystemBarType,
  SystemBarsStyle,
} from '@capacitor/core';
import type { ThemeId } from '../content/themes';

let activeTheme: ThemeId = 'storybook';
let reapplyInstalled = false;

function isSystemBarsAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('SystemBars')
    );
  } catch {
    return false;
  }
}

async function setBar(
  bar: SystemBarType,
  style: SystemBarsStyle,
): Promise<void> {
  try {
    await SystemBars.setStyle({ bar, style });
  } catch {
    // System bar icons are cosmetic; never break boot or a theme change.
  }
}

async function applySystemBars(theme: ThemeId): Promise<void> {
  await setBar(SystemBarType.StatusBar, SystemBarsStyle.Dark);
  await setBar(
    SystemBarType.NavigationBar,
    theme === 'space' ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
  );
}

function installReapply(): void {
  if (reapplyInstalled) return;
  reapplyInstalled = true;
  try {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void applySystemBars(activeTheme);
      }
    });
    // Android can reset the bars on resume and may miss the page event, so
    // also listen to the native app state, the same way appHidden.ts does.
    void import('@capacitor/app')
      .then(({ App }) =>
        App.addListener('appStateChange', ({ isActive }) => {
          if (isActive) void applySystemBars(activeTheme);
        }),
      )
      .catch(() => undefined);
  } catch {
    // Re-applying is best effort; a missing event never breaks a theme change.
  }
}

/** Match Android's system bar icons to the active look. Safe no-op on web. */
export async function matchSystemBars(theme: ThemeId): Promise<void> {
  activeTheme = theme;
  if (!isSystemBarsAvailable()) return;
  installReapply();
  await applySystemBars(theme);
}
