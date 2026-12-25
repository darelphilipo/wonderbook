/**
 * Local kid progress records (T-ARCH1a).
 *
 * Favorites, finished reads, Scholar reads, quiz stars, Surprise Me, reader
 * text size, Welcome Back day and badge dates all read and write here. Every
 * access is guarded because private-mode WebViews can throw on localStorage,
 * so T4 can move these records into SQLite without touching content code.
 */

import { getItem, setItem } from './localStore';
/** Private-mode safe JSON read; returns null when missing or malformed. */
export function loadStoredJson(key: string): unknown {
  try {
    const raw = getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Private-mode safe JSON write; returns false when storage is unavailable. */
export function saveStoredJson(key: string, value: unknown): boolean {
  try {
    setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Shared id-list reader: keeps only string ids accepted by `accept`, drops
 * duplicates, and returns an empty list for missing or corrupt data.
 */
export function loadIdList(
  key: string,
  accept: (id: string) => boolean = () => true,
): string[] {
  const parsed = loadStoredJson(key);
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  return parsed.filter((id): id is string => {
    if (typeof id !== 'string' || seen.has(id) || !accept(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Shared id-list writer; returns false when storage is unavailable. */
export function saveIdList(key: string, ids: string[]): boolean {
  return saveStoredJson(key, ids);
}
