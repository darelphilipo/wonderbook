/**
 * Local Data Reset for Parents' Corner.
 *
 * Removes every `wonderbook.*` localStorage key and awaits the saved Notebook
 * drawing pages so no leftover page can re-award First Drawing after a reset.
 * Unrelated keys stay untouched.
 */
import { clearNotebookPages } from './notebookPages';

/** Every saved WonderBook key uses this prefix; unrelated keys stay untouched. */
const LOCAL_DATA_PREFIX = 'wonderbook.';

/**
 * Removes every locally saved WonderBook record. Collects keys first so
 * removing while walking storage never skips an entry, and reports failure
 * when the WebView blocks storage. Saved drawings are awaited before return.
 */
export async function clearAllWonderBookData(): Promise<boolean> {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key !== null && key.startsWith(LOCAL_DATA_PREFIX)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
  } catch {
    return false;
  }
  await clearNotebookPages();
  return true;
}
