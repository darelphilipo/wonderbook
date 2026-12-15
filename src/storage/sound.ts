/**
 * Global one-tap Mute switch (T2).
 *
 * Kid Mode needs a single obvious sound switch, not a settings menu. The choice
 * is stored locally under its own versioned key so the Sound Lab (T7) and TTS
 * (T5b-3) can read it later without touching the setup preferences record.
 * Every access is guarded because private-mode WebViews can throw.
 */
const STORAGE_KEY = 'wonderbook.sound.v1';

export type SoundState = 'on' | 'off';

/** `true` when the kid (or a grown-up) muted the whole app. */
export function loadSoundMuted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'off';
  } catch {
    return false;
  }
}

export function saveSoundMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, muted ? 'off' : 'on');
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}

/** Paints `<html data-sound>` so CSS and future audio features can react. */
export function applySoundMuted(muted: boolean): void {
  document.documentElement.dataset.sound = muted ? 'off' : 'on';
}
