/**
 * Native-only Android system bar icons (T-NEW1b).
 *
 * Android colors the clock and battery icons by the phone's own dark mode
 * unless the app asks for a style. While the dark header is on top the status
 * bar gets light icons (`Dark`). A page that fills the screen covers the
 * header, so then the icons follow the color at the top of that page. The
 * navigation bar follows the bottom of the page, dark icons in Day and light
 * icons in Space.
 *
 * Before Android 15 our page stops short of the bars and Android paints both
 * strips black itself. On newer Android with an older WebView it stops short too
 * and the strips show `windowBackground` from `styles.xml`, which is dark blue
 * for this reason. The safe area at the top is then 0, and both bars always need
 * light icons, whatever page is open.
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
/** The page that covers the header now, or null while the header is on top. */
let coveringPanel: HTMLElement | null = null;
let statusStyle: SystemBarsStyle | null = null;
let wasUnderBars = false;

/** True when our page runs under the bars, so the icons sit on our colors. */
function isPageUnderBars(): boolean {
  const top = getComputedStyle(document.documentElement).getPropertyValue(
    '--wb-safe-top',
  );
  return parseFloat(top) > 0;
}

/** Red, green and blue from 0 to 255, or null for a see-through color. */
function readColor(value: string): number[] | null {
  const parts = (value.replace(/^color\(\w+/, '').match(/[\d.]+/g) ?? []).map(Number);
  if (parts.length < 3 || parts[3] === 0) return null;
  const scale = value.startsWith('color(') ? 255 : 1;
  return parts.slice(0, 3).map((part) => part * scale);
}

function toneFor(color: number[]): SystemBarsStyle {
  const [red, green, blue] = color;
  return 0.299 * red + 0.587 * green + 0.114 * blue > 140
    ? SystemBarsStyle.Light
    : SystemBarsStyle.Dark;
}

/** Color of the first solid background under the clock at the top left. */
function topBackgroundColor(): number[] | null {
  // Before React paints there is no page to read; the boot default is dark.
  if (
    !document.querySelector(
      '.setup, .tabbar, .discovery-hero, .shelf-page__top, .search-page, .panel, [data-notebook], [data-modal-variant]',
    )
  ) {
    return null;
  }
  // Shelf pages and Sound Lab color the whole clock strip, also over the rail.
  // Taps pass through it, so elementFromPoint never finds it.
  const strip = document.querySelector<HTMLElement>(
    ".phone-top-strip:not([data-tone='canvas'])",
  );
  if (strip && strip.offsetHeight > 0) {
    const color = readColor(getComputedStyle(strip).backgroundColor);
    if (color) return color;
  }
  let node: Element | null = document.elementFromPoint(
    Math.min(24, Math.round(window.innerWidth / 2)),
    1,
  );
  while (node) {
    const color = readColor(getComputedStyle(node).backgroundColor);
    if (color) return color;
    node = node.parentElement;
  }
  return readColor(getComputedStyle(document.body).backgroundColor);
}

function statusBarStyle(): SystemBarsStyle {
  if (!isPageUnderBars()) return SystemBarsStyle.Dark;
  const panel = coveringPanel;
  if (panel?.isConnected) {
    const bar = panel.querySelector<HTMLElement>('[data-modal-bar]');
    // A page can hide its bar (New level). A hidden bar never picks the icons.
    const color =
      (bar && bar.offsetHeight > 0 && readColor(getComputedStyle(bar).backgroundColor)) ??
      readColor(getComputedStyle(panel).backgroundColor);
    if (color) return toneFor(color);
  }
  const top = topBackgroundColor();
  return top ? toneFor(top) : SystemBarsStyle.Dark;
}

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
  wasUnderBars = isPageUnderBars();
  statusStyle = statusBarStyle();
  await setBar(SystemBarType.StatusBar, statusStyle);
  await setBar(
    SystemBarType.NavigationBar,
    theme === 'space' || !wasUnderBars
      ? SystemBarsStyle.Dark
      : SystemBarsStyle.Light,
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
    // Android writes the safe area onto <html> a moment after the page starts.
    new MutationObserver(() => {
      if (isPageUnderBars() !== wasUnderBars) void applySystemBars(activeTheme);
    }).observe(document.documentElement, { attributeFilter: ['style'] });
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

/** Ask the clock icons to follow the color now at the top of the page. */
export function refreshStatusBar(): void {
  if (!isSystemBarsAvailable()) return;
  const next = statusBarStyle();
  if (next === statusStyle) return;
  statusStyle = next;
  void setBar(SystemBarType.StatusBar, next);
}

/** Tell the clock icons which full-screen page is on top. Safe no-op on web. */
export function setCoveringPanel(panel: HTMLElement | null): void {
  coveringPanel = panel;
  refreshStatusBar();
}
