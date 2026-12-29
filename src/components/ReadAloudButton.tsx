/**
 * T5b-3a-2: the one 56px Read Aloud button in the reader bar.
 *
 * Offline voices are looked up once per app start and the answer is kept, so
 * the button never appears, disappears or shifts the heart and size buttons
 * while a kid reads. It plays and pauses on the same control.
 */
import { useEffect, useState } from 'react';
import { Pause, Play, SpeakerHigh } from '@phosphor-icons/react';
import { copy } from '../i18n';
import { loadOfflineVoices, type ReadAloudStatus } from '../platform/readAloud';

let voiceAnswer: boolean | null = null;
let voiceCheck: Promise<boolean> | null = null;

function checkOfflineVoice(): Promise<boolean> {
  if (voiceAnswer !== null) return Promise.resolve(voiceAnswer);
  if (!voiceCheck) {
    voiceCheck = loadOfflineVoices()
      .then((voices) => {
        const found = voices.length > 0;
        voiceAnswer = found;
        return found;
      })
      .catch(() => {
        voiceAnswer = false;
        return false;
      });
  }
  return voiceCheck;
}

// Start the one-per-app-start lookup with the reader code so the answer is
// ready before a story bar paints.
if (typeof window !== 'undefined') void checkOfflineVoice();

export function useOfflineVoiceAvailable(): boolean {
  const [available, setAvailable] = useState(voiceAnswer === true);

  useEffect(() => {
    if (voiceAnswer !== null) {
      setAvailable(voiceAnswer);
      return;
    }
    let active = true;
    void checkOfflineVoice().then((found) => {
      if (active) setAvailable(found);
    });
    return () => {
      active = false;
    };
  }, []);

  return available;
}

type ReadAloudButtonProps = {
  status: ReadAloudStatus;
  muted: boolean;
  onPress: () => void;
  /** Idle label for a section button; playing/paused reuse shared labels. */
  idleLabel?: string;
  /** Show the word and yellow pill look of the bottom story bar. */
  showLabel?: boolean;
};

export function ReadAloudButton({
  status,
  muted,
  onPress,
  idleLabel,
  showLabel = false,
}: ReadAloudButtonProps) {
  const label =
    status === 'playing'
      ? copy.explore.readAloudPause
      : status === 'paused'
        ? copy.explore.readAloudResume
        : idleLabel || copy.explore.readAloudPlay;

  return (
    <button
      type="button"
      className="reader__tool reader__read-aloud"
      data-read-aloud={idleLabel ? undefined : ''}
      data-read-aloud-state={status}
      data-muted={muted || undefined}
      aria-label={label}
      onClick={onPress}
    >
      {status === 'playing' ? (
        <Pause weight="fill" aria-hidden="true" focusable="false" />
      ) : showLabel ? (
        <Play weight="fill" aria-hidden="true" focusable="false" />
      ) : (
        <SpeakerHigh weight="duotone" aria-hidden="true" focusable="false" />
      )}
      {showLabel && <span className="reader__read-aloud-label">{label}</span>}
    </button>
  );
}
