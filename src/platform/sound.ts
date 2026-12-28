/**
 * Tiny offline earcon player (T-SOUND1a).
 *
 * Every sound is a bundled ~1-6 KB MP3 in `public/media/sfx/`. We keep one
 * preloaded HTMLAudioElement per sound so a tap starts with no decode delay,
 * throttle rapid taps to avoid a noisy pile-up, and swallow every error (or
 * browser autoplay block) so audio can never break a kid's tap.
 */
import { loadSoundMuted } from '../storage/sound';
import { onAppHidden } from './appHidden';

export const SOUND_IDS = [
  'tap',
  'tap-2',
  'tap-3',
  'tab',
  'back',
  'story-open',
  'favorite-on',
  'favorite-off',
  'right',
  'star',
  'badge',
  'level-up',
  'space-open',
  'planet',
  'rex-pop',
  'discovery-twinkle',
  'gentle-try-again',
  'gate-unlock',
] as const;

export type SoundId = (typeof SOUND_IDS)[number];

/** Three soft wooden taps take turns so quick taps never pile up. */
const TAP_IDS: readonly SoundId[] = ['tap', 'tap-2', 'tap-3'];

/** Win sounds stop each other, and a quiet tap never cuts one off. */
const WIN_IDS: readonly SoundId[] = ['star', 'badge', 'level-up'];

/** Loud opening/win sounds stop each other instead of piling up. */
const STOP_TOGETHER_IDS: readonly SoundId[] = [...WIN_IDS, 'space-open'];

const LOUD_VOLUME = 0.7;
const QUIET_WIN_VOLUME = 0.35;

/** Minimum gap between two earcons so button-mashing stays calm. */
const THROTTLE_MS = 60;

const audioCache = new Map<SoundId, HTMLAudioElement>();
const quietSources = new Set<string>();
let lastPlayedAt = -Infinity;
let nextTapIndex = 0;

function isWinSound(id: SoundId): boolean {
  return WIN_IDS.includes(id);
}

function stopsTogether(id: SoundId): boolean {
  return STOP_TOGETHER_IDS.includes(id);
}

/**
 * One small switch the voice and Sound Lab players share. While either one
 * plays, only win sounds play (softly) and every small tap stays silent.
 */
export function setQuietAudio(source: string, active: boolean): void {
  if (active) quietSources.add(source);
  else quietSources.delete(source);
}

function silence(audio: HTMLAudioElement): void {
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // Audio is optional feedback; stopping it can never break a tap.
  }
}

/** Stop any win sound that is still playing (mute, leaving the app, a bigger win). */
export function stopWinSounds(): void {
  for (const id of WIN_IDS) {
    const audio = audioCache.get(id);
    if (audio) silence(audio);
  }
}

/** Stop the Solar System opening clip (close, planet tap, mute). */
export function stopSpaceOpen(): void {
  const audio = audioCache.get('space-open');
  if (audio) silence(audio);
}

function stopLoudSounds(): void {
  stopWinSounds();
  stopSpaceOpen();
}

// No win tune or opening clip keeps playing after Home or a screen lock.
onAppHidden(stopLoudSounds);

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

/** Warm every bundled clip once so the first tap plays with zero decode delay. */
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

  const quiet = quietSources.size > 0;
  if (quiet && !isWinSound(id)) return;

  const win = isWinSound(id);
  const now =
    typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (!options.force && !win && now - lastPlayedAt < THROTTLE_MS) return;

  const actualId: SoundId =
    id === 'tap' ? TAP_IDS[nextTapIndex % TAP_IDS.length] : id;
  const audio = getAudio(actualId);
  if (!audio) return;
  audio.volume = quiet ? QUIET_WIN_VOLUME : LOUD_VOLUME;

  if (id === 'tap') nextTapIndex = (nextTapIndex + 1) % TAP_IDS.length;
  if (stopsTogether(id)) {
    // A win or the Solar System opening is the biggest sound in one tap: stop
    // the other loud clips and small ones, while a quiet tap never cuts it off.
    for (const [otherId, other] of audioCache) {
      if (otherId !== actualId) silence(other);
    }
  }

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
