import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import {
  ArrowRight,
  CheckCircle,
  CursorClick,
  SpeakerHigh,
  X,
} from '@phosphor-icons/react';
import { useSecondTap } from '../hooks/useSecondTap';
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
import { RexMascot } from './RexMascot';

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
  | { type: 'next'; sounds: readonly SoundCard[] };

function startGame(sounds: readonly SoundCard[]): GameState {
  const draw = nextGuessRound(sounds, createGuessPicker());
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

  const draw = nextGuessRound(action.sounds, state.picker);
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
  const byId = useMemo(
    () => new Map(sounds.map((sound) => [sound.id, sound])),
    [sounds],
  );
  const [state, dispatch] = useReducer(gameReducer, sounds, startGame);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const roundStartRef = useRef(Date.now());
  const feedbackRef = useRef<HTMLDivElement>(null);
  const listenRef = useRef<HTMLButtonElement>(null);
  const secondTap = useSecondTap();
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
    playSound('back');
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
    feedbackRef.current?.scrollIntoView({
      block: state.solved ? 'end' : 'nearest',
    });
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
      playSound('right');
      stopSoundLab();
    } else {
      playSound('gentle-try-again');
    }
    dispatch({ type: 'pick', id: sound.id });
  };

  const nextRound = () => {
    playSound('tap');
    void hapticTap();
    dispatch({ type: 'next', sounds });
  };

  const spoken = state.solved
    ? format(copy.soundsGame.correct, { name: answer.name })
    : state.wrongIds.length > 0
      ? copy.soundsGame.wrong
      : '';

  return (
    <Modal
      variant="fullscreen"
      labelledBy="guess-sound-title"
      onClose={onClose}
      barClassName="quiz-page__bar"
      panelClassName="quiz-page__panel guess-page__panel"
      style={{ '--cat-dark': 'var(--jewel-sounds-dark)' } as CSSProperties}
      topBar={
        <div className="guess-page__top">
          <button
            type="button"
            className="overlay__close"
            data-guess-back
            aria-label={copy.soundsGame.back}
            onClick={close}
          >
            <X weight="bold" aria-hidden="true" focusable="false" />
            <span className="sr-only">{copy.soundsGame.back}</span>
          </button>
          <p className="guess-page__timer guess-sound__timer" data-guess-timer>
            <span>{copy.soundsGame.timeLabel}</span>
            <span data-guess-time>{formatElapsed(elapsedSeconds)}</span>
          </p>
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
          <h2
            className="overlay__title guess-sound__title"
            id="guess-sound-title"
          >
            {copy.soundsGame.title}
          </h2>
          <p className="guess-sound__intro">{copy.soundsGame.intro}</p>
        </div>

        {soundMuted && (
          <p className="sound-lab__hint" data-guess-muted role="status">
            {copy.soundsGame.muted}
          </p>
        )}

        <div className="guess-sound__round">
          <div className="guess-sound__listen-col">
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
                <SpeakerHigh
                  weight="fill"
                  aria-hidden="true"
                  focusable="false"
                />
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
            <RexMascot pose="listening" className="guess-sound__rex" />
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
                      name: sound.name,
                    })}
                    disabled={soundMuted || state.solved || isWrong}
                    onClick={(event) => {
                      if (!secondTap.isSecondTap(event)) pick(sound);
                    }}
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
                    </span>
                    <span className="guess-choice__body">
                      <span className="guess-choice__name-row">
                        <span className="guess-choice__name">
                          {sound.name}
                        </span>
                        {isCorrect && (
                          <CheckCircle
                            className="guess-choice__chevron"
                            weight="fill"
                            aria-hidden="true"
                            focusable="false"
                          />
                        )}
                      </span>
                      {isWrong && (
                        <span className="reader__quiz-pick guess-choice__pick">
                          <CursorClick
                            weight="duotone"
                            aria-hidden="true"
                            focusable="false"
                          />
                          <span>{copy.explore.quizYourPick}</span>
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
                <div className="guess-sound__result-row">
                  <CheckCircle
                    className="guess-sound__result-icon guess-sound__result-icon--right"
                    weight="fill"
                    aria-hidden="true"
                    focusable="false"
                  />
                  <p
                    className="reader__quiz-result guess-sound__correct"
                    data-guess-correct
                  >
                    {format(copy.soundsGame.correct, { name: answer.name })}
                  </p>
                </div>
                <p className="reader__quiz-why guess-sound__fact">
                  {answer.fact}
                </p>
                <button
                  type="button"
                  className="wb-btn wb-btn--gold reader__quiz-next guess-sound__next"
                  data-guess-next
                  onClick={(event) => {
                    secondTap.mark(event);
                    nextRound();
                  }}
                >
                  <span>{copy.soundsGame.next}</span>
                  <ArrowRight
                    weight="bold"
                    aria-hidden="true"
                    focusable="false"
                  />
                </button>
              </>
            ) : (
              <div className="guess-sound__result-row">
                <CursorClick
                  className="guess-sound__result-icon guess-sound__result-icon--wrong"
                  weight="duotone"
                  aria-hidden="true"
                  focusable="false"
                />
                <p
                  className="reader__quiz-result guess-sound__wrong"
                  data-guess-wrong
                >
                  {copy.soundsGame.wrong}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
