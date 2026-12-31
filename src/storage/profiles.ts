/**
 * Sibling profiles (T10a). Up to four kids share one device, each with their
 * own reading level, theme, progress and drawings. Names stay on the device.
 *
 * The first kid (`p1`) keeps every key and drawing id from before profiles, so
 * nothing is ever moved. Later kids get a new id that is never used again.
 */
import {
  FIRST_KID,
  getSharedItem,
  isKidKey,
  kidOfKey,
  removeSavedKey,
  savedKeyFor,
  savedKeys,
  setActiveKid,
  setItem,
  setKidItem,
} from './localStore';
import { DEFAULT_PREFERENCES, type ReadingLevel } from './preferences';
import { removeKidPages } from './notebookPages';
import {
  loadScreenTime,
  saveScreenTimeLimit,
  type ScreenTimeLimit,
} from './screenTime';

export const PROFILES_KEY = 'wonderbook.profiles.v1';
export const MAX_PROFILES = 4;
export const MAX_NAME_LENGTH = 12;

/** An empty name shows as "Reader 1" to "Reader 4", by place in the list. */
export type Profile = { id: string; name: string; avatar: string };
export type ProfileState = {
  active: string;
  nextId: number;
  profiles: Profile[];
};

const ID_RE = /^p[1-9]\d{0,5}$/;

export function cleanName(value: unknown): string {
  return typeof value === 'string'
    ? [...value.replace(/\s+/g, ' ').trim()].slice(0, MAX_NAME_LENGTH).join('')
    : '';
}

function readProfile(value: unknown): Profile | null {
  if (!value || typeof value !== 'object') return null;
  const { id, name, avatar } = value as Partial<Profile>;
  if (typeof id !== 'string' || !ID_RE.test(id)) return null;
  return {
    id,
    name: cleanName(name),
    avatar: typeof avatar === 'string' ? avatar : '',
  };
}

/** The list was lost or broken: find the kids again from their saved keys. */
function findKids(): Profile[] {
  const ids = new Set([FIRST_KID]);
  for (const key of savedKeys()) ids.add(kidOfKey(key));
  return [...ids]
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
    .slice(0, MAX_PROFILES)
    .map((id) => ({ id, name: '', avatar: '' }));
}

export function loadProfiles(): ProfileState {
  let saved: Partial<ProfileState> | null = null;
  try {
    saved = JSON.parse(getSharedItem(PROFILES_KEY) ?? 'null');
  } catch {
    saved = null;
  }
  const seen = new Set<string>();
  let profiles = (Array.isArray(saved?.profiles) ? saved.profiles : [])
    .map(readProfile)
    .filter((kid): kid is Profile => {
      if (!kid || seen.has(kid.id)) return false;
      seen.add(kid.id);
      return true;
    })
    .slice(0, MAX_PROFILES);
  if (profiles.length === 0) {
    try {
      profiles = findKids();
    } catch {
      profiles = [{ id: FIRST_KID, name: '', avatar: '' }];
    }
  }
  const highest = Math.max(...profiles.map((kid) => Number(kid.id.slice(1))));
  const nextId = Number.isInteger(saved?.nextId) ? Number(saved?.nextId) : 0;
  const active = profiles.some((kid) => kid.id === saved?.active)
    ? String(saved?.active)
    : profiles[0].id;
  return { active, nextId: Math.max(nextId, highest + 1), profiles };
}

function saveProfiles(state: ProfileState): boolean {
  try {
    setItem(PROFILES_KEY, JSON.stringify({ version: 1, ...state }));
    return true;
  } catch {
    return false;
  }
}

/** Called once, right before the first render and after a full reset. */
export function startActiveProfile(): void {
  setActiveKid(loadProfiles().active);
}

/**
 * Saves who is reading next. The caller reloads the page straight after, so
 * nothing kept in memory can leak from one kid to the next. Until then every
 * late save still goes to the kid who made it.
 */
export function chooseProfile(id: string): boolean {
  const state = loadProfiles();
  if (!state.profiles.some((kid) => kid.id === id)) return false;
  return saveProfiles({ ...state, active: id });
}

/**
 * The daily limit is one rule for the whole device, so switching to another
 * reader is never a way around it. The minutes used stay each reader's own.
 */
export function saveLimitForAllReaders(limitMinutes: ScreenTimeLimit): void {
  const own = saveScreenTimeLimit(limitMinutes);
  const { active, profiles } = loadProfiles();
  const key = 'wonderbook.screentime.v1';
  for (const { id } of profiles) {
    if (id === active) continue;
    try {
      const raw = getSharedItem(savedKeyFor(key, id));
      const saved: unknown = raw ? JSON.parse(raw) : null;
      const base =
        saved && typeof saved === 'object' ? saved : { ...own, usedSeconds: 0 };
      setKidItem(id, key, JSON.stringify({ ...base, limitMinutes }));
    } catch {
      // Storage unavailable or broken: the reader in use still has the limit.
    }
  }
}

export function addProfile(
  name: string,
  avatar: string,
  readingLevel: ReadingLevel,
): Profile | null {
  const state = loadProfiles();
  if (state.profiles.length >= MAX_PROFILES) return null;
  const kid = { id: `p${state.nextId}`, name: cleanName(name), avatar };
  const start = { ...DEFAULT_PREFERENCES, readingLevel, setupComplete: true };
  try {
    setKidItem(kid.id, 'wonderbook.preferences.v1', JSON.stringify(start));
    // The daily limit carries over, so a new profile is never a way around it.
    setKidItem(
      kid.id,
      'wonderbook.screentime.v1',
      JSON.stringify({ ...loadScreenTime(), usedSeconds: 0 }),
    );
  } catch {
    removeKidKeys(kid.id);
    return null;
  }
  const saved = saveProfiles({
    ...state,
    nextId: state.nextId + 1,
    profiles: [...state.profiles, kid],
  });
  if (!saved) removeKidKeys(kid.id);
  return saved ? kid : null;
}

export function editProfile(id: string, name: string, avatar: string): boolean {
  const state = loadProfiles();
  return saveProfiles({
    ...state,
    profiles: state.profiles.map((kid) =>
      kid.id === id ? { id, name: cleanName(name), avatar } : kid,
    ),
  });
}

function removeKidKeys(id: string): void {
  try {
    for (const key of savedKeys()) {
      if (isKidKey(key) && kidOfKey(key) === id) removeSavedKey(key);
    }
  } catch {
    // The kid is already off the list, so a leftover key is never shown.
  }
}

/** Never the kid who is reading now. Drawings go first, as in a full reset. */
export async function deleteProfile(id: string): Promise<boolean> {
  const before = loadProfiles();
  if (before.active === id || before.profiles.length < 2) return false;
  if (!(await removeKidPages(id))) return false;
  const state = loadProfiles();
  const saved = saveProfiles({
    ...state,
    profiles: state.profiles.filter((kid) => kid.id !== id),
  });
  if (saved) removeKidKeys(id);
  return saved;
}
