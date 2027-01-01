import {
  Suspense,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import { loadReaderSummary, type ReaderSummary } from '../content/readerSummary';
import { copy } from '../i18n';
import { hapticSuccess, hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';
import {
  ParentGateForm,
  createChallenge,
  type Challenge,
  type GateMode,
} from './ParentGateForm';
import {
  ParentsHome,
  preloadParentsPanels,
  type ParentsHomeProps,
} from './ParentsHome';
import {
  LOCKOUT_MS,
  clearGateState,
  hasPin,
  loadGateState,
  saveGateState,
  verifyPin,
} from '../storage/gate';

export type { PreferencePatch } from './ParentsHome';

type ParentsGateProps = ParentsHomeProps & {
  onClose: () => void;
};

/** Wrong answers allowed before the gate rests, and how long it stays shut. */
const MAX_WRONG_TRIES = 3;

/** Milliseconds left in the persisted rest, or 0 when the gate is open. */
function lockSecondsLeft(lockedUntil: number): number {
  const msLeft = lockedUntil - Date.now();
  return msLeft > 0 ? Math.ceil(msLeft / 1000) : 0;
}

/**
 * Parental gate (never press-and-hold): a birth-year style math check keeps
 * kids out of Parents' Corner. Only after the sum is solved does the grown-ups
 * area open, where reading level and text size can be re-edited. Every
 * purchase, restore or review CTA belongs behind this same gate, and Kid
 * Mode never renders one. Back navigation is handled by useOverlayHistory.
 */
export function ParentsGate({
  onClose,
  readingLevel,
  textSize,
  soundMuted,
  readMyselfOnly,
  screenLimit,
  usedSeconds,
  profiles,
  activeId,
  onPreferencesChange,
  onSoundMutedChange,
  onScreenLimitChange,
  onLocalReset,
  onProfilesChange,
}: ParentsGateProps) {
  const [mode, setMode] = useState<GateMode>(() =>
    hasPin() ? 'pin' : 'sum',
  );
  const [challenge, setChallenge] = useState<Challenge>(createChallenge);
  const [value, setValue] = useState('');
  const [wrongAttempt, setWrongAttempt] = useState(false);
  const [wrongTries, setWrongTries] = useState(() => {
    const stored = loadGateState();
    return stored.lockedUntil > Date.now() ? 0 : stored.wrongAttempts;
  });
  const [lockedUntil, setLockedUntil] = useState<number | null>(() => {
    const stored = loadGateState();
    return stored.lockedUntil > Date.now() ? stored.lockedUntil : null;
  });
  const [lockSeconds, setLockSeconds] = useState(() => {
    const stored = loadGateState();
    return stored.lockedUntil > Date.now()
      ? lockSecondsLeft(stored.lockedUntil)
      : 0;
  });
  const [unlocked, setUnlocked] = useState(false);
  const [summary, setSummary] = useState<ReaderSummary | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const verifyingRef = useRef(false);
  const modeRef = useRef<GateMode>(mode);
  const openRef = useRef(true);

  // T-FIX62: an old PIN check that finishes after Forgot PIN or closing the
  // gate must stop, and its verifying lock must always clear.
  useEffect(() => {
    openRef.current = true;
    return () => {
      openRef.current = false;
      verifyingRef.current = false;
    };
  }, []);

  // Start loading the grown-up panels while the gate is still open.
  useEffect(() => {
    void preloadParentsPanels();
  }, []);

  const locked = lockedUntil !== null;

  // Count down the short rest after repeated wrong answers, then let the
  // grown-up try a fresh sum.
  useEffect(() => {
    if (lockedUntil === null) return;
    const tick = () => {
      const msLeft = lockedUntil - Date.now();
      if (msLeft <= 0) {
        clearGateState();
        setLockedUntil(null);
        setLockSeconds(0);
        setWrongAttempt(false);
        return;
      }
      setLockSeconds(Math.ceil(msLeft / 1000));
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (locked || verifyingRef.current) return;
    // T-FIX50: an empty or short answer (for example Enter with nothing typed)
    // never counts as a wrong try toward the 30 second rest.
    const answer = value.trim();
    if (answer === '') return;

    let correct = false;
    if (mode === 'pin') {
      if (!/^\d{4}$/.test(answer)) return;
      verifyingRef.current = true;
      try {
        correct = await verifyPin(answer);
      } finally {
        verifyingRef.current = false;
      }
      if (!openRef.current || modeRef.current !== 'pin') return;
    } else {
      correct = Number(answer) === challenge.answer;
    }

    if (correct) {
      setWrongAttempt(false);
      setWrongTries(0);
      clearGateState();
      setLockedUntil(null);
      const [loaded] = await Promise.all([
        loadReaderSummary(),
        preloadParentsPanels(),
      ]);
      if (!openRef.current || modeRef.current !== mode) return;
      setSummary(loaded);
      setUnlocked(true);
      playSound('gate-unlock');
      void hapticSuccess();
      return;
    }
    const tries = wrongTries + 1;
    setWrongAttempt(true);
    setValue('');
    setChallenge(createChallenge());
    playSound('gentle-try-again');
    if (tries >= MAX_WRONG_TRIES) {
      setWrongTries(0);
      const until = Date.now() + LOCKOUT_MS;
      saveGateState({ wrongAttempts: 0, lockedUntil: until });
      setLockedUntil(until);
      setLockSeconds(Math.ceil(LOCKOUT_MS / 1000));
      return;
    }
    setWrongTries(tries);
    saveGateState({ wrongAttempts: tries, lockedUntil: 0 });
    inputRef.current?.focus();
  };

  const switchToSum = () => {
    if (locked) return;
    playSound('tap');
    void hapticTap();
    modeRef.current = 'sum';
    verifyingRef.current = false;
    setMode('sum');
    setValue('');
    setWrongAttempt(false);
    setChallenge(createChallenge());
  };

  return (
    <Modal
      variant={unlocked ? 'fullscreen' : 'dialog'}
      labelledBy="parents-title"
      describedBy="parents-subtitle"
      onClose={onClose}
      resetKey={unlocked}
      panelClassName={unlocked ? undefined : 'overlay__panel--gate'}
      barClassName={unlocked ? 'reader__bar' : undefined}
      topBar={
        unlocked ? (
          <div className="reader__nav">
            <button
              type="button"
              className="wb-btn wb-btn--ghost reader__back"
              data-parents-back
              onClick={() => {
                playSound('back');
                onClose();
              }}
            >
              <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
              <span>{copy.explore.readerBack}</span>
            </button>
          </div>
        ) : undefined
      }
    >
      <p className="overlay__eyebrow">{copy.parents.eyebrow}</p>
      <h2 className="overlay__title" id="parents-title">
        {copy.parents.title}
      </h2>

      {unlocked ? (
        <Suspense fallback={null}>
          <ParentsHome
            readingLevel={readingLevel}
            textSize={textSize}
            soundMuted={soundMuted}
            readMyselfOnly={readMyselfOnly}
            screenLimit={screenLimit}
            usedSeconds={usedSeconds}
            profiles={profiles}
            activeId={activeId}
            onPreferencesChange={onPreferencesChange}
            onSoundMutedChange={onSoundMutedChange}
            onScreenLimitChange={onScreenLimitChange}
            onLocalReset={onLocalReset}
            onProfilesChange={onProfilesChange}
            summary={summary}
          />
        </Suspense>
      ) : (
        <>
          <p className="overlay__subtitle" id="parents-subtitle">
            {copy.parents.subtitle}
          </p>
          <ParentGateForm
            mode={mode}
            challenge={challenge}
            value={value}
            locked={locked}
            lockSeconds={lockSeconds}
            wrongAttempt={wrongAttempt}
            inputRef={inputRef}
            onChange={setValue}
            onSubmit={handleSubmit}
            onForgotPin={switchToSum}
          />
        </>
      )}
    </Modal>
  );
}
