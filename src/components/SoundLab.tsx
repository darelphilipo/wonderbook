import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';
import { Ear, Play, Stop } from '@phosphor-icons/react';
import '../styles/sounds.css';
import { copy, format } from '../i18n';
import { useBarTint } from '../hooks/barTint';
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
import { STARTER_ARTICLES } from '../content/explore';
import { GUESS_CHOICE_COUNT, hasGuessRound } from '../content/soundGame';
import { useStoryReader } from '../hooks/useStoryReader';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { loadOfflineVoices } from '../platform/readAloud';
import { stopSoundLab } from '../platform/soundLab';
import {
  getActiveSoundLabWithNameId,
  subscribeSoundLabWithName,
  toggleSoundLabWithName,
} from '../platform/soundLabName';
import type { ReadingLevel } from '../storage/preferences';
import { StoryReaderOverlay } from './StoryReaderOverlay';
import { GuessSound } from './GuessSound';
import { photoFocusStyle } from '../content/articleText';

const STORY_IDS = new Set(STARTER_ARTICLES.map((article) => article.id));

const WAVE_BARS = [
  8, 34, 33, 14, 9, 17, 24, 8, 36, 42, 20, 17, 17, 10, 8, 29, 40, 22, 23, 33,
  19, 8, 16, 29,
];

type SoundLabProps = {
  /** The global mute switch from the header and Parents' Corner. */
  soundMuted: boolean;
  readingLevel: ReadingLevel;
  readingBlocked: boolean;
  onReadingChange: (open: boolean) => void;
  onReadingBlocked: () => boolean;
  onStarEarned?: () => void;
  onProgressChange?: () => void;
  storyCloseRequest?: number;
  /** Home in a chain of stories goes to the top of Explore. */
  onGoHome?: () => void;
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
 *
 * T-NEW22a: the flat orange player at the top shows one picked sound with a
 * filling photo ring, waves, Play or Stop, its fact and Read story when it has
 * one. Guess the Sound sits below on the white sheet as a dark blue card.
 */
export function SoundLab({
  soundMuted,
  readingLevel,
  readingBlocked,
  onReadingChange,
  onReadingBlocked,
  onStarEarned,
  onProgressChange,
  storyCloseRequest,
  onGoHome,
  onReady,
}: SoundLabProps) {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  const [sounds, setSounds] = useState<SoundCard[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [gameOpen, setGameOpen] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [playerInView, setPlayerInView] = useState(true);
  const playerRef = useRef<HTMLDivElement>(null);
  const nowRef = useRef<HTMLElement>(null);
  const clearTileRef = useRef<string | null>(null);
  const tint = useBarTint();
  const activeId = useSyncExternalStore(
    subscribeSoundLabWithName,
    getActiveSoundLabWithNameId,
    getActiveSoundLabWithNameId,
  );
  const playingId = soundMuted ? null : activeId;
  const pickedSound =
    sounds?.find((sound) => sound.id === pickedId) ?? sounds?.[0] ?? null;
  const playingSound =
    sounds?.find((sound) => sound.id === playingId) ?? null;
  const showNowPlaying = Boolean(
    playingId && playingSound && !playerInView && !gameOpen,
  );
  const pickedIsPlaying = Boolean(
    pickedSound && playingId === pickedSound.id,
  );
  const {
    activeArticle,
    storyPath,
    favorites,
    readIds,
    previousArticleId,
    showArticle,
    openNextArticle,
    stepBackArticle,
    markRead,
    recordScholarRead,
    toggleFavorite,
  } = useStoryReader({
    readingBlocked,
    onReadingChange,
    onReadingBlocked,
    onProgressChange,
    storyCloseRequest,
  });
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

  // The playing tile becomes the sound in the player, so it never shows the
  // wrong name, photo or fact while another clip plays.
  useEffect(() => {
    if (playingId) setPickedId(playingId);
  }, [playingId]);

  // Turning the global mute switch on silences Sound Lab right away.
  useEffect(() => {
    if (soundMuted) stopSoundLab();
  }, [soundMuted]);

  // Look for a voice early, so the first tap rarely has to wait for it.
  useEffect(() => {
    void loadOfflineVoices();
  }, []);

  // T-NEW22b: the Now playing card leaves as soon as the top player is back in
  // view and returns when a far-down sound plays again.
  const hasPlayer = Boolean(pickedSound);
  useEffect(() => {
    const node = playerRef.current;
    if (!node) return;
    if (typeof IntersectionObserver !== 'function') {
      const update = () => {
        const box = node.getBoundingClientRect();
        setPlayerInView(box.bottom > 0 && box.top < window.innerHeight);
      };
      update();
      window.addEventListener('scroll', update, { passive: true });
      window.addEventListener('resize', update);
      return () => {
        window.removeEventListener('scroll', update);
        window.removeEventListener('resize', update);
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (entry) setPlayerInView(entry.isIntersecting);
      },
      { threshold: 0 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasPlayer]);

  // The floating card reserves room at the bottom of the page (like the badge
  // card) so the last tile can scroll clear, and pushes the tapped tile out
  // from under itself right after it appears.
  useEffect(() => {
    const root = document.documentElement;
    if (!showNowPlaying || !playingId) {
      root.style.removeProperty('--sound-now-space');
      return;
    }
    const card = nowRef.current;
    if (!card) return;
    // The card gets taller when its words wrap (a turned tablet, a narrow
    // screen), so the room under the page follows its real height.
    const measure = () =>
      root.style.setProperty(
        '--sound-now-space',
        `${card.offsetHeight + 12}px`,
      );
    measure();
    const watcher =
      typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    watcher?.observe(card);
    if (clearTileRef.current === playingId) {
      clearTileRef.current = null;
      const tile = document.querySelector<HTMLElement>(
        `[data-sound-tile="${playingId}"]`,
      );
      if (tile) {
        const cardBox = card.getBoundingClientRect();
        const tileBox = tile.getBoundingClientRect();
        const overlap =
          tileBox.top < cardBox.bottom && tileBox.bottom > cardBox.top;
        if (overlap) {
          window.scrollBy(0, tileBox.bottom - cardBox.top + 12);
        }
      }
    }
    return () => {
      watcher?.disconnect();
      root.style.removeProperty('--sound-now-space');
    };
  }, [showNowPlaying, playingId]);

  // Leaving the tab or unmounting always stops the last call.
  useEffect(() => () => stopSoundLab(), []);

  const stopNowPlaying = () => {
    stopSoundLab();
  };

  const openGame = () => {
    if (soundMuted) return;
    playSound('tap');
    void hapticTap();
    stopSoundLab();
    setGameOpen(true);
  };

  const closeGame = () => {
    stopSoundLab();
    setGameOpen(false);
  };

  const togglePicked = () => {
    if (!pickedSound || soundMuted) return;
    setPickedId(pickedSound.id);
    toggleSoundLabWithName(
      pickedSound.id,
      soundMediaSrc(pickedSound.audio),
      pickedSound.name,
    );
  };

  const openSoundStory = (storyId: string) => {
    stopSoundLab();
    showArticle(storyId);
  };

  const ringStyle = pickedSound
    ? ({
        '--sound-duration': `${pickedSound.durationSec}s`,
      } as CSSProperties)
    : undefined;

  return (
    <div
      className="sound-lab"
      data-sound-lab
      data-sound-active={playingId ?? ''}
    >
      <header className="sound-lab__top">
        <h1 className="sound-lab__title" id="tab-title-sounds">
          {copy.tabs.sounds.title}
        </h1>
        <p className="sound-lab__blurb">{copy.tabs.sounds.blurb}</p>

        {pickedSound && (
          <div
            ref={playerRef}
            className="sound-player"
            data-sound-player
            data-sound-picked={pickedSound.id}
            data-sound-playing={pickedIsPlaying ? 'true' : 'false'}
          >
            <div className="sound-player__ring">
              <img
                className="sound-player__photo"
                src={soundMediaSrc(pickedSound.photo)}
                alt={pickedSound.photoAlt}
                width="800"
                height="533"
                loading="eager"
                decoding="async"
                style={photoFocusStyle(pickedSound)}
              />
              <svg
                key={`${pickedSound.id}-${pickedIsPlaying ? 'play' : 'idle'}`}
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 132 132"
                style={ringStyle}
              >
                <circle
                  className="sound-player__ring-track"
                  cx="66"
                  cy="66"
                  r="62"
                />
                <circle
                  className="sound-player__ring-fill"
                  data-sound-player-ring
                  cx="66"
                  cy="66"
                  r="62"
                  pathLength="1"
                  transform="rotate(-90 66 66)"
                />
              </svg>
            </div>

            <div className="sound-player__info">
              <h2 className="sound-player__name" data-sound-player-name>
                {pickedSound.name}
              </h2>
              <div
                className={`sound-player__waves${
                  pickedIsPlaying ? ' sound-player__waves--playing' : ''
                }`}
                data-sound-player-waves
                aria-hidden="true"
              >
                {WAVE_BARS.map((height, index) => (
                  <span key={index} style={{ height: `${height}px` }} />
                ))}
              </div>
              <div className="sound-player__actions">
                <button
                  type="button"
                  className="wb-btn sound-player__toggle"
                  data-sound-player-toggle
                  aria-pressed={pickedIsPlaying}
                  aria-label={
                    pickedIsPlaying
                      ? format(copy.soundsLab.stopLabel, {
                          name: pickedSound.name,
                        })
                      : format(copy.soundsLab.playLabel, {
                          name: pickedSound.name,
                        })
                  }
                  aria-describedby={
                    soundMuted ? 'sound-muted-note' : undefined
                  }
                  disabled={soundMuted}
                  onClick={togglePicked}
                >
                  {pickedIsPlaying ? (
                    <Stop weight="fill" aria-hidden="true" focusable="false" />
                  ) : (
                    <Play weight="fill" aria-hidden="true" focusable="false" />
                  )}
                  {pickedIsPlaying ? copy.soundsLab.stop : copy.soundsLab.play}
                </button>
                {pickedSound.story && STORY_IDS.has(pickedSound.story) && (
                  <button
                    type="button"
                    className="wb-btn sound-player__story"
                    data-sound-player-story
                    onClick={() => openSoundStory(pickedSound.story!)}
                  >
                    {copy.explore.openStory}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {pickedSound && (
          <p className="sound-player__fact" data-sound-player-fact>
            {pickedSound.fact}
          </p>
        )}
      </header>

      <div className="sound-lab__sheet">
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
              <p className="sound-lab__game-blurb">
                {copy.soundsGame.blurb}
              </p>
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
                          onClick={() => {
                            clearTileRef.current = sound.id;
                            setPickedId(sound.id);
                            toggleSoundLabWithName(
                              sound.id,
                              soundMediaSrc(sound.audio),
                              sound.name,
                            );
                          }}
                        >
                          <span className="sound-tile__media">
                            <span className="sound-tile__disc">
                              <img
                                className="sound-tile__photo"
                                src={soundMediaSrc(sound.photo)}
                                alt={sound.photoAlt}
                                width="800"
                                height="533"
                                loading="eager"
                                decoding="async"
                                style={photoFocusStyle(sound)}
                              />
                            </span>
                            {isPlaying && (
                              <span
                                className="sound-tile__wave"
                                data-sound-wave
                                aria-hidden="true"
                              />
                            )}
                            <span
                              className="sound-tile__action"
                              aria-hidden="true"
                            >
                              {isPlaying ? (
                                <Stop weight="fill" focusable="false" />
                              ) : (
                                <Play weight="fill" focusable="false" />
                              )}
                            </span>
                          </span>
                          <span className="sound-tile__name">
                            {sound.name}
                          </span>
                          <span
                            className="sr-only sound-tile__fact"
                            id={`sound-fact-${sound.id}`}
                          >
                            {sound.fact}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
      </div>

      {gameOpen && sounds && (
        <GuessSound
          sounds={sounds}
          soundMuted={soundMuted}
          onClose={closeGame}
        />
      )}

      {showNowPlaying &&
        playingSound &&
        createPortal(
          <aside
            ref={nowRef}
            className="sound-now"
            data-sound-now
            data-sound-now-id={playingSound.id}
            data-repaint={tint}
            aria-label={copy.soundsLab.nowPlaying}
          >
            <div className="sound-now__body">
              <h2 className="sound-now__name" data-sound-now-name>
                {playingSound.name}
              </h2>
              <p className="sound-now__fact" data-sound-now-fact>
                {playingSound.fact}
              </p>
            </div>
            <button
              type="button"
              className="wb-btn sound-now__stop"
              data-sound-now-stop
              aria-label={format(copy.soundsLab.stopLabel, {
                name: playingSound.name,
              })}
              onClick={stopNowPlaying}
            >
              <Stop weight="fill" aria-hidden="true" focusable="false" />
              {copy.soundsLab.stop}
            </button>
          </aside>,
          document.body,
        )}

      <StoryReaderOverlay
        activeArticle={activeArticle}
        storyPath={storyPath}
        readingLevel={readingLevel}
        favorites={favorites}
        readIds={readIds}
        trailReason={null}
        previousArticleId={previousArticleId}
        onToggleFavorite={toggleFavorite}
        onMarkRead={markRead}
        onMarkScholarRead={recordScholarRead}
        onOpenArticle={openNextArticle}
        onStarEarned={onStarEarned}
        onProgressChange={onProgressChange}
        onBack={stepBackArticle}
        onGoHome={onGoHome}
      />
    </div>
  );
}
