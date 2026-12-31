/**
 * The vibration switch in Parents' Corner. One choice for the whole device,
 * on by default. Read fresh at every buzz, so a reset or a restored copy
 * counts right away.
 */
import { getItem, setItem } from './localStore';

const STORAGE_KEY = 'wonderbook.vibration.v1';

export function loadVibrationOff(): boolean {
  try {
    return getItem(STORAGE_KEY) === 'off';
  } catch {
    return false;
  }
}

export function saveVibrationOff(off: boolean): void {
  try {
    setItem(STORAGE_KEY, off ? 'off' : 'on');
  } catch {
    // Storage unavailable: the choice cannot be kept.
  }
}
