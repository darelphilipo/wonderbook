import { useEffect, useState, useSyncExternalStore } from 'react';
import { Ear, Play, Stop } from '@phosphor-icons/react';
import '../styles/sounds.css';
import { copy, format } from '../i18n';
import { TurnSoundOnButton } from './SoundOffNote';
import {
  SOUND_GROUPS,
  SOUND_HABITATS,
  loadSounds,
  soundMediaSrc,
  type SoundCard,
  type SoundGroup,
  type SoundHabitat,
  type SoundShelf,
} from '../content/sounds';
import { GUESS_CHOICE_COUNT, hasGuessRound } from '../content/soundGame';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { loadOfflineVoices } from '../platform/readAloud';
import {
  getActiveSoundLabWithNameId,
  stopSoundLabWithName,
  subscribeSoundLabWithName,
  toggleSoundLabWithName,
} from '../platform/soundLabName';
import { GuessSound } from './GuessSound';

type SoundLabProps = {
  /** The global mute switch from the header and Parents' Corner. */
  soundMuted: boolean;
  /** T-FIX64: tells App the lazy Sound Lab has really appeared. */
  onReady?: () => void;
};

function groupLabel(group: SoundGroup): string {
  if ((SOUND_HABITATS as readonly string[]).includes(group)) {
    return copy.soundsLab.habitats[group as SoundHabitat];
  }
  return copy.explore.categories[group as SoundShelf];
}

/**
 * T7b / T-SOUND2a: the Sound Lab tab. Bundled sounds sit in four habitat
 * groups first, then shelf groups (My Body, Wild Earth, How It Works) when they
 * have sounds. One clip plays at a time, a second tap stops it, and leaving
 * the tab stops all audio.
 */
export function SoundLab({ soundMuted, onReady }: SoundLabProps) {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  const [sounds, setSounds] = useState<SoundCard[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [gameOpen, setGameOpen] = useState(false);
  const activeId = useSyncExternalStore(
    subscribeSoundLabWithName,
    getActiveSoundLabWithNameId,
    getActiveSoundLabWithNameId,
  );
  const playingId = soundMuted ? null : activeId;
  const canGuess = Boolean(
    sounds &&
      sounds.length >= GUESS_CHOICE_COUNT &&
      hasGuessRound(sounds),
  );

  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    setSounds(null);
    void loadSounds()
      .then((next) => {
        if (cancelled) return;
        setSounds(next);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [retryKey]);

  // Turning the global mute switch on silences Sound Lab right away.
  useEffect(() => {
    if (soundMuted) stopSoundLabWithName();
  }, [soundMuted]);

  // Look for a voice early, so the first tap rarely has to wait for it.
  useEffect(() => {
    void loadOfflineVoices();
  }, []);

  // Leaving the tab or unmounting always stops the last call.
  useEffect(() => () => stopSoundLabWithName(), []);

  const openGame = () => {
    if (soundMuted) return;
    playSound('tap');
    void hapticTap();
    stopSoundLabWithName();
    setGameOpen(true);
  };

  const closeGame = () => {
    stopSoundLabWithName();
    setGameOpen(false);
  };

  return (
    <div className="sound-lab" data-sound-lab data-sound-active={playingId ?? ''}>
      {soundMuted && (
        <div className="sound-lab__hint sound-off">
          <p id="sound-muted-note" data-sound-muted role="status">
            {copy.soundsLab.muted}
          </p>
          <TurnSoundOnButton />
        </div>
      )}

      {!sounds && !loadError && (
        <p className="sound-lab__hint" role="status">
          {copy.soundsLab.loading}
        </p>
      )}

      {loadError && (
        <div className="sound-lab__error" data-sound-error role="alert">
          <p className="sound-lab__error-text">{copy.soundsLab.error}</p>
          <button
            type="button"
            className="wb-btn wb-btn--gold sound-lab__retry"
            data-sound-retry
            onClick={() => setRetryKey((key) => key + 1)}
          >
            {copy.soundsLab.retry}
          </button>
        </div>
      )}

      {canGuess && sounds && (
        <section
          className="sound-lab__game"
          data-sound-game-card
          aria-labelledby="sound-game-title"
        >
          <div className="sound-lab__game-text">
            <h2 className="sound-lab__game-title" id="sound-game-title">
              {copy.soundsGame.title}
            </h2>
            <p className="sound-lab__game-blurb">{copy.soundsGame.blurb}</p>
          </div>
          <button
            type="button"
            className="wb-btn wb-btn--gold sound-lab__game-start"
            data-sound-game-open
            disabled={soundMuted}
            aria-describedby={soundMuted ? 'sound-muted-note' : undefined}
            onClick={openGame}
          >
            <Ear weight="bold" aria-hidden="true" focusable="false" />
            {copy.soundsGame.start}
          </button>
        </section>
      )}

      {sounds &&
        SOUND_GROUPS.map((group) => {
          const cards = sounds.filter((sound) => sound.group === group);
          if (cards.length === 0) return null;
          const label = groupLabel(group);
          return (
            <section
              key={group}
              className="sound-lab__habitat"
              data-sound-group={group}
              aria-labelledby={`sound-group-${group}`}
            >
              <h2
                className="sound-lab__habitat-title"
                id={`sound-group-${group}`}
              >
                {label}
              </h2>
              <ul className="sound-lab__grid">
                {cards.map((sound) => {
                  const isPlaying = playingId === sound.id;
                  return (
                    <li key={sound.id} className="sound-lab__item">
                      <button
                        type="button"
                        className="sound-tile"
                        data-sound-tile={sound.id}
                        data-sound-playing={isPlaying ? 'true' : 'false'}
                        aria-pressed={isPlaying}
                        aria-label={
                          isPlaying
                            ? format(copy.soundsLab.stopLabel, {
                                name: sound.name,
                              })
                            : format(copy.soundsLab.playLabel, {
                                name: sound.name,
                              })
                        }
                        aria-describedby={`sound-fact-${sound.id}`}
                        disabled={soundMuted}
                        onClick={() =>
                          toggleSoundLabWithName(
                            sound.id,
                            soundMediaSrc(sound.audio),
                            sound.name,
                          )
                        }
                      >
                        <span className="sound-tile__media">
                          <img
                            className="sound-tile__photo"
                            src={soundMediaSrc(sound.photo)}
                            alt={sound.photoAlt}
                            width="800"
                            height="533"
                            loading="eager"
                            decoding="async"
                          />
                          {isPlaying && (
                            <span
                              className="sound-tile__wave"
                              data-sound-wave
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span className="sound-tile__body">
                          <span className="sound-tile__top">
                            <span className="sound-tile__name">
                              {sound.name}
                            </span>
                            <span className="sound-tile__action">
                              {isPlaying ? (
                                <Stop
                                  weight="fill"
                                  aria-hidden="true"
                                  focusable="false"
                                />
                              ) : (
                                <Play
                                  weight="fill"
                                  aria-hidden="true"
                                  focusable="false"
                                />
                              )}
                              {isPlaying
                                ? copy.soundsLab.stop
                                : copy.soundsLab.play}
                            </span>
                          </span>
                          <span
                            className="sound-tile__fact"
                            id={`sound-fact-${sound.id}`}
                          >
                            {sound.fact}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

      {gameOpen && sounds && (
        <GuessSound
          sounds={sounds}
          soundMuted={soundMuted}
          onClose={closeGame}
        />
      )}
    </div>
  );
}
