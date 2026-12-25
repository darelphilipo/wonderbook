/**
 * Local Data Reset for Parents' Corner.
 *
 * Removes every `wonderbook.*` localStorage key and awaits the saved Notebook
 * drawing pages so no leftover page can re-award First Drawing after a reset.
 * Unrelated keys stay untouched.
 */
import { clearNotebookPages } from './notebookPages';
import { removeItem, savedKeys } from './localStore';

/**
 * Removes every locally saved WonderBook record. Clears saved drawings first
 * and stops before touching anything else when that fails, so the grown-up
 * sees the error and the kid's progress is kept (T-FIX50). Collects keys first
 * so removing while walking storage never skips an entry, and reports failure
 * when the WebView blocks storage.
 */
export async function clearAllWonderBookData(): Promise<boolean> {
  if (!(await clearNotebookPages())) return false;
  try {
    for (const key of savedKeys()) removeItem(key);
  } catch {
    return false;
  }
  return true;
}
