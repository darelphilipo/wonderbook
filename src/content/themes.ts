/**
 * T10b-2: the one list of Kid Mode looks. Day (saved id `storybook`) is the
 * pale blue default; Space is the free cosmic navy theme. Both are free,
 * never earned or locked, and no other theme exists.
 */
export const THEMES = [
  { id: 'storybook', nameKey: 'storybook', themeColor: '#EEF2FA' },
  { id: 'space', nameKey: 'space', themeColor: '#0C1233' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

export const THEME_IDS: ThemeId[] = THEMES.map((theme) => theme.id);

export const DEFAULT_THEME: ThemeId = 'storybook';

export function isThemeId(value: unknown): value is ThemeId {
  return THEME_IDS.includes(value as ThemeId);
}

/** Paint the chosen theme on <html> and the browser theme-color meta. */
export function applyTheme(theme: ThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === DEFAULT_THEME) {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = theme;
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  const entry = THEMES.find((item) => item.id === theme) ?? THEMES[0];
  if (meta) meta.setAttribute('content', entry.themeColor);
}
