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
    delayQueryMs: 0,
    delaySetMs: 0,
    query: async (statement, values = []) => {
      db.calls.push({ type: 'query', statement, values });
      if (db.delayQueryMs > 0) await sleep(db.delayQueryMs);
      if (db.failQuery) throw new Error('query failed');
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
