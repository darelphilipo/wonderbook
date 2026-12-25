/**
 * Global one-tap Mute switch (T2).
 *
 * Kid Mode needs a single obvious sound switch, not a settings menu. The choice
 * is stored locally under its own versioned key so the Sound Lab (T7) and TTS
 * (T5b-3) can read it later without touching the setup preferences record.
 * Every access is guarded because private-mode WebViews can throw.
 */
import { getItem, setItem } from './localStore';
const STORAGE_KEY = 'wonderbook.sound.v1';

export type SoundState = 'on' | 'off';

/**
 * In-memory mirror of the saved flag (T-POLISH1b-2a).
 *
 * Every kid tap asks `playSound()` whether audio is muted, so reading
 * `localStorage` each time would add synchronous main-thread work to the exact
 * moment a low-end phone should feel instant. We read storage once, keep the
 * answer here, and update it whenever the switch is saved. `null` means
 * "not read yet", so a cold start still honours the saved choice.
 */
let cachedMuted: boolean | null = null;

function readStoredMuted(): boolean {
  try {
    return getItem(STORAGE_KEY) === 'off';
  } catch {
    return false;
  }
}

/** `true` when the kid (or a grown-up) muted the whole app. */
export function loadSoundMuted(): boolean {
  if (cachedMuted === null) cachedMuted = readStoredMuted();
  return cachedMuted;
}

export function saveSoundMuted(muted: boolean): void {
  cachedMuted = muted;
  try {
    setItem(STORAGE_KEY, muted ? 'off' : 'on');
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

/** Paints `<html data-sound>` so CSS and future audio features can react. */
export function applySoundMuted(muted: boolean): void {
  document.documentElement.dataset.sound = muted ? 'off' : 'on';
}
