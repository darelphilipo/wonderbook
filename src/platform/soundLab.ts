/**
 * One-clip Sound Lab player (T7b).
 *
 * Sound Lab never stacks audio: starting a call stops whichever call was
 * playing first, a second tap stops the current call, and leaving the tab
 * stops everything. Every browser error and autoplay block is swallowed so a
 * missing clip can never break a kid's tap. The global mute switch is checked
 * right before every play. `sound.ts` earcons stay separate.
 */
import { loadSoundMuted } from '../storage/sound';
import { onAppHidden } from './appHidden';
import { setQuietAudio } from './sound';

type ActiveSound = {
  id: string;
  audio: HTMLAudioElement;
};

let active: ActiveSound | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  setQuietAudio('soundLab', active !== null);
  for (const listener of [...listeners]) listener();
}

/** Subscribe to the one playing clip id so tiles can animate. */
export function subscribeSoundLab(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Id of the clip that is playing right now, or null when quiet. */
export function getActiveSoundLabId(): string | null {
  return active ? active.id : null;
}

function release(entry: ActiveSound): void {
  try {
    entry.audio.onended = null;
    entry.audio.onerror = null;
    entry.audio.pause();
    entry.audio.currentTime = 0;
    entry.audio.removeAttribute('src');
  } catch {
    // Audio is optional; a stalled WebView must still close cleanly.
  }
}

function clearActive(entry: ActiveSound): void {
  if (active !== entry) return;
  release(entry);
  active = null;
  emit();
}

/** Runs on every stop, so a name still being said is dropped with the clip. */
let onStop: (() => void) | null = null;

/** The lazy names module signs up here, so it stays out of the main JS file. */
export function onStopSoundLab(listener: () => void): void {
  onStop = listener;
}

/** Stop the current clip and any spoken name. Safe to call on every tab exit. */
export function stopSoundLab(): void {
  onStop?.();
  const entry = active;
  if (!entry) return;
  release(entry);
  active = null;
  emit();
}

// A call never keeps playing after Home or a screen lock.
onAppHidden(stopSoundLab);

/**
 * Tap a tile: play its clip, switch from another clip, or stop it if the same
 * clip is already playing. Returns true only when a new clip starts.
 */
export function toggleSoundLab(id: string, url: string): boolean {
  if (active?.id === id) {
    stopSoundLab();
    return false;
  }

  const previous = active;
  if (previous) {
    release(previous);
    active = null;
  }

  if (loadSoundMuted()) {
    if (previous) emit();
    return false;
  }

  let audio: HTMLAudioElement;
  try {
    audio = new Audio(url);
    audio.preload = 'auto';
    audio.volume = 0.9;
  } catch {
    if (previous) emit();
    return false;
  }

  const entry: ActiveSound = { id, audio };
  active = entry;
  audio.onended = () => clearActive(entry);
  audio.onerror = () => clearActive(entry);

  try {
    const result = audio.play();
    if (result && typeof result.catch === 'function') {
      result.catch(() => clearActive(entry));
    }
  } catch {
    release(entry);
    if (active === entry) active = null;
    emit();
    return false;
  }

  emit();
  return active?.id === id;
}
