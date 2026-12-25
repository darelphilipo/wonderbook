/**
 * Local saved Field Notebook drawing pages (T9c-1).
 *
 * Pages live in a small IndexedDB database so big drawings never fill the
 * `localStorage` quota. Every record keeps a 600px WebP/JPEG thumbnail for the
 * My Entries grid. Reads are defensive so a corrupt record never blocks the
 * notebook, and older data in `wonderbook.notebook.v1` is migrated in (never
 * deleted) on first open.
 */
import { FIRST_KID, getActiveKid, getItem, setItem } from './localStore';
export type NotebookPoint = { x: number; y: number };

export type NotebookStroke = {
  color: string;
  width: number;
  erase: boolean;
  fill?: boolean;
  /** T-INK1: new strokes curve through midpoints; old strokes stay straight. */
  smooth?: boolean;
  points: NotebookPoint[];
};

/** T9c-4b-2: one round story photo stamp placed on the page. */
export type NotebookStamp = {
  stamp: string;
  x: number;
  y: number;
  size: 'small' | 'medium' | 'large';
};

export type NotebookItem = NotebookStroke | NotebookStamp;

export type NotebookPageData = {
  paper: string;
  strokes: NotebookItem[];
  /**
   * T-FIX66: page width divided by height when the drawing started. A drawing
   * keeps this shape on every screen, so turning a tablet never stretches or
   * cuts it. Missing on older pages, which use the shape of the screen.
   */
  shape?: number;
};

/** A saved page shape, or nothing when it is missing or makes no sense. */
export function pageShape(value: unknown): { shape?: number } {
  return typeof value === 'number' && value >= 0.3 && value <= 4
    ? { shape: value }
    : {};
}

export type SavedNotebookPage = NotebookPageData & {
  id: string;
  createdAt: number;
  thumbnail: string;
};

export const NOTEBOOK_DB_NAME = 'wonderbook-notebook';
export const NOTEBOOK_PAGES_STORE = 'pages';
/** T-FIX48: a kid's whole drawing collection stays; new pages wait at the cap. */
export const MAX_NOTEBOOK_PAGES = 200;

/** Room for four kids with a full collection each (T10a). */
const MAX_ALL_PAGES = MAX_NOTEBOOK_PAGES * 4;

/** A drawing id starts with its kid, as in `p2~page-...`. No mark means p1. */
export function kidOfPage(id: string): string {
  return /^(p[1-9]\d*)~/.exec(id)?.[1] ?? FIRST_KID;
}

/** Marks that the old single current page has been copied into the page list. */
export const NOTEBOOK_MIGRATED_KEY = 'wonderbook.notebook.migrated.v1';

let dbPromise: Promise<IDBDatabase> | null = null;
let pageSequence = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isUnitNumber(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}

/** One shared point check used by the draft and saved page readers. */
export function isPoint(value: unknown): value is NotebookPoint {
  if (!isRecord(value)) return false;
  return isUnitNumber(value.x) && isUnitNumber(value.y);
}

/** One shared stroke check used by the draft and saved page readers. */
export function isStroke(value: unknown): value is NotebookStroke {
  if (!isRecord(value)) return false;
  return (
    typeof value.color === 'string' &&
    typeof value.width === 'number' &&
    Number.isFinite(value.width) &&
    value.width > 0 &&
    value.width <= 64 &&
    typeof value.erase === 'boolean' &&
    (typeof value.fill === 'undefined' || typeof value.fill === 'boolean') &&
    (typeof value.smooth === 'undefined' || typeof value.smooth === 'boolean') &&
    Array.isArray(value.points) &&
    value.points.length > 0 &&
    value.points.every(isPoint)
  );
}

const STAMP_SIZES = new Set(['small', 'medium', 'large']);

/** Rejects a stamp with a bad story id, spot or size. */
export function isStamp(value: unknown): value is NotebookStamp {
  if (!isRecord(value)) return false;
  const stamp = value.stamp;
  return (
    typeof stamp === 'string' &&
    /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/i.test(stamp) &&
    isUnitNumber(value.x) &&
    isUnitNumber(value.y) &&
    typeof value.size === 'string' &&
    STAMP_SIZES.has(value.size)
  );
}

export function isNotebookItem(value: unknown): value is NotebookItem {
  return isStamp(value) || isStroke(value);
}

export function normalizePage(value: unknown): SavedNotebookPage | null {
  if (!isRecord(value)) return null;
  const id = typeof value.id === 'string' ? value.id.trim().slice(0, 80) : '';
  if (!id) return null;
  const createdAt =
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    value.createdAt > 0
      ? value.createdAt
      : Date.now();
  const paper =
    typeof value.paper === 'string' && value.paper
      ? value.paper.slice(0, 32)
      : '#fffdf7';
  const strokes = Array.isArray(value.strokes)
    ? value.strokes.filter(isNotebookItem)
    : [];
  const thumbnail =
    typeof value.thumbnail === 'string' ? value.thumbnail : '';
  return {
    id,
    createdAt,
    paper,
    strokes,
    thumbnail,
    ...pageShape(value.shape),
  };
}

export type NotebookPageChange = {
  type: 'put' | 'delete';
  id: string;
};

const pageChangeListeners = new Set<(change: NotebookPageChange) => void>();
const pagesRestoredListeners = new Set<() => void>();

/** Tells the Android safe copy (T4c) when a drawing is saved or removed. */
export function onNotebookPageChange(
  listener: (change: NotebookPageChange) => void,
): () => void {
  pageChangeListeners.add(listener);
  return () => {
    pageChangeListeners.delete(listener);
  };
}

/** Lets an open My saves reload when lost drawings come back from SQLite. */
export function onNotebookPagesRestored(listener: () => void): () => void {
  pagesRestoredListeners.add(listener);
  return () => {
    pagesRestoredListeners.delete(listener);
  };
}

function notifyPageChange(change: NotebookPageChange): void {
  for (const listener of pageChangeListeners) {
    try {
      listener(change);
    } catch {
      // A listener must never break a save or delete.
    }
  }
}

function notifyPagesRestored(): void {
  for (const listener of pagesRestoredListeners) {
    try {
      listener();
    } catch {
      // A listener must never break a restore.
    }
  }
}

function openNotebookDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(NOTEBOOK_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(NOTEBOOK_PAGES_STORE)) {
        const store = db.createObjectStore(NOTEBOOK_PAGES_STORE, {
          keyPath: 'id',
        });
        store.createIndex('createdAt', 'createdAt');
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () =>
      reject(request.error ?? new Error('Could not open notebook store'));
  }).catch((error: unknown) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

function readAllPages(db: IDBDatabase): Promise<SavedNotebookPage[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readonly');
    const request = tx.objectStore(NOTEBOOK_PAGES_STORE).getAll();
    request.onsuccess = () => {
      const rows = Array.isArray(request.result) ? request.result : [];
      resolve(
        rows
          .map(normalizePage)
          .filter((page): page is SavedNotebookPage => page !== null),
      );
    };
    request.onerror = () => reject(request.error);
  });
}

function newestFirst(pages: SavedNotebookPage[]): SavedNotebookPage[] {
  return pages
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
}

/** Load every saved drawing page, newest first. Reports storage failures. */
export async function loadNotebookPages(): Promise<{
  ok: boolean;
  pages: SavedNotebookPage[];
}> {
  try {
    const db = await openNotebookDb();
    const kid = getActiveKid();
    const pages = await readAllPages(db);
    return {
      ok: true,
      pages: newestFirst(pages.filter((page) => kidOfPage(page.id) === kid)),
    };
  } catch {
    return { ok: false, pages: [] };
  }
}

export type SaveNotebookPageResult = {
  page: SavedNotebookPage | null;
  /** True when the page cap is reached, so the caller avoids deleting work. */
  full: boolean;
};

/**
 * Save one drawing page. T-FIX48: older pages are never deleted. At the cap
 * the new page is refused with `full: true` and nothing changes.
 */
export async function saveNotebookPage(input: {
  paper: string;
  strokes: NotebookItem[];
  thumbnail: string;
  shape?: number;
  createdAt?: number;
}): Promise<SaveNotebookPageResult> {
  try {
    const kid = getActiveKid();
    const db = await openNotebookDb();
    const createdAt = input.createdAt ?? Date.now();
    pageSequence += 1;
    const mark = kid === FIRST_KID ? '' : `${kid}~`;
    const id = `${mark}page-${createdAt.toString(36)}-${pageSequence.toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const record: SavedNotebookPage = {
      id,
      createdAt,
      paper: input.paper,
      strokes: input.strokes,
      thumbnail: input.thumbnail,
      ...pageShape(input.shape),
    };

    let full = false;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readwrite');
      const store = tx.objectStore(NOTEBOOK_PAGES_STORE);
      const countRequest = store.getAllKeys();
      countRequest.onsuccess = () => {
        const mine = countRequest.result.filter(
          (key) => kidOfPage(String(key)) === kid,
        );
        if (mine.length >= MAX_NOTEBOOK_PAGES) {
          full = true;
          return;
        }
        store.put(record);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    if (!full) notifyPageChange({ type: 'put', id: record.id });
    return { page: full ? null : record, full };
  } catch {
    return { page: null, full: false };
  }
}

/** Remove one saved drawing page (used by two-tap delete and Keep drawing). */
export async function removeNotebookPage(id: string): Promise<boolean> {
  try {
    const db = await openNotebookDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readwrite');
      tx.objectStore(NOTEBOOK_PAGES_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    notifyPageChange({ type: 'delete', id });
    return true;
  } catch {
    return false;
  }
}

/** Removes every drawing of one kid when a grown-up deletes that profile. */
export async function removeKidPages(kid: string): Promise<boolean> {
  const ids = await listNotebookPageIds();
  if (ids === null) return false;
  for (const id of ids) {
    if (kidOfPage(id) === kid && !(await removeNotebookPage(id))) return false;
  }
  return true;
}

/** Read drawing ids only so the safe copy never loads every page at once (T4c). */
export async function listNotebookPageIds(): Promise<string[] | null> {
  try {
    const db = await openNotebookDb();
    return await new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readonly');
      const request = tx.objectStore(NOTEBOOK_PAGES_STORE).getAllKeys();
      request.onsuccess = () => {
        const keys = Array.isArray(request.result) ? request.result : [];
        resolve(
          keys.filter((key): key is string => typeof key === 'string'),
        );
      };
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

/** Read one drawing for the safe copy. Throws on storage failure. */
export async function getNotebookPageForCopy(
  id: string,
): Promise<unknown | null> {
  const db = await openNotebookDb();
  return await new Promise<unknown | null>((resolve, reject) => {
    const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readonly');
    const request = tx.objectStore(NOTEBOOK_PAGES_STORE).get(id);
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(request.error);
  });
}

/** Put one lost drawing back with its old id (T4c). */
export async function restoreNotebookPage(value: unknown): Promise<boolean> {
  const page = normalizePage(value);
  if (!page) return false;
  try {
    const db = await openNotebookDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readwrite');
      tx.objectStore(NOTEBOOK_PAGES_STORE).put(page);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    notifyPagesRestored();
    return true;
  } catch {
    return false;
  }
}

/** Adapter handed to the Android safe copy (T4c); no runtime import there. */
export const notebookCopyPages = {
  maxPages: MAX_ALL_PAGES,
  ids: listNotebookPageIds,
  get: getNotebookPageForCopy,
  put: restoreNotebookPage,
  normalize: normalizePage,
};

/** Used by Parents' Corner local data reset so saved drawings are cleared too. */
export async function clearNotebookPages(): Promise<boolean> {
  try {
    const db = await openNotebookDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readwrite');
      tx.objectStore(NOTEBOOK_PAGES_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export function hasMigratedCurrentPage(): boolean {
  try {
    return getItem(NOTEBOOK_MIGRATED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markCurrentPageMigrated(): void {
  try {
    setItem(NOTEBOOK_MIGRATED_KEY, '1');
  } catch {
    // Storage blocked: migration simply retries on the next cold start.
  }
}
