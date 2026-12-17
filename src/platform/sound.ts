/**
 * Tiny offline earcon player (T-SOUND1a).
 *
 * Every sound is a bundled ~1-6 KB MP3 in `public/media/sfx/`. We keep one
 * preloaded HTMLAudioElement per sound so a tap starts with no decode delay,
 * throttle rapid taps to avoid a noisy pile-up, and swallow every error (or
 * browser autoplay block) so audio can never break a kid's tap.
 */
import { loadSoundMuted } from '../storage/sound';

export const SOUND_IDS = [
  'tap',
  'story-open',
  'favorite-on',
  'favorite-off',
  'rex-pop',
  'discovery-twinkle',
  'celebration',
  'gentle-try-again',
  'gate-unlock',
] as const;

export type SoundId = (typeof SOUND_IDS)[number];

/** Minimum gap between two earcons so button-mashing stays calm. */
const THROTTLE_MS = 60;

const audioCache = new Map<SoundId, HTMLAudioElement>();
let lastPlayedAt = -Infinity;

function soundUrl(id: SoundId): string {
  const base = import.meta.env.BASE_URL || './';
  return `${base}media/sfx/${id}.mp3`;
}

function getAudio(id: SoundId): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;

  const cached = audioCache.get(id);
  if (cached) return cached;

  try {
    const audio = new Audio(soundUrl(id));
    audio.preload = 'auto';
    audio.volume = 0.7;
    audio.addEventListener('error', () => {
      // A missing/unsupported clip stays silent; kid taps still work.
    });
    audioCache.set(id, audio);
    return audio;
  } catch {
    return null;
  }
}

/** Warm all nine clips once so the first tap plays with zero decode delay. */
export function preloadSounds(): void {
  if (typeof window === 'undefined') return;
  for (const id of SOUND_IDS) getAudio(id);
}

function isMuted(): boolean {
  try {
    return loadSoundMuted();
  } catch {
    return false;
  }
}

/**
 * Play one bundled earcon. Never throws and never awaits. Milestone sounds
 * such as a new-badge card pass `force` so an earlier tap never swallows them.
 */
export function playSound(id: SoundId, options: { force?: boolean } = {}): void {
  if (isMuted()) return;

  const now =
    typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!options.force && now - lastPlayedAt < THROTTLE_MS) return;

  const audio = getAudio(id);
  if (!audio) return;

  lastPlayedAt = now;
  try {
    audio.pause();
    audio.currentTime = 0;
    const result = audio.play();
    if (result && typeof result.catch === 'function') {
      result.catch(() => {
        // Autoplay policies or a missing audio sink are non-fatal.
      });
    }
  } catch {
    // Audio is optional feedback; never surface an error to a kid.
  }
}
