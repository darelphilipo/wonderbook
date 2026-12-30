/**
 * Whether this family has answered the rating card in Parents' Corner. One
 * answer counts for every reader on the device, and it is never asked again.
 */
import { getItem, setItem } from './localStore';

const STORAGE_KEY = 'wonderbook.rateasked.v1';

/** Storage that cannot be read counts as asked: better quiet than twice. */
export function wasRateAsked(): boolean {
  try {
    return getItem(STORAGE_KEY) !== null;
  } catch {
    return true;
  }
}

export function markRateAsked(): void {
  try {
    setItem(STORAGE_KEY, 'yes');
  } catch {
    // The card still closes for this visit.
  }
}
