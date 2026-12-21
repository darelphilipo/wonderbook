/**
 * Local saved Field Notebook drawing pages (T9c-1).
 *
 * Pages live in a small IndexedDB database so big drawings never fill the
 * `localStorage` quota. Every record keeps a 600px WebP/JPEG thumbnail for the
 * My Entries grid. Reads are defensive so a corrupt record never blocks the
 * notebook, and older data in `wonderbook.notebook.v1` is migrated in (never
 * deleted) on first open.
 */
import { loadNotebookCards } from './cards';

export type NotebookPoint = { x: number; y: number };

export type NotebookStroke = {
  color: string;
  width: number;
  erase: boolean;
  fill?: boolean;
  points: NotebookPoint[];
};

export type NotebookPageData = {
  paper: string;
  strokes: NotebookStroke[];
};

export type SavedNotebookPage = NotebookPageData & {
  id: string;
  createdAt: number;
  thumbnail: string;
};

export const NOTEBOOK_DB_NAME = 'wonderbook-notebook';
export const NOTEBOOK_PAGES_STORE = 'pages';
export const MAX_NOTEBOOK_PAGES = 60;

/** Marks that the old single current page has been copied into the page list. */
export const NOTEBOOK_MIGRATED_KEY = 'wonderbook.notebook.migrated.v1';

let dbPromise: Promise<IDBDatabase> | null = null;
let pageSequence = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isPoint(value: unknown): value is NotebookPoint {
  if (!isRecord(value)) return false;
  return (
    typeof value.x === 'number' &&
    Number.isFinite(value.x) &&
    value.x >= 0 &&
    value.x <= 1 &&
    typeof value.y === 'number' &&
    Number.isFinite(value.y) &&
    value.y >= 0 &&
    value.y <= 1
  );
}

function isStroke(value: unknown): value is NotebookStroke {
  if (!isRecord(value)) return false;
  if (
    typeof value.color !== 'string' ||
    typeof value.width !== 'number' ||
    !Number.isFinite(value.width) ||
    value.width <= 0 ||
    value.width > 64 ||
    typeof value.erase !== 'boolean' ||
    (typeof value.fill !== 'undefined' && typeof value.fill !== 'boolean') ||
    !Array.isArray(value.points) ||
    value.points.length === 0 ||
    !value.points.every(isPoint)
  ) {
    return false;
  }
  return true;
}

function normalizePage(value: unknown): SavedNotebookPage | null {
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
    ? value.strokes.filter(isStroke)
    : [];
  const thumbnail =
    typeof value.thumbnail === 'string' ? value.thumbnail : '';
  return { id, createdAt, paper, strokes, thumbnail };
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
    const pages = await readAllPages(db);
    return { ok: true, pages: newestFirst(pages) };
  } catch {
    return { ok: false, pages: [] };
  }
}

/** Save one drawing page and prune the oldest pages past the 60-page cap. */
export async function saveNotebookPage(input: {
  paper: string;
  strokes: NotebookStroke[];
  thumbnail: string;
  createdAt?: number;
}): Promise<SavedNotebookPage | null> {
  try {
    const db = await openNotebookDb();
    const createdAt = input.createdAt ?? Date.now();
    pageSequence += 1;
    const id = `page-${createdAt.toString(36)}-${pageSequence.toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
    const record: SavedNotebookPage = {
      id,
      createdAt,
      paper: input.paper,
      strokes: input.strokes,
      thumbnail: input.thumbnail,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(NOTEBOOK_PAGES_STORE, 'readwrite');
      const store = tx.objectStore(NOTEBOOK_PAGES_STORE);
      store.put(record);
      const allRequest = store.getAll();
      allRequest.onsuccess = () => {
        const rows = Array.isArray(allRequest.result) ? allRequest.result : [];
        const valid = rows
          .map(normalizePage)
          .filter((page): page is SavedNotebookPage => page !== null);
        if (valid.length > MAX_NOTEBOOK_PAGES) {
          // T-FIX41b: keep any page a Fact Card points to, so a card made from
          // a drawing never loses its picture when older pages are trimmed.
          const pinnedIds = new Set(
            loadNotebookCards()
              .map((card) => card.pageId)
              .filter((id): id is string => Boolean(id)),
          );
          const oldPages = valid
            .filter((page) => !pinnedIds.has(page.id))
            .sort(
              (a, b) =>
                a.createdAt - b.createdAt || a.id.localeCompare(b.id),
            )
            .slice(0, valid.length - MAX_NOTEBOOK_PAGES);
          for (const old of oldPages) store.delete(old.id);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });

    return record;
  } catch {
    return null;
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
    return true;
  } catch {
    return false;
  }
}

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
    return window.localStorage.getItem(NOTEBOOK_MIGRATED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markCurrentPageMigrated(): void {
  try {
    window.localStorage.setItem(NOTEBOOK_MIGRATED_KEY, '1');
  } catch {
    // Storage blocked: migration simply retries on the next cold start.
  }
}
