/**
 * Local-only app preferences (first-launch setup: reading level + text size).
 *
 * Stored under a versioned key so T4 can migrate it into SQLite without
 * wiping a family's chosen reading level or text size. Every access is guarded
 * because private-mode WebViews can throw on localStorage.
 */
import { DEFAULT_THEME, isThemeId, type ThemeId } from '../content/themes';
import { FIRST_KID, getActiveKid, getItem, setItem } from './localStore';
const STORAGE_KEY = 'wonderbook.preferences.v1';

export const READING_LEVELS = ['explorer', 'scholar'] as const;

export type ReadingLevel = (typeof READING_LEVELS)[number];

/** Grown-up text-size choice; scales every rem-based size in Kid Mode. */
export const TEXT_SIZES = ['regular', 'large', 'xlarge'] as const;

export type TextSize = (typeof TEXT_SIZES)[number];

export type Preferences = {
  readingLevel: ReadingLevel;
  textSize: TextSize;
  setupComplete: boolean;
  theme: ThemeId;
  readMyselfOnly: boolean;
};

export const DEFAULT_PREFERENCES: Preferences = {
  readingLevel: 'explorer',
  textSize: 'regular',
  setupComplete: false,
  theme: DEFAULT_THEME,
  readMyselfOnly: false,
};

function isReadingLevel(value: unknown): value is ReadingLevel {
  return READING_LEVELS.includes(value as ReadingLevel);
}

function isTextSize(value: unknown): value is TextSize {
  return TEXT_SIZES.includes(value as TextSize);
}

/**
 * Paints the text-size choice onto <html> so CSS can scale the whole app.
 * Old saves without a `textSize` simply fall back to `regular`.
 */
export function applyTextSize(textSize: TextSize): void {
  document.documentElement.dataset.textSize = textSize;
}

export function loadPreferences(): Preferences {
  const saved = readPreferences();
  // T10a: only the first kid ever sees the grown-up setup screen.
  return getActiveKid() === FIRST_KID ? saved : { ...saved, setupComplete: true };
}

function readPreferences(): Preferences {
  try {
    const raw = getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };

    const parsed = JSON.parse(raw) as Partial<Preferences> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFERENCES };

    return {
      readingLevel: isReadingLevel(parsed.readingLevel)
        ? parsed.readingLevel
        : DEFAULT_PREFERENCES.readingLevel,
      textSize: isTextSize(parsed.textSize)
        ? parsed.textSize
        : DEFAULT_PREFERENCES.textSize,
      setupComplete: parsed.setupComplete === true,
      theme: isThemeId(parsed.theme) ? parsed.theme : DEFAULT_THEME,
      readMyselfOnly: parsed.readMyselfOnly === true,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}
