/**
 * Local-only app preferences (first-launch setup + reading level).
 *
 * Stored under a versioned key so T4 can migrate it into SQLite without
 * wiping a family's chosen reading level. Every access is guarded because
 * private-mode WebViews can throw on localStorage.
 */
const STORAGE_KEY = 'wonderbook.preferences.v1';

export const READING_LEVELS = ['explorer', 'scholar'] as const;

export type ReadingLevel = (typeof READING_LEVELS)[number];

export type Preferences = {
  readingLevel: ReadingLevel;
  setupComplete: boolean;
};

export const DEFAULT_PREFERENCES: Preferences = {
  readingLevel: 'explorer',
  setupComplete: false,
};

function isReadingLevel(value: unknown): value is ReadingLevel {
  return READING_LEVELS.includes(value as ReadingLevel);
}

export function loadPreferences(): Preferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };

    const parsed = JSON.parse(raw) as Partial<Preferences> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFERENCES };

    return {
      readingLevel: isReadingLevel(parsed.readingLevel)
        ? parsed.readingLevel
        : DEFAULT_PREFERENCES.readingLevel,
      setupComplete: parsed.setupComplete === true,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}
