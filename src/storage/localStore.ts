/**
 * One door for all saved WonderBook records (T4a).
 *
 * `localStorage` stays the working copy, with the same keys and formats, so
 * every existing `try/catch` and the "storage is full" check keep working.
 * Routing every read and write through here lets the Android safe copy in
 * SQLite (T4b/T4c) hear about each change without missing a key.
 *
 * Errors from `window.localStorage` are let through exactly as before, so
 * callers keep their own guards.
 */

/** Every saved WonderBook key uses this prefix; unrelated keys stay untouched. */
export const SAVED_KEY_PREFIX = 'wonderbook.';

export type SavedChangeListener = (key: string) => void;

const listeners = new Set<SavedChangeListener>();

function notify(key: string): void {
  if (!key.startsWith(SAVED_KEY_PREFIX)) return;
  for (const listener of listeners) {
    try {
      listener(key);
    } catch {
      // A listener must never break a save or delete.
    }
  }
}

export function getItem(key: string): string | null {
  return window.localStorage.getItem(key);
}

export function setItem(key: string, value: string): void {
  window.localStorage.setItem(key, value);
  notify(key);
}

export function removeItem(key: string): void {
  window.localStorage.removeItem(key);
  notify(key);
}

/** Every saved `wonderbook.` key currently in the working copy. */
export function savedKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key !== null && key.startsWith(SAVED_KEY_PREFIX)) keys.push(key);
  }
  return keys;
}

/** Hear about each successful saved `wonderbook.` write or delete. */
export function onSavedChange(listener: SavedChangeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Adapter handed to the Android safe copy (T4b). Uses the same door and only
 * lists `wonderbook.` keys, so the copy never misses or invents saved data.
 */
export const savedCopyStorage = {
  getItem,
  setItem,
  removeItem,
  keys: savedKeys,
};
