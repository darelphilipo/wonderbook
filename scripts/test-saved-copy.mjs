#!/usr/bin/env node
/**
 * Plain Node checks for the Android SQLite safe copy (T4b).
 * Runs with a fake storage and a small fake database, no phone needed.
 */
import {
  CLEAR_FLAG_KEY,
  COPY_MARKER_KEY,
  PART_SIZE,
  START_TIMEOUT_MS,
  clearCopyAfterReset,
  createCopyEngine,
  markCopyClearing,
  splitValue,
  startSavedCopy,
  stopSavedCopy,
} from '../src/storage/savedCopy.ts';

let failures = 0;

function check(condition, message) {
  if (!condition) {
    console.error(`FAIL: ${message}`);
    failures += 1;
  }
}

function createStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    keys: () => [...map.keys()],
  };
}

function createDb(initialRows = []) {
  const rows = new Map();
  const record = (kind, id, part, value) => {
    rows.set(`${kind}\u0000${id}\u0000${part}`, { kind, id, part, value });
  };
  for (const row of initialRows) record(row.kind, row.id, row.part, row.value);

  const db = {
    rows,
    calls: [],
    failQuery: false,
    failSet: false,
    failSetOnce: false,
    failId: '',
    delayQueryMs: 0,
    delaySetMs: 0,
    query: async (statement, values = []) => {
      db.calls.push({ type: 'query', statement, values });
      if (db.delayQueryMs > 0) await sleep(db.delayQueryMs);
      if (db.failQuery) throw new Error('query failed');
      const statementOneLine = statement.replace(/\s+/g, ' ').trim();
      if (
        statementOneLine ===
        'SELECT DISTINCT id FROM saved WHERE kind = ?'
      ) {
        const kind = values[0];
        const ids = new Set();
        for (const row of rows.values()) {
          if (row.kind === kind) ids.add(row.id);
        }
        return [...ids].sort().map((id) => ({ id }));
      }
      if (
        statementOneLine ===
        'SELECT part, value FROM saved WHERE kind = ? AND id = ? ORDER BY part'
      ) {
        const [kind, id] = values;
        return [...rows.values()]
          .filter((row) => row.kind === kind && row.id === id)
          .sort((a, b) => a.part - b.part)
          .map((row) => ({ part: row.part, value: row.value }));
      }
      if (!/SELECT\s+kind,\s*id,\s*part,\s*value\s+FROM\s+saved/i.test(statement)) {
        throw new Error(`unexpected query: ${statement}`);
      }
      const kind = values[0];
      return [...rows.values()]
        .filter((row) => row.kind === kind)
        .sort((a, b) =>
          a.id === b.id ? a.part - b.part : a.id < b.id ? -1 : 1,
        )
        .map((row) => ({ ...row }));
    },
    executeSet: async (set, transaction) => {
      db.calls.push({ type: 'executeSet', set, transaction });
      if (db.delaySetMs > 0) await sleep(db.delaySetMs);
      if (db.failId && set.some((op) => op.values?.[1] === db.failId)) {
        throw new Error('this item cannot be saved');
      }
      if (db.failSet) throw new Error('write failed');
      if (db.failSetOnce) {
        db.failSetOnce = false;
        throw new Error('write failed once');
      }
      if (!Array.isArray(set) || set.length === 0) {
        throw new Error('empty executeSet');
      }
      const next = new Map(rows);
      for (const op of set) {
        const statement = op.statement.trim();
        if (statement === 'DELETE FROM saved') {
          next.clear();
        } else if (
          statement === 'DELETE FROM saved WHERE kind = ? AND id = ?'
        ) {
          const [kind, id] = op.values;
          for (const [key, row] of [...next.entries()]) {
            if (row.kind === kind && row.id === id) next.delete(key);
          }
        } else if (
          statement ===
          'INSERT INTO saved (kind, id, part, value) VALUES (?, ?, ?, ?)'
        ) {
          const [kind, id, part, value] = op.values;
          next.set(`${kind}\u0000${id}\u0000${part}`, {
            kind,
            id,
            part,
            value,
          });
        } else {
          throw new Error(`unexpected statement: ${statement}`);
        }
      }
      rows.clear();
      for (const [key, row] of next) rows.set(key, row);
    },
  };
  return db;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function keyRows(db) {
  return [...db.rows.values()].filter((row) => row.kind === 'key');
}

function keyMapFromDb(db, kind = 'key') {
  const grouped = new Map();
  for (const row of db.rows.values()) {
    if (row.kind !== kind) continue;
    if (!grouped.has(row.id)) grouped.set(row.id, new Map());
    grouped.get(row.id).set(row.part, row.value);
  }
  const out = new Map();
  for (const [id, parts] of grouped) {
    out.set(
      id,
      [...parts.entries()]
        .sort((a, b) => a[0] - b[0])
        .map((entry) => entry[1])
        .join(''),
    );
  }
  return out;
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

function createPages(initial = []) {
  const map = new Map();
  for (const page of initial) map.set(page.id, cloneJson(page));
  const store = {
    map,
    maxPages: 200,
    unreadable: false,
    failIds: false,
    failGet: false,
    delayGetMs: 0,
    ids: async () => {
      if (store.failIds) throw new Error('ids failed');
      if (store.unreadable) return null;
      return [...map.keys()];
    },
    get: async (id) => {
      if (store.delayGetMs > 0) await sleep(store.delayGetMs);
      if (store.failGet) throw new Error('get failed');
      return map.has(id) ? cloneJson(map.get(id)) : null;
    },
    put: async (page) => {
      map.set(page.id, cloneJson(page));
      return true;
    },
    normalize: (value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return null;
      }
      if (typeof value.id !== 'string' || !value.id) return null;
      return {
        id: value.id,
        createdAt:
          typeof value.createdAt === 'number' && value.createdAt > 0
            ? value.createdAt
            : Date.now(),
        paper:
          typeof value.paper === 'string' && value.paper
            ? value.paper
            : '#fffdf7',
        strokes: Array.isArray(value.strokes) ? value.strokes : [],
        thumbnail:
          typeof value.thumbnail === 'string' ? value.thumbnail : '',
      };
    },
  };
  return store;
}

function pageRows(db) {
  return [...db.rows.values()].filter((row) => row.kind === 'page');
}

function pageMapFromDb(db) {
  return keyMapFromDb(db, 'page');
}

function pageSample(id, createdAt = 1700000000000) {
  return {
    id,
    createdAt,
    paper: '#fffdf7',
    strokes: [{ color: '#1f6f78', width: 0.02, erase: false, points: [{ x: 0.1, y: 0.2 }] }],
    thumbnail: 'data:image/webp;base64,AAAA',
  };
}

const SEED = {
  'wonderbook.read.v1': JSON.stringify(['blue-whale', 'sun']),
  'wonderbook.favorites.v1': JSON.stringify(['sun']),
  'wonderbook.stars.v1': JSON.stringify({ 'blue-whale': 2 }),
  other: 'keep me',
};

async function main() {
  check(START_TIMEOUT_MS === 4000, 'start timeout is 4 seconds');

  // 1. First start copies all saved keys in one transaction and sets marker.
  {
    const storage = createStorage(SEED);
    const db = createDb();
    const result = await startSavedCopy(db, storage, { timeoutMs: 50 });
    check(result.status === 'active', 'first start is active');
    const sets = db.calls.filter((call) => call.type === 'executeSet');
    check(sets.length === 1, 'first start copies all keys in one set');
    check(sets[0].transaction === true, 'first start copy is a transaction');
    const copied = keyMapFromDb(db);
    check(
      copied.get('wonderbook.read.v1') === SEED['wonderbook.read.v1'] &&
        copied.get('wonderbook.favorites.v1') ===
          SEED['wonderbook.favorites.v1'] &&
        copied.get('wonderbook.stars.v1') === SEED['wonderbook.stars.v1'],
      'first start copies every saved key value',
    );
    check(!copied.has('other'), 'first start skips unrelated keys');
    check(!copied.has(COPY_MARKER_KEY), 'marker is not stored as a key row');
    check(
      storage.getItem(COPY_MARKER_KEY) === '1',
      'first start sets the marker',
    );
    stopSavedCopy();
  }

  // 2. Cleared web storage comes back complete from SQLite.
  {
    const source = createStorage(SEED);
    const db = createDb();
    await startSavedCopy(db, source, { timeoutMs: 50 });
    stopSavedCopy();
    const cleared = createStorage({ other: 'keep me' });
    const result = await startSavedCopy(db, cleared, { timeoutMs: 50 });
    check(result.status === 'active', 'restore start is active');
    for (const [key, value] of Object.entries(SEED)) {
      if (key === 'other') continue;
      check(cleared.getItem(key) === value, `restored ${key}`);
    }
    check(cleared.getItem('other') === 'keep me', 'unrelated key untouched');
    check(
      cleared.getItem(COPY_MARKER_KEY) === '1',
      'restore sets the marker',
    );
    stopSavedCopy();
  }

  // 3. A database error leaves the copy untouched and does not set the marker.
  {
    const storage = createStorage(SEED);
    const db = createDb();
    db.failQuery = true;
    const result = await startSavedCopy(db, storage, { timeoutMs: 50 });
    check(result.status === 'disabled', 'database error disables copy');
    check(storage.getItem(COPY_MARKER_KEY) === null, 'no marker on error');
    check(storage.map.size === Object.keys(SEED).length, 'storage untouched');
    check(keyRows(db).length === 0, 'copy untouched on error');
    stopSavedCopy();
  }

  // 4. A late answer after the timeout is ignored (no restore, no marker).
  {
    const storedRows = [
      { kind: 'key', id: 'wonderbook.read.v1', part: 0, value: '["sun"]' },
    ];
    const db = createDb(storedRows);
    db.delayQueryMs = 40;
    const storage = createStorage();
    const started = Date.now();
    const result = await startSavedCopy(db, storage, { timeoutMs: 10 });
    check(result.status === 'disabled', 'late database answer is disabled');
    check(Date.now() - started < 35, 'timeout does not wait for late answer');
    await sleep(60);
    check(storage.getItem(COPY_MARKER_KEY) === null, 'late answer no marker');
    check(
      storage.getItem('wonderbook.read.v1') === null,
      'late answer does not restore',
    );
    stopSavedCopy();
  }

  // 5. Changed and removed keys both reach the copy, 500 ms later or at once.
  {
    const storage = createStorage(SEED);
    const db = createDb();
    const started = await startSavedCopy(db, storage, { timeoutMs: 50 });
    check(started.status === 'active', 'engine started');
    if (started.status !== 'active') throw new Error('no engine');
    const engine = started.engine;

    storage.setItem('wonderbook.read.v1', JSON.stringify(['sun']));
    engine.queue('wonderbook.read.v1');
    await sleep(560);
    check(
      keyMapFromDb(db).get('wonderbook.read.v1') === JSON.stringify(['sun']),
      'changed key reaches copy after 500 ms',
    );

    storage.removeItem('wonderbook.favorites.v1');
    engine.queue('wonderbook.favorites.v1');
    await engine.flush();
    check(
      !keyMapFromDb(db).has('wonderbook.favorites.v1'),
      'removed key is removed from copy',
    );
    stopSavedCopy();
  }

  // 6. A failed write stays in the list and is tried again.
  {
    const storage = createStorage(SEED);
    const db = createDb();
    const started = await startSavedCopy(db, storage, { timeoutMs: 50 });
    if (started.status !== 'active') throw new Error('no engine');
    db.failSetOnce = true;
    storage.setItem('wonderbook.read.v1', JSON.stringify(['sun']));
    started.engine.queue('wonderbook.read.v1');
    await started.engine.flush();
    check(
      keyMapFromDb(db).get('wonderbook.read.v1') ===
        SEED['wonderbook.read.v1'],
      'failed write leaves old copy',
    );
    await started.engine.flush();
    check(
      keyMapFromDb(db).get('wonderbook.read.v1') === JSON.stringify(['sun']),
      'failed write is tried again and succeeds',
    );
    stopSavedCopy();
  }

  // 7. 1,000,000 characters with emoji on both cut points round-trips whole.
  {
    const value =
      'a'.repeat(399999) +
      '😀' +
      'a'.repeat(399997) +
      '😀' +
      'a'.repeat(200000);
    check(value.length === 1000000, 'long test value is 1,000,000 chars');
    const parts = splitValue(value);
    check(parts.length > 1, 'long value is split into parts');
    for (const part of parts) {
      check(part.length <= PART_SIZE, 'each part is within 400,000 chars');
      const last = part.charCodeAt(part.length - 1);
      check(
        !(last >= 0xd800 && last <= 0xdbff),
        'no part ends on the first half of an emoji',
      );
    }
    check(parts.join('') === value, 'parts join back to the same string');
    const storage = createStorage({ 'wonderbook.long.v1': value });
    const db = createDb();
    await startSavedCopy(db, storage, { timeoutMs: 50 });
    stopSavedCopy();
    const restored = createStorage();
    await startSavedCopy(db, restored, { timeoutMs: 50 });
    check(
      restored.getItem('wonderbook.long.v1') === value,
      'long emoji value comes back the same',
    );
    stopSavedCopy();
  }

  // 8a. Reset clears both copies and stays empty after a restart.
  {
    const storage = createStorage(SEED);
    const db = createDb();
    const started = await startSavedCopy(db, storage, { timeoutMs: 50 });
    if (started.status !== 'active') throw new Error('no engine');
    markCopyClearing(storage);
    for (const key of [...storage.keys()]) {
      if (!key.startsWith('wonderbook.')) continue;
      storage.removeItem(key);
      started.engine.queue(key);
    }
    await clearCopyAfterReset({
      openDb: async () => db,
      storage,
      timeoutMs: 50,
    });
    check(keyRows(db).length === 0, 'reset clears every copy row');
    check(storage.getItem(COPY_MARKER_KEY) === '1', 'reset sets marker again');
    check(storage.getItem(CLEAR_FLAG_KEY) === null, 'reset clears the flag');
    check(storage.getItem('wonderbook.read.v1') === null, 'reset keeps keys gone');
    stopSavedCopy();

    const restarted = await startSavedCopy(db, storage, { timeoutMs: 50 });
    check(restarted.status === 'active', 'restart after reset is active');
    await sleep(20);
    check(keyRows(db).length === 0, 'restart after reset copies nothing');
    check(
      storage.getItem('wonderbook.read.v1') === null,
      'restart after reset restores nothing',
    );
    stopSavedCopy();
  }

  // 8b. When the database fails during reset, the flag stays and the next
  // start clears old rows first so old progress never comes back.
  {
    const storage = createStorage(SEED);
    const db = createDb();
    const started = await startSavedCopy(db, storage, { timeoutMs: 50 });
    if (started.status !== 'active') throw new Error('no engine');
    markCopyClearing(storage);
    for (const key of [...storage.keys()]) {
      if (!key.startsWith('wonderbook.')) continue;
      storage.removeItem(key);
      started.engine.queue(key);
    }
    db.failSet = true;
    await clearCopyAfterReset({
      openDb: async () => db,
      storage,
      timeoutMs: 50,
    });
    check(
      storage.getItem(CLEAR_FLAG_KEY) === '1',
      'failed reset keeps clear flag',
    );
    check(
      storage.getItem(COPY_MARKER_KEY) === null,
      'failed reset keeps marker off',
    );
    stopSavedCopy();

    db.failSet = false;
    const restarted = await startSavedCopy(db, storage, { timeoutMs: 50 });
    check(restarted.status === 'active', 'restart after failed reset active');
    await sleep(20);
    check(keyRows(db).length === 0, 'old rows are deleted before anything else');
    check(
      keyRows(db).length === 0 && storage.getItem('wonderbook.read.v1') === null,
      'old progress stays gone after failed reset',
    );
    check(
      storage.getItem(COPY_MARKER_KEY) === '1',
      'restart sets marker after failed reset',
    );
    check(
      storage.getItem(CLEAR_FLAG_KEY) === null,
      'restart clears the reset flag',
    );
    stopSavedCopy();
  }

  // 9. Reconcile adds changed keys and removes keys gone from storage.
  {
    const storage = createStorage(SEED);
    const db = createDb();
    const started = await startSavedCopy(db, storage, { timeoutMs: 50 });
    if (started.status !== 'active') throw new Error('no engine');
    storage.setItem('wonderbook.stars.v1', JSON.stringify({ 'sun': 1 }));
    storage.removeItem('wonderbook.favorites.v1');
    await started.engine.reconcile();
    const copied = keyMapFromDb(db);
    check(
      copied.get('wonderbook.stars.v1') === JSON.stringify({ sun: 1 }),
      'reconcile updates a changed key',
    );
    check(
      !copied.has('wonderbook.favorites.v1'),
      'reconcile removes a gone key',
    );
    stopSavedCopy();
  }

  // 10. A removed key with createCopyEngine flush deletes its rows.
  {
    const storage = createStorage({ 'wonderbook.a.v1': 'one' });
    const db = createDb();
    const engine = createCopyEngine(db, storage, { flushDelayMs: 5 });
    engine.queue('wonderbook.a.v1');
    await engine.flush();
    check(keyMapFromDb(db).get('wonderbook.a.v1') === 'one', 'engine writes');
    storage.removeItem('wonderbook.a.v1');
    engine.queue('wonderbook.a.v1');
    await engine.flush();
    check(keyRows(db).length === 0, 'engine deletes removed key');
    engine.stop();
  }

  // 11. A new drawing is copied as kind = 'page' with the whole record as JSON.
  {
    const storage = createStorage(SEED);
    const db = createDb();
    const pages = createPages();
    const page = pageSample('page-new-1');
    pages.map.set(page.id, cloneJson(page));
    const started = await startSavedCopy(db, storage, {
      timeoutMs: 50,
      pages,
    });
    if (started.status !== 'active') throw new Error('no engine for page copy');
    started.engine.queuePage(page.id, 'put');
    await started.engine.flush();
    check(
      pageMapFromDb(db).get(page.id) === JSON.stringify(page),
      'new drawing is copied whole as JSON with kind page',
    );
    check(
      pageRows(db).every((row) => row.kind === 'page' && row.part === 0),
      'new drawing uses the page kind',
    );
    stopSavedCopy();
  }

  // 12. A deleted drawing is gone from both the copy and the working store.
  {
    const storage = createStorage(SEED);
    const db = createDb();
    const pages = createPages();
    const page = pageSample('page-delete-1');
    pages.map.set(page.id, cloneJson(page));
    const started = await startSavedCopy(db, storage, {
      timeoutMs: 50,
      pages,
    });
    if (started.status !== 'active') throw new Error('no engine for page delete');
    started.engine.queuePage(page.id, 'put');
    await started.engine.flush();
    check(pageMapFromDb(db).has(page.id), 'drawing copied before delete');
    pages.map.delete(page.id);
    started.engine.queuePage(page.id, 'delete');
    await started.engine.flush();
    check(!pageMapFromDb(db).has(page.id), 'deleted drawing is gone from copy');
    check(!pages.map.has(page.id), 'deleted drawing is gone from IndexedDB');
    stopSavedCopy();
  }

  // 13. Lost drawings come back with the same id and their Fact Card opens them.
  {
    const storage = createStorage(SEED);
    const lost = pageSample('page-lost-1', 1700000001000);
    const fresh = pageSample('page-fresh-1', 1700000002000);
    const db = createDb([
      { kind: 'page', id: lost.id, part: 0, value: JSON.stringify(lost) },
    ]);
    const pages = createPages([fresh]);
    const started = await startSavedCopy(db, storage, {
      timeoutMs: 50,
      pages,
    });
    if (started.status !== 'active') throw new Error('no engine for page sync');
    await started.engine.syncPages();
    check(
      JSON.stringify(pages.map.get(lost.id)) === JSON.stringify(lost),
      'lost drawing comes back with the same id and record',
    );
    const factCard = { id: 'card-1', pageId: lost.id, title: 'My drawing' };
    const opened = pages.map.get(factCard.pageId);
    check(
      Boolean(opened) &&
        opened.id === factCard.pageId &&
        opened.thumbnail === lost.thumbnail &&
        opened.strokes.length === 1,
      'Fact Card still opens the restored drawing',
    );
    check(
      pageMapFromDb(db).get(fresh.id) === JSON.stringify(fresh),
      'new IndexedDB drawing is copied to SQLite on compare',
    );
    stopSavedCopy();
  }

  // 14. An unreadable IndexedDB changes and deletes nothing on either side.
  {
    for (const mode of ['null', 'throw']) {
      const storage = createStorage();
      const kept = pageSample(`page-keep-${mode}`);
      const db = createDb([
        { kind: 'page', id: kept.id, part: 0, value: JSON.stringify(kept) },
      ]);
      const pages = createPages();
      if (mode === 'null') pages.unreadable = true;
      else pages.failIds = true;
      const started = await startSavedCopy(db, storage, {
        timeoutMs: 50,
        pages,
      });
      if (started.status !== 'active') throw new Error('no engine for unreadable');
      await started.engine.syncPages();
      check(
        pageMapFromDb(db).get(kept.id) === JSON.stringify(kept),
        `unreadable IndexedDB (${mode}) deletes no SQLite drawing`,
      );
      check(pages.map.size === 0, `unreadable IndexedDB (${mode}) puts nothing back`);
      check(
        db.calls.filter((call) => call.type === 'executeSet').length === 0,
        `unreadable IndexedDB (${mode}) writes nothing`,
      );
      stopSavedCopy();
    }
  }

  // 15. A reset during the compare stops the compare first and leaves both empty.
  {
    const storage = createStorage(SEED);
    const lost = pageSample('page-lost-reset', 1700000003000);
    const fresh = pageSample('page-new-reset', 1700000004000);
    const db = createDb([
      { kind: 'page', id: lost.id, part: 0, value: JSON.stringify(lost) },
    ]);
    const pages = createPages([fresh]);
    const started = await startSavedCopy(db, storage, {
      timeoutMs: 50,
      pages,
    });
    if (started.status !== 'active') throw new Error('no engine for reset compare');
    db.delayQueryMs = 15;
    const sync = started.engine.syncPages();
    await sleep(2);
    pages.map.clear();
    markCopyClearing(storage);
    for (const key of [...storage.keys()]) {
      if (!key.startsWith('wonderbook.')) continue;
      storage.removeItem(key);
      started.engine.queue(key);
    }
    await clearCopyAfterReset({
      openDb: async () => db,
      storage,
      timeoutMs: 200,
    });
    await sync;
    check(pages.map.size === 0, 'reset during compare leaves IndexedDB empty');
    check(
      pageRows(db).length === 0,
      'reset during compare leaves SQLite drawings empty',
    );
    check(keyRows(db).length === 0, 'reset during compare leaves key rows empty');
    stopSavedCopy();
  }

  // One item that cannot be saved never holds back the others.
  {
    const storage = createStorage({
      'wonderbook.bad.v1': 'bad',
      'wonderbook.read.v1': '["cats"]',
    });
    const db = createDb();
    db.failId = 'wonderbook.bad.v1';
    const engine = createCopyEngine(db, storage, { flushDelayMs: 5 });
    engine.queue('wonderbook.bad.v1');
    engine.queue('wonderbook.read.v1');
    await engine.flush();
    const saved = () => keyRows(db).map((row) => row.id);
    check(
      saved().includes('wonderbook.read.v1') &&
        !saved().includes('wonderbook.bad.v1'),
      'a good key is saved past a failing one',
    );
    db.failId = '';
    await engine.flush();
    check(
      saved().includes('wonderbook.bad.v1'),
      'the failed key is tried again on the next flush',
    );
    engine.stop?.();
  }

  // A family: every kid comes back whole after the phone loses the app's web
  // storage, and a deleted kid stays deleted.
  {
    const family = {
      'wonderbook.profiles.v1': JSON.stringify({ active: 'p3' }),
      'wonderbook.read.v1': JSON.stringify(['sun']),
      'wonderbook.level.v1': JSON.stringify({ version: 2, highest: 3 }),
      'wonderbook.p2.read.v1': JSON.stringify(['blue-whale']),
      'wonderbook.p2.stars.v1': JSON.stringify(['blue-whale']),
      'wonderbook.p3.read.v1': JSON.stringify(['sun', 'moon']),
      'wonderbook.p3.notebook.v1': JSON.stringify({ paper: '#fffdf7' }),
    };
    const art = ['page-a', 'p2~page-b', 'p3~page-c', 'p3~page-d'].map((id) =>
      pageSample(id),
    );
    const storage = createStorage(family);
    const db = createDb();
    const pages = createPages(art);
    const first = await startSavedCopy(db, storage, { timeoutMs: 50, pages });
    if (first.status !== 'active') throw new Error('no engine for the family');
    await first.engine.syncPages();
    check(pageRows(db).length === art.length, "every kid's drawings are copied");

    for (const key of Object.keys(family)) {
      if (!key.startsWith('wonderbook.p2.')) continue;
      storage.removeItem(key);
      first.engine.queue(key);
    }
    pages.map.delete('p2~page-b');
    first.engine.queuePage('p2~page-b', 'delete');
    await first.engine.flush();
    stopSavedCopy();

    const emptyStorage = createStorage();
    const emptyPages = createPages();
    const again = await startSavedCopy(db, emptyStorage, {
      timeoutMs: 50,
      pages: emptyPages,
    });
    if (again.status !== 'active') throw new Error('no engine after the loss');
    await again.engine.syncPages();
    for (const [key, value] of Object.entries(family)) {
      const wanted = key.startsWith('wonderbook.p2.') ? null : value;
      check(emptyStorage.getItem(key) === wanted, `family restore of ${key}`);
    }
    check(
      [...emptyPages.map.keys()].sort().join() === 'p3~page-c,p3~page-d,page-a',
      'the other kids get their own drawings back, the deleted kid does not',
    );
    stopSavedCopy();
  }

  if (failures > 0) {
    console.error(`saved copy tests: ${failures} failure(s)`);
    process.exit(1);
  }
  console.log('saved copy tests: all passed.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
