/**
 * Saved Read Aloud voice settings (T5b-3a-3).
 *
 * `wonderbook.voice.v1` holds the grown-up's speed and offline voice choice.
 * With nothing saved the speed follows the reading level (Explorer 0.85,
 * Scholar 1.0) without writing that default to storage. Every access is
 * guarded because private-mode WebViews can throw.
 */
import { getItem, setItem } from './localStore';
import { loadPreferences, type ReadingLevel } from './preferences';

export const VOICE_STORAGE_KEY = 'wonderbook.voice.v1';

export type VoiceSpeed = 0.85 | 1;

export type VoiceSettings = {
  speed: VoiceSpeed;
  voiceURI: string;
};

function isSpeed(value: unknown): value is VoiceSpeed {
  return value === 0.85 || value === 1;
}

function cleanVoiceURI(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Read saved speed and voice, or the reading-level default when missing. */
export function loadVoiceSettings(level?: ReadingLevel): VoiceSettings {
  let speed: VoiceSpeed =
    (level ?? loadPreferences().readingLevel) === 'scholar' ? 1 : 0.85;
  let voiceURI = '';
  try {
    const raw = getItem(VOICE_STORAGE_KEY);
    const parsed = (raw ? JSON.parse(raw) : null) as Partial<VoiceSettings> | null;
    if (parsed && typeof parsed === 'object') {
      if (isSpeed(parsed.speed)) speed = parsed.speed;
      voiceURI = cleanVoiceURI(parsed.voiceURI);
    }
  } catch {
    // Bad or unavailable save: keep the reading-level default.
  }
  return { speed, voiceURI };
}

/** Save only the grown-up's explicit choices through the shared store door. */
export function saveVoiceSettings(settings: VoiceSettings): void {
  try {
    setItem(
      VOICE_STORAGE_KEY,
      JSON.stringify({
        speed: isSpeed(settings.speed) ? settings.speed : 0.85,
        voiceURI: cleanVoiceURI(settings.voiceURI),
      }),
    );
  } catch {
    // Storage unavailable: keep this session usable, just don't persist.
  }
}
