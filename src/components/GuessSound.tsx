import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { ArrowLeft, Check, SpeakerHigh, X } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import {
  createGuessPicker,
  GUESS_CHOICE_COUNT,
  nextGuessRound,
  type GuessPickerState,
  type GuessRound,
} from '../content/soundGame';
import { soundMediaSrc, type SoundCard } from '../content/sounds';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  getActiveSoundLabId,
  stopSoundLab,
  subscribeSoundLab,
  toggleSoundLab,
} from '../platform/soundLab';
import { Modal } from './Modal';

type GuessSoundProps = {
  sounds: SoundCard[];
  soundMuted: boolean;
  onClose: () => void;
};

type GameState = {
  picker: GuessPickerState;
  round: GuessRound | null;
  wrongIds: string[];
  solved: boolean;
  roundNumber: number;
};

type GameAction =
  | { type: 'pick'; id: string }
  | { type: 'next'; soundIds: readonly string[] };

function startGame(soundIds: readonly string[]): GameState {
  const draw = nextGuessRound(soundIds, createGuessPicker());
  return {
    picker: draw?.next ?? createGuessPicker(),
    round: draw?.round ?? null,
    wrongIds: [],
    solved: false,
    roundNumber: 0,
  };
}

function gameReducer(state: GameState, action: GameAction): GameState {
  if (action.type === 'pick') {
    if (
      !state.round ||
      state.solved ||
      state.wrongIds.includes(action.id)
    ) {
      return state;
    }
    if (state.round.answerId === action.id) {
      return { ...state, solved: true };
    }
    return { ...state, wrongIds: [...state.wrongIds, action.id] };
  }

  const draw = nextGuessRound(action.soundIds, state.picker);
  if (!draw) return state;
  return {
    picker: draw.next,
    round: draw.round,
    wrongIds: [],
    solved: false,
    roundNumber: state.roundNumber + 1,
  };
}

/** Calm elapsed timer: counts up quietly and stops once the round is solved. */
function formatElapsed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * T7c: Guess the Sound. One mystery call plays, the kid picks from 3 photo
 * tiles, and a wrong pick only asks them to listen and try again. The calm
 * timer counts up with no limit, and every clip stops when the kid leaves.
 */
export function GuessSound({
  sounds,
  soundMuted,
  onClose,
}: GuessSoundProps) {
  const soundIds = useMemo(() => sounds.map((sound) => sound.id), [sounds]);
  const byId = useMemo(
    () => new Map(sounds.map((sound) => [sound.id, sound])),
    [sounds],
  );
  const [state, dispatch] = useReducer(gameReducer, soundIds, startGame);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const roundStartRef = useRef(Date.now());
  const feedbackRef = useRef<HTMLDivElement>(null);
  const listenRef = useRef<HTMLButtonElement>(null);
  const activeId = useSyncExternalStore(
    subscribeSoundLab,
    getActiveSoundLabId,
    getActiveSoundLabId,
  );

  const round = state.round;
  const answer = round ? byId.get(round.answerId) ?? null : null;
  const choiceSounds = round
    ? round.choiceIds
        .map((id) => byId.get(id))
        .filter((sound): sound is SoundCard => Boolean(sound))
    : [];
  const isPlaying = Boolean(
    round && activeId === round.answerId && !soundMuted,
  );
  const hasFeedback = state.solved || state.wrongIds.length > 0;

  const startClip = useCallback(
    (id: string) => {
      const sound = byId.get(id);
      if (!sound) return;
      stopSoundLab();
      toggleSoundLab(sound.id, soundMediaSrc(sound.audio));
    },
    [byId],
  );

  const close = useCallback(() => {
    playSound('tap');
    onClose();
  }, [onClose]);

  // Play the new mystery call as each round opens, and stop it on solve,
  // mute, round change or leaving the screen.
  useEffect(() => {
    if (!round || soundMuted || state.solved) {
      stopSoundLab();
      return;
    }
    startClip(round.answerId);
    return () => stopSoundLab();
  }, [round, state.roundNumber, state.solved, soundMuted, startClip]);

  useEffect(() => () => stopSoundLab(), []);

  // The calm timer starts again on each new round and stops on a right pick.
  useEffect(() => {
    roundStartRef.current = Date.now();
    setElapsedSeconds(0);
  }, [state.roundNumber]);

  useEffect(() => {
    if (state.solved) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds(
        Math.floor((Date.now() - roundStartRef.current) / 1000),
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state.roundNumber, state.solved]);

  // Keep the next Listen button focused after advancing a round.
  useEffect(() => {
    if (state.roundNumber > 0) listenRef.current?.focus({ preventScroll: true });
  }, [state.roundNumber]);

  useEffect(() => {
    if (!hasFeedback) return;
    feedbackRef.current?.scrollIntoView({ block: 'nearest' });
  }, [hasFeedback, state.solved, state.wrongIds.length]);

  if (!round || !answer || choiceSounds.length < GUESS_CHOICE_COUNT) {
    return null;
  }

  const listen = () => {
    if (soundMuted) return;
    void hapticTap();
    startClip(round.answerId);
  };

  const pick = (sound: SoundCard) => {
    if (soundMuted || state.solved || state.wrongIds.includes(sound.id)) {
      return;
    }
    void hapticTap();
    if (sound.id === round.answerId) {
      playSound('favorite-on');
      stopSoundLab();
    } else {
      playSound('gentle-try-again');
    }
    dispatch({ type: 'pick', id: sound.id });
  };

  const nextRound = () => {
    playSound('tap');
    void hapticTap();
    dispatch({ type: 'next', soundIds });
  };

  const spoken = state.solved
    ? format(copy.soundsGame.correct, { animal: answer.animal })
    : state.wrongIds.length > 0
      ? copy.soundsGame.wrong
      : '';

  return (
    <Modal
      variant="fullscreen"
      labelledBy="guess-sound-title"
      onClose={onClose}
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-guess-back
            onClick={close}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.soundsGame.back}</span>
          </button>
        </div>
      }
    >
      <div
        className="guess-sound"
        data-guess-sound
        data-guess-round={state.roundNumber}
        data-guess-solved={state.solved ? 'true' : 'false'}
      >
        <div className="guess-sound__head">
          <div className="guess-sound__heading">
            <h2
              className="overlay__title guess-sound__title"
              id="guess-sound-title"
            >
              {copy.soundsGame.title}
            </h2>
            <p className="guess-sound__intro">{copy.soundsGame.intro}</p>
          </div>
          <p className="guess-sound__timer" data-guess-timer>
            <span>{copy.soundsGame.timeLabel}</span>
            <span data-guess-time>{formatElapsed(elapsedSeconds)}</span>
          </p>
        </div>

        {soundMuted && (
          <p className="sound-lab__hint" data-guess-muted role="status">
            {copy.soundsGame.muted}
          </p>
        )}

        <div className="guess-sound__round">
          <div className="guess-sound__listen-wrap">
            <button
              ref={listenRef}
              type="button"
              className="wb-btn wb-btn--gold guess-sound__listen"
              data-guess-listen
              data-guess-playing={isPlaying ? 'true' : 'false'}
              disabled={soundMuted}
              aria-label={copy.soundsGame.listenLabel}
              onClick={listen}
            >
              <SpeakerHigh weight="fill" aria-hidden="true" focusable="false" />
              <span>{copy.soundsGame.listen}</span>
            </button>
            {isPlaying && (
              <span
                className="guess-sound__wave"
                data-guess-wave
                aria-hidden="true"
              />
            )}
          </div>

          <ul
            className="guess-sound__choices"
            aria-label={copy.soundsGame.choicesLabel}
          >
            {choiceSounds.map((sound) => {
              const isWrong = state.wrongIds.includes(sound.id);
              const isCorrect = state.solved && round.answerId === sound.id;
              return (
                <li key={sound.id}>
                  <button
                    type="button"
                    className="guess-choice"
                    data-guess-choice={sound.id}
                    data-guess-choice-state={
                      isCorrect ? 'correct' : isWrong ? 'wrong' : 'open'
                    }
                    aria-label={format(copy.soundsGame.pickLabel, {
                      animal: sound.animal,
                    })}
                    disabled={soundMuted || state.solved || isWrong}
                    onClick={() => pick(sound)}
                  >
                    <span className="guess-choice__media">
                      <img
                        className="guess-choice__photo"
                        src={soundMediaSrc(sound.photo)}
                        alt={sound.photoAlt}
                        width="800"
                        height="533"
                        loading="eager"
                        decoding="async"
                      />
                      {isCorrect && (
                        <span
                          className="guess-choice__mark guess-choice__mark--correct"
                          aria-hidden="true"
                        >
                          <Check weight="bold" focusable="false" />
                        </span>
                      )}
                      {isWrong && (
                        <span
                          className="guess-choice__mark guess-choice__mark--wrong"
                          aria-hidden="true"
                        >
                          <X weight="bold" focusable="false" />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <p
          className="sr-only"
          role="status"
          aria-live="polite"
          data-guess-announce
        >
          {spoken}
        </p>

        {hasFeedback && (
          <div
            className="guess-sound__feedback"
            data-guess-feedback
            ref={feedbackRef}
          >
            {state.solved ? (
              <>
                <p className="guess-sound__correct" data-guess-correct>
                  {format(copy.soundsGame.correct, { animal: answer.animal })}
                </p>
                <p className="guess-sound__fact">{answer.fact}</p>
                <button
                  type="button"
                  className="wb-btn wb-btn--gold guess-sound__next"
                  data-guess-next
                  onClick={nextRound}
                >
                  {copy.soundsGame.next}
                </button>
              </>
            ) : (
              <p className="guess-sound__wrong" data-guess-wrong>
                {copy.soundsGame.wrong}
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
