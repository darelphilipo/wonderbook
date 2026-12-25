/**
 * Safe second copy of saved progress in SQLite (T4b).
 *
 * `localStorage` stays the working copy. On Android, every saved change is
 * collected here and copied into the `saved` table a moment later. At start a
 * marker tells whether this phone's working copy is alive:
 *  - marker there: render at once, then reconcile in the background;
 *  - marker missing, no SQLite rows: copy all keys in one transaction;
 *  - marker missing, SQLite rows there: put them back, then set the marker;
 *  - marker missing and SQLite fails or is slow: stay disabled for the session
 *    so an empty app never overwrites a good copy.
 *
 * No runtime imports on purpose: this module is loaded with a dynamic `import()`
 * only on Android and is also run directly by `scripts/test-saved-copy.mjs`.
 */

export const COPY_MARKER_KEY = 'wonderbook.copy.v1';
export const COPY_MARKER_VALUE = '1';
export const CLEAR_FLAG_KEY = 'wonderbook-copy-clear';
export const PART_SIZE = 400000;
export const FLUSH_DELAY_MS = 500;
export const START_TIMEOUT_MS = 4000;
export const RESET_TIMEOUT_MS = 3000;
const SAVED_PREFIX = 'wonderbook.';

export type CopyStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  keys(): string[];
};

export type SqlOp = {
  statement: string;
  values: unknown[];
};

export type CopyDb = {
  query(
    statement: string,
    values?: unknown[],
  ): Promise<Array<Record<string, unknown>>>;
  executeSet(set: SqlOp[], transaction?: boolean): Promise<void>;
};

/** Drawing store adapter (T4c); kept outside this module so tests can fake it. */
export type CopyPageStore = {
  maxPages: number;
  ids(): Promise<string[] | null>;
  get(id: string): Promise<unknown | null>;
  put(page: unknown): Promise<boolean>;
  normalize(value: unknown): unknown | null;
};

export type SavedCopyEngine = {
  queue(key: string): void;
  queuePage(id: string, action: 'put' | 'delete'): void;
  flush(): Promise<void>;
  reconcile(): Promise<void>;
  syncPages(): Promise<void>;
  cancelPageSync(): void;
  clearPending(): void;
  waitIdle(): Promise<void>;
  stop(): void;
};

export type StartResult =
  | { status: 'active'; engine: SavedCopyEngine }
  | { status: 'disabled' };

type Runtime = {
  db: CopyDb;
  storage: CopyStorage;
  engine: SavedCopyEngine;
};

let activeRuntime: Runtime | null = null;

/** Split a value into <= 400,000 character parts without cutting an emoji. */
export function splitValue(value: string): string[] {
  if (value.length === 0) return [''];
  const parts: string[] = [];
  let start = 0;
  while (start < value.length) {
    let end = Math.min(start + PART_SIZE, value.length);
    if (end < value.length) {
      const code = value.charCodeAt(end - 1);
      if (code >= 0xd800 && code <= 0xdbff) end -= 1;
    }
    parts.push(value.slice(start, end));
    start = end;
  }
  return parts;
}

function deleteSql(kind: string, id: string): SqlOp {
  return {
    statement: 'DELETE FROM saved WHERE kind = ? AND id = ?',
    values: [kind, id],
  };
}

function insertOps(kind: string, id: string, value: string): SqlOp[] {
  return splitValue(value).map((part, index) => ({
    statement:
      'INSERT INTO saved (kind, id, part, value) VALUES (?, ?, ?, ?)',
    values: [kind, id, index, part],
  }));
}

function writeOps(kind: string, id: string, value: string): SqlOp[] {
  return [deleteSql(kind, id), ...insertOps(kind, id, value)];
}

async function writeItem(
  db: CopyDb,
  kind: string,
  id: string,
  value: string,
): Promise<void> {
  await db.executeSet(writeOps(kind, id, value), true);
}

async function deleteItem(
  db: CopyDb,
  kind: string,
  id: string,
): Promise<void> {
  await db.executeSet([deleteSql(kind, id)], true);
}

async function deleteAllRows(db: CopyDb): Promise<void> {
  await db.executeSet([{ statement: 'DELETE FROM saved', values: [] }], true);
}

async function loadKeyMap(db: CopyDb): Promise<Map<string, string>> {
  const rows = await db.query(
    'SELECT kind, id, part, value FROM saved WHERE kind = ? ORDER BY id, part',
    ['key'],
  );
  const grouped = new Map<string, Map<number, string>>();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const id = row.id;
    const part = Number(row.part);
    const value = row.value;
    if (
      typeof id !== 'string' ||
      typeof value !== 'string' ||
      !Number.isFinite(part) ||
      part < 0
    ) {
      continue;
    }
    let parts = grouped.get(id);
    if (!parts) {
      parts = new Map<number, string>();
      grouped.set(id, parts);
    }
    parts.set(Math.floor(part), value);
  }
  const result = new Map<string, string>();
  for (const [id, parts] of grouped) {
    const indices = [...parts.keys()].sort((a, b) => a - b);
    let text = '';
    let contiguous = true;
    for (let i = 0; i < indices.length; i += 1) {
      if (indices[i] !== i) {
        contiguous = false;
        break;
      }
      text += parts.get(i) ?? '';
    }
    if (contiguous) result.set(id, text);
  }
  return result;
}

function listSavedKeys(storage: CopyStorage): string[] {
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const key of storage.keys()) {
    if (
      typeof key !== 'string' ||
      !key.startsWith(SAVED_PREFIX) ||
      key === COPY_MARKER_KEY ||
      seen.has(key)
    ) {
      continue;
    }
    seen.add(key);
    keys.push(key);
  }
  return keys;
}

function joinPageRows(rows: Array<Record<string, unknown>>): string | null {
  const parts = new Map<number, string>();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== 'object') return null;
    const part = Number(row.part);
    const value = row.value;
    if (
      !Number.isFinite(part) ||
      part < 0 ||
      typeof value !== 'string'
    ) {
      return null;
    }
    parts.set(Math.floor(part), value);
  }
  if (parts.size === 0) return null;
  let text = '';
  for (let i = 0; i < parts.size; i += 1) {
    const value = parts.get(i);
    if (value === undefined) return null;
    text += value;
  }
  return text;
}

export function createCopyEngine(
  db: CopyDb,
  storage: CopyStorage,
  options: { flushDelayMs?: number; pages?: CopyPageStore } = {},
): SavedCopyEngine {
  const delay = options.flushDelayMs ?? FLUSH_DELAY_MS;
  const pages = options.pages ?? null;
  const pending = new Set<string>();
  const pendingPages = new Map<string, 'put' | 'delete'>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let chain: Promise<void> = Promise.resolve();
  let pageSyncToken = 0;

  function clearTimer(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function scheduleFlush(): void {
    if (timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      void flush().catch(() => undefined);
    }, delay);
  }

  function serialized(job: () => Promise<void>): Promise<void> {
    const run = chain.then(job);
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /** The first waiting item that has not already failed in this pass. */
  function nextOf(ids: Iterable<string>, failed: Set<string>): string | null {
    for (const id of ids) if (!failed.has(id)) return id;
    return null;
  }

  async function drain(): Promise<void> {
    // One item that cannot be saved must not hold back the others. It stays
    // in the queue and is tried again on the next flush.
    const failedKeys = new Set<string>();
    const failedPages = new Set<string>();
    while (!stopped) {
      const key = nextOf(pending, failedKeys);
      if (key !== null) {
        let value: string | null;
        try {
          value = storage.getItem(key);
        } catch {
          return;
        }
        try {
          if (value === null) await deleteItem(db, 'key', key);
          else await writeItem(db, 'key', key, value);
          pending.delete(key);
        } catch {
          failedKeys.add(key);
        }
        continue;
      }
      const id = nextOf(pendingPages.keys(), failedPages);
      if (id !== null && pages) {
        const action = pendingPages.get(id);
        try {
          if (action === 'delete') {
            await deleteItem(db, 'page', id);
          } else {
            const raw = await pages.get(id);
            if (raw === null || raw === undefined) {
              await deleteItem(db, 'page', id);
            } else {
              const normalized = pages.normalize(raw);
              if (normalized) {
                await writeItem(db, 'page', id, JSON.stringify(normalized));
              }
            }
          }
          pendingPages.delete(id);
        } catch {
          failedPages.add(id);
        }
        continue;
      }
      break;
    }
  }

  async function doReconcile(): Promise<void> {
    const keys = listSavedKeys(storage);
    const stored = await loadKeyMap(db);
    const present = new Set(keys);
    const ops: SqlOp[] = [];
    for (const key of keys) {
      let value: string | null;
      try {
        value = storage.getItem(key);
      } catch {
        continue;
      }
      if (value === null) {
        present.delete(key);
        continue;
      }
      if (stored.get(key) !== value) {
        ops.push(...writeOps('key', key, value));
      }
    }
    for (const id of stored.keys()) {
      if (!present.has(id)) ops.push(deleteSql('key', id));
    }
    if (ops.length === 0) return;
    await db.executeSet(ops, true);
  }

  async function doSyncPages(token: number): Promise<void> {
    if (!pages) return;
    const live = (): boolean => !stopped && pageSyncToken === token;

    // Read the ids first, then one drawing at a time.
    let rawIds: string[] | null;
    try {
      rawIds = await pages.ids();
    } catch {
      return; // IndexedDB could not be read: touch nothing.
    }
    if (!live() || rawIds === null) return;
    const inIdb = new Set<string>();
    for (const id of rawIds) {
      if (typeof id === 'string' && id) inIdb.add(id);
    }

    let idRows: Array<Record<string, unknown>>;
    try {
      idRows = await db.query(
        'SELECT DISTINCT id FROM saved WHERE kind = ?',
        ['page'],
      );
    } catch {
      return;
    }
    if (!live()) return;
    const inDb = new Set<string>();
    for (const row of Array.isArray(idRows) ? idRows : []) {
      if (row && typeof row.id === 'string' && row.id) inDb.add(row.id);
    }

    // In IndexedDB but not SQLite: copy each new drawing to SQLite.
    for (const id of inIdb) {
      if (!live()) return;
      if (inDb.has(id)) continue;
      let raw: unknown;
      try {
        raw = await pages.get(id);
      } catch {
        continue;
      }
      if (!live()) return;
      if (raw === null || raw === undefined) continue;
      const normalized = pages.normalize(raw);
      if (!normalized) continue;
      try {
        await writeItem(db, 'page', id, JSON.stringify(normalized));
      } catch {
        continue; // One bad drawing never blocks the rest.
      }
    }

    // In SQLite but not IndexedDB: put each lost drawing back with its old id,
    // stopping at the page cap. A deleted drawing coming back once is safer
    // than a kept one being lost, because Fact Cards point to it.
    let count = inIdb.size;
    for (const id of inDb) {
      if (!live()) return;
      if (inIdb.has(id)) continue;
      if (count >= pages.maxPages) break;
      let rows: Array<Record<string, unknown>>;
      try {
        rows = await db.query(
          'SELECT part, value FROM saved WHERE kind = ? AND id = ? ORDER BY part',
          ['page', id],
        );
      } catch {
        return;
      }
      if (!live()) return;
      const text = joinPageRows(rows);
      if (text === null) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        continue;
      }
      const normalized = pages.normalize(parsed);
      if (!normalized) continue;
      let restored = false;
      try {
        restored = await pages.put(normalized);
      } catch {
        restored = false;
      }
      if (!live()) return;
      if (restored) count += 1;
    }
  }

  function flush(): Promise<void> {
    clearTimer();
    return serialized(drain);
  }

  function queue(key: string): void {
    if (stopped) return;
    if (
      typeof key !== 'string' ||
      !key.startsWith(SAVED_PREFIX) ||
      key === COPY_MARKER_KEY
    ) {
      return;
    }
    pending.add(key);
    scheduleFlush();
  }

  function queuePage(id: string, action: 'put' | 'delete'): void {
    if (stopped || !pages) return;
    if (typeof id !== 'string' || !id) return;
    if (action !== 'put' && action !== 'delete') return;
    pendingPages.set(id, action);
    scheduleFlush();
  }

  return {
    queue,
    queuePage,
    flush,
    reconcile: () => serialized(doReconcile),
    syncPages(): Promise<void> {
      const token = pageSyncToken;
      return serialized(() => doSyncPages(token));
    },
    cancelPageSync(): void {
      pageSyncToken += 1;
    },
    clearPending(): void {
      pending.clear();
      pendingPages.clear();
      clearTimer();
    },
    waitIdle(): Promise<void> {
      return chain;
    },
    stop(): void {
      stopped = true;
      pageSyncToken += 1;
      pending.clear();
      pendingPages.clear();
      clearTimer();
    },
  };
}

/**
 * Start the safe copy on Android. Resolves `disabled` on any SQLite problem or
 * when SQLite does not answer before the deadline, leaving the marker unset.
 */
export async function startSavedCopy(
  db: CopyDb,
  storage: CopyStorage,
  options: { timeoutMs?: number; pages?: CopyPageStore } = {},
): Promise<StartResult> {
  if (!db || !storage) return { status: 'disabled' };
  const timeoutMs = options.timeoutMs ?? START_TIMEOUT_MS;
  const engine = createCopyEngine(db, storage, {
    ...(options.pages ? { pages: options.pages } : {}),
  });

  let marker: string | null;
  try {
    marker = storage.getItem(COPY_MARKER_KEY);
  } catch {
    return { status: 'disabled' };
  }
  if (marker === COPY_MARKER_VALUE) {
    activeRuntime = { db, storage, engine };
    // Render at once; reconcile and clear any leftover reset flag in the background.
    void (async () => {
      try {
        if (storage.getItem(CLEAR_FLAG_KEY) === '1') {
          await deleteAllRows(db);
          storage.removeItem(CLEAR_FLAG_KEY);
        }
        await engine.reconcile();
      } catch {
        // A SQLite problem never shows or crashes; it retries on the next start.
      }
    })();
    return { status: 'active', engine };
  }

  const deadline = Date.now() + timeoutMs;
  const expired = (): boolean => Date.now() >= deadline;
  if (expired()) return { status: 'disabled' };

  let abandoned = false;
  const isAbandoned = (): boolean => abandoned || expired();

  const task = (async (): Promise<'active' | 'abandoned'> => {
    let flagSet = false;
    try {
      flagSet = storage.getItem(CLEAR_FLAG_KEY) === '1';
    } catch {
      return 'abandoned';
    }
    if (flagSet) {
      await deleteAllRows(db);
      if (isAbandoned()) return 'abandoned';
    }
    const stored = await loadKeyMap(db);
    if (isAbandoned()) return 'abandoned';

    if (stored.size === 0) {
      // First start after this update: copy every saved key in one transaction.
      const keys = listSavedKeys(storage);
      const ops: SqlOp[] = [];
      for (const key of keys) {
        let value: string | null;
        try {
          value = storage.getItem(key);
        } catch {
          continue;
        }
        if (value !== null) ops.push(...writeOps('key', key, value));
      }
      if (ops.length > 0) await db.executeSet(ops, true);
      if (isAbandoned()) return 'abandoned';
      storage.setItem(COPY_MARKER_KEY, COPY_MARKER_VALUE);
      if (flagSet) storage.removeItem(CLEAR_FLAG_KEY);
      return 'active';
    }

    // Web storage was cleared: put every SQLite key back before the marker.
    for (const [key, value] of stored) {
      if (isAbandoned()) return 'abandoned';
      storage.setItem(key, value);
    }
    if (isAbandoned()) return 'abandoned';
    storage.setItem(COPY_MARKER_KEY, COPY_MARKER_VALUE);
    if (flagSet) storage.removeItem(CLEAR_FLAG_KEY);
    return 'active';
  })();

  const outcome = await new Promise<'active' | 'abandoned'>((resolve) => {
    let settled = false;
    const timer = setTimeout(
      () => {
        if (settled) return;
        settled = true;
        abandoned = true;
        resolve('abandoned');
      },
      Math.max(0, timeoutMs),
    );
    task.then(
      (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve('abandoned');
      },
    );
  });

  if (outcome !== 'active') return { status: 'disabled' };
  activeRuntime = { db, storage, engine };
  return { status: 'active', engine };
}

export type ResetCopyOptions = {
  openDb?: () => Promise<CopyDb | null>;
  storage?: CopyStorage;
  timeoutMs?: number;
};

/** Mark that a Parent Reset is in progress (kept outside `wonderbook.`). */
export function markCopyClearing(storage: CopyStorage): void {
  if (activeRuntime) activeRuntime.engine.cancelPageSync();
  storage.setItem(CLEAR_FLAG_KEY, '1');
}

/** Stop a drawing compare before Reset clears IndexedDB (T4c). */
export function cancelCopyWork(): void {
  if (activeRuntime) activeRuntime.engine.cancelPageSync();
}

/**
 * Finish a Parent Reset on the copy: stop any drawing compare, empty waiting
 * keys, wait for a running write, delete all rows, set the marker again and
 * remove the clear flag. A timeout still counts as a finished reset; the flag
 * stays for the next start.
 */
export async function clearCopyAfterReset(
  options: ResetCopyOptions = {},
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? RESET_TIMEOUT_MS;
  let abandoned = false;
  const task = (async (): Promise<void> => {
    const runtime = activeRuntime;
    const storage = runtime?.storage ?? options.storage ?? null;
    if (runtime) {
      runtime.engine.cancelPageSync();
      runtime.engine.clearPending();
      await runtime.engine.waitIdle();
    }
    if (abandoned) return;
    const db = runtime?.db ?? (options.openDb ? await options.openDb() : null);
    if (abandoned || !db || !storage) return;
    await deleteAllRows(db);
    if (abandoned) return;
    storage.setItem(COPY_MARKER_KEY, COPY_MARKER_VALUE);
    storage.removeItem(CLEAR_FLAG_KEY);
  })();

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      abandoned = true;
      finish();
    }, Math.max(0, timeoutMs));
    task.then(finish, finish);
  });
}

/** Stop the active engine and forget it (used at the end of Node tests). */
export function stopSavedCopy(): void {
  if (activeRuntime) activeRuntime.engine.stop();
  activeRuntime = null;
}
