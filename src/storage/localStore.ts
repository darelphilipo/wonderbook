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

/** The first kid keeps the keys from before profiles (T10a), with no prefix. */
export const FIRST_KID = 'p1';

/** Saved once for the whole device. Every other key belongs to one kid. */
const SHARED_KEYS = new Set([
  'wonderbook.copy.v1',
  'wonderbook.profiles.v1',
  'wonderbook.pin.v1',
  'wonderbook.gate.v1',
  'wonderbook.sound.v1',
  'wonderbook.voice.v1',
  'wonderbook.rateasked.v1',
  'wonderbook.vibration.v1',
]);

const KID_KEY_RE = /^wonderbook\.(p[1-9]\d*)\./;

let activeKid = FIRST_KID;

export function getActiveKid(): string {
  return activeKid;
}

/** Only `profiles.ts` calls this, before the first render. */
export function setActiveKid(id: string): void {
  activeKid = id;
}

/** True for a saved key that belongs to one kid, not to the whole device. */
export function isKidKey(savedKey: string): boolean {
  return !SHARED_KEYS.has(savedKey);
}

/** Which kid a saved key belongs to. */
export function kidOfKey(savedKey: string): string {
  return KID_KEY_RE.exec(savedKey)?.[1] ?? FIRST_KID;
}

/** `wonderbook.read.v1` is saved as `wonderbook.p2.read.v1` for kid `p2`. */
export function savedKeyFor(key: string, kid: string = activeKid): string {
  if (
    kid === FIRST_KID ||
    !key.startsWith(SAVED_KEY_PREFIX) ||
    SHARED_KEYS.has(key)
  ) {
    return key;
  }
  return `${SAVED_KEY_PREFIX}${kid}.${key.slice(SAVED_KEY_PREFIX.length)}`;
}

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

/** Exact saved keys, for the safe copy, the reset and the kid list only. */
export function getSharedItem(savedKey: string): string | null {
  return window.localStorage.getItem(savedKey);
}

function setSavedKey(savedKey: string, value: string): void {
  window.localStorage.setItem(savedKey, value);
  notify(savedKey);
}

export function removeSavedKey(savedKey: string): void {
  window.localStorage.removeItem(savedKey);
  notify(savedKey);
}

/** Everything else reads and writes for the kid who is reading now. */
export function getItem(key: string): string | null {
  return getSharedItem(savedKeyFor(key));
}

export function setItem(key: string, value: string): void {
  setSavedKey(savedKeyFor(key), value);
}

export function setKidItem(kid: string, key: string, value: string): void {
  setSavedKey(savedKeyFor(key, kid), value);
}

export function removeItem(key: string): void {
  removeSavedKey(savedKeyFor(key));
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
  getItem: getSharedItem,
  setItem: setSavedKey,
  removeItem: removeSavedKey,
  keys: savedKeys,
};
