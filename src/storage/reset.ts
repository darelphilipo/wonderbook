/**
 * Local Data Reset for Parents' Corner.
 *
 * Removes every `wonderbook.*` localStorage key and awaits the saved Notebook
 * drawing pages so no leftover page can re-award First Drawing after a reset.
 * On Android it also clears the safe copy in SQLite so old progress never
 * comes back (T4b). Unrelated keys stay untouched.
 */
import { clearNotebookPages } from './notebookPages';
import { removeSavedKey, savedCopyStorage, savedKeys } from './localStore';
import { startActiveProfile } from './profiles';
import { isNativeSqliteAvailable, openNativeDb } from './sqliteBridge';

/**
 * Removes every locally saved WonderBook record. Clears saved drawings first
 * and stops before touching anything else when that fails, so the grown-up
 * sees the error and the kid's progress is kept (T-FIX50). Collects keys first
 * so removing while walking storage never skips an entry, and reports failure
 * when the WebView blocks storage.
 */
export async function clearAllWonderBookData(): Promise<boolean> {
  let copyModule: typeof import('./savedCopy') | null = null;
  if (isNativeSqliteAvailable()) {
    try {
      copyModule = await import('./savedCopy');
      // T4c: stop a drawing compare before drawings are cleared, so nothing
      // can be put back while the reset is running.
      copyModule.cancelCopyWork();
    } catch {
      copyModule = null;
    }
  }

  if (!(await clearNotebookPages())) return false;

  if (copyModule) {
    try {
      copyModule.markCopyClearing(savedCopyStorage);
    } catch {
      // Still try to clear the copy even if the flag could not be written.
    }
  }

  try {
    for (const key of savedKeys()) removeSavedKey(key);
  } catch {
    return false;
  }
  startActiveProfile();

  if (copyModule) {
    try {
      await copyModule.clearCopyAfterReset({
        openDb: openNativeDb,
        storage: savedCopyStorage,
        timeoutMs: 3000,
      });
    } catch {
      // SQLite problems never fail or block the reset; the flag stays for next start.
    }
  }

  return true;
}
