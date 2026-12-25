/**
 * Native-only SQLite bridge (T1b-3).
 *
 * WonderBook stores all kid progress on the device. On Android that home is
 * `@capacitor-community/sqlite` (SQLCipher builds are 16 KB ELF aligned for
 * Android 16). On the web build there is no native bridge, so this module stays
 * a deliberate no-op and T4 layers an IndexedDB fallback on top.
 *
 * Rules this file keeps:
 *  - Never import the plugin statically: the web bundle must not ship or fetch
 *    SQLite (and `jeep-sqlite`) code just to boot.
 *  - Never touch a database on web, so Playwright runs stay a clean no-op.
 *  - Never wipe data: opening an existing database is always additive.
 */
import { Capacitor } from '@capacitor/core';

/** One database for the whole app; T4 adds the tables and migrations. */
export const NATIVE_DB_NAME = 'wonderbook';

/** Schema version handed to the plugin; T4 bumps this per migration. */
export const NATIVE_DB_VERSION = 1;

/** Which storage backend this runtime is using. Handy for E2E assertions. */
export type StorageMode = 'sqlite' | 'web';

export type NativeDb = {
  database: string;
  version: number;
  close: () => Promise<void>;
  query: (
    statement: string,
    values?: unknown[],
  ) => Promise<Array<Record<string, unknown>>>;
  executeSet: (
    set: Array<{ statement: string; values: unknown[] }>,
    transaction?: boolean,
  ) => Promise<void>;
};

/**
 * Safe-copy table (T4b/T4c), created every time the database opens.
 * `kind` is `key` for localStorage keys and `page` for Notebook drawings.
 */
export const SAVED_TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS saved (kind TEXT NOT NULL, id TEXT NOT NULL, part INTEGER NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, id, part));';

/**
 * True only inside the Capacitor Android (or iOS) shell where the plugin is
 * registered. Every other environment, including Playwright on localhost,
 * gets `false` even if the plugin package happens to be bundled.
 */
export function isNativeSqliteAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('CapacitorSQLite')
    );
  } catch {
    return false;
  }
}

/** Sync label for the active backend: `sqlite` in the app, `web` in a browser. */
export function storageMode(): StorageMode {
  return isNativeSqliteAvailable() ? 'sqlite' : 'web';
}

/**
 * Lazily opens (or reuses) the WonderBook database on a native device.
 *
 * Resolves `null` on web so callers can hand off to the IndexedDB fallback
 * without branching on platform themselves.
 */
export async function openNativeDb(
  dbName: string = NATIVE_DB_NAME,
): Promise<NativeDb | null> {
  if (!isNativeSqliteAvailable()) return null;

  const { CapacitorSQLite } = await import('@capacitor-community/sqlite');

  // Always ensure the native connection exists before opening. Checking the
  // database file with isDBExists skips createConnection on cold start #2+,
  // leaving open() with no handle. createConnection is idempotent here: an
  // existing connection rejects with "already exists" and is safely reused.
  try {
    await CapacitorSQLite.createConnection({
      database: dbName,
      version: NATIVE_DB_VERSION,
      encrypted: false,
      mode: 'no-encryption',
      readonly: false,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/already exists/i.test(message)) throw error;
  }

  const open = await CapacitorSQLite.isDBOpen({ database: dbName }).catch(
    () => null,
  );
  if (!open?.result) {
    await CapacitorSQLite.open({
      database: dbName,
      readonly: false,
    });
  }

  await CapacitorSQLite.execute({
    database: dbName,
    statements: SAVED_TABLE_SQL,
    transaction: true,
  });

  return {
    database: dbName,
    version: NATIVE_DB_VERSION,
    close: () =>
      CapacitorSQLite.closeConnection({
        database: dbName,
        readonly: false,
      }),
    query: async (statement, values = []) => {
      const result = await CapacitorSQLite.query({
        database: dbName,
        statement,
        values,
      });
      return (result.values ?? []) as Array<Record<string, unknown>>;
    },
    executeSet: async (set, transaction = true) => {
      if (set.length === 0) return;
      await CapacitorSQLite.executeSet({
        database: dbName,
        set: set.map((entry) => ({
          statement: entry.statement,
          values: entry.values,
        })),
        transaction,
      });
    },
  };
}
