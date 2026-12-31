/**
 * T5b-3a-3: Sound Lab tiles say the animal's name before the call.
 *
 * Kept out of the main JS bundle by loading it only with the lazy Sound Lab
 * screen. Guess the Sound never uses this module, because saying the name
 * would give the answer away. A second tap stops both the voice and the call.
 * With no offline voice, or after 3 seconds without an answer, the call plays
 * at once.
 */
import {
  getReadAloudState,
  loadOfflineVoices,
  play,
  stop,
  subscribe,
} from './readAloud';
import {
  getActiveSoundLabId,
  stopSoundLab,
  subscribeSoundLab,
  toggleSoundLab,
} from './soundLab';
import { onAppHidden } from './appHidden';
import type { SpeechItem } from '../content/speechText';
import { loadPreferences } from '../storage/preferences';
import { loadSoundMuted } from '../storage/sound';

export const SOUND_LAB_SPEECH_ID = 'sound-lab-name';

/** How long to wait for the spoken name before just playing the call. */
const NAME_FALLBACK_MS = 3000;

/** How long a tap may wait to learn whether this device has a voice at all. */
const VOICE_WAIT_MS = 500;

/** True once a tap has waited in vain, so later taps do not wait again. */
let voiceIsSlow = false;

type PendingName = {
  id: string;
  url: string;
  animal: string;
  done: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  unsubscribe: () => void;
};

let pendingName: PendingName | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

/** Subscribe to the active clip or pending animal name. */
export function subscribeSoundLabWithName(
  listener: () => void,
): () => void {
  const offAudio = subscribeSoundLab(listener);
  listeners.add(listener);
  return () => {
    offAudio();
    listeners.delete(listener);
  };
}

/** Id of the clip that is playing (or saying its name) right now. */
export function getActiveSoundLabWithNameId(): string | null {
  return getActiveSoundLabId() ?? pendingName?.id ?? null;
}

function clearPendingName(stopSpeech: boolean): boolean {
  const pending = pendingName;
  if (!pending) return false;
  pendingName = null;
  pending.done = true;
  if (pending.timer !== null) {
    clearTimeout(pending.timer);
    pending.timer = null;
  }
  pending.unsubscribe();
  if (
    stopSpeech &&
    getReadAloudState().storyId === SOUND_LAB_SPEECH_ID
  ) {
    stop();
  }
  return true;
}

/** Stop the current Sound Lab clip or pending name, if any. */
export function stopSoundLabWithName(): void {
  const hadPending = clearPendingName(true);
  stopSoundLab();
  if (hadPending) emit();
}

// Also drops a name that is still being said, or its 3 second timer would
// start the call while the app is off screen.
onAppHidden(stopSoundLabWithName);

/**
 * Tap a Sound Lab tile: say the animal's name, then play its call. A second
 * tap stops both. With no offline voice, or after 3 seconds with no answer,
 * the call plays at once.
 */
export function toggleSoundLabWithName(
  id: string,
  url: string,
  animal: string,
): boolean {
  if (getActiveSoundLabId() === id || pendingName?.id === id) {
    stopSoundLabWithName();
    return false;
  }
  stopSoundLabWithName();
  if (loadSoundMuted()) return false;
  // Read myself only: no voice anywhere, so the sound plays at once.
  if (loadPreferences().readMyselfOnly) {
    toggleSoundLab(id, url);
    emit();
    return true;
  }

  const pending: PendingName = {
    id,
    url,
    animal,
    done: false,
    timer: null,
    unsubscribe: () => undefined,
  };

  const finish = (fromSpeech: boolean): void => {
    if (pendingName !== pending || pending.done) return;
    pending.done = true;
    if (pending.timer !== null) {
      clearTimeout(pending.timer);
      pending.timer = null;
    }
    pending.unsubscribe();
    pendingName = null;
    if (
      !fromSpeech &&
      getReadAloudState().storyId === SOUND_LAB_SPEECH_ID
    ) {
      stop();
    }
    toggleSoundLab(pending.id, pending.url);
    emit();
  };

  pending.timer = setTimeout(() => finish(false), NAME_FALLBACK_MS);
  pending.unsubscribe = subscribe((state) => {
    if (pendingName !== pending || pending.done) return;
    if (
      state.storyId === SOUND_LAB_SPEECH_ID &&
      state.status === 'idle' &&
      (state.finished || state.failed)
    ) {
      finish(true);
    }
  });
  pendingName = pending;
  emit();

  // The first voice search can take 3 seconds on a device with no voice. A kid
  // hears the call instead of silence, and only the first tap waits at all.
  // A finished search always answers before a 0 ms timer, so a voice that
  // arrives late is still used from the next tap on.
  const voiceTimer = setTimeout(
    () => {
      voiceIsSlow = true;
      finish(false);
    },
    voiceIsSlow ? 0 : VOICE_WAIT_MS,
  );
  void loadOfflineVoices()
    .then((voices) => {
      clearTimeout(voiceTimer);
      if (pendingName !== pending || pending.done) return;
      if (voices.length === 0) {
        finish(false);
        return;
      }
      const item: SpeechItem = {
        section: 0,
        sentence: animal,
        spoken: animal,
        kind: 'body',
      };
      play([item], 0, { storyId: SOUND_LAB_SPEECH_ID });
    })
    .catch(() => finish(false));

  return true;
}
