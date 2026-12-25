import {
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  ArrowLeft,
  BookOpenText,
  SpeakerHigh,
  SpeakerSlash,
} from '@phosphor-icons/react';
import { readerName } from '../content/readers';
import { copy, format } from '../i18n';
import { hapticSuccess, hapticTap } from '../platform/haptics';
import { canRateApp } from '../platform/rateApp';
import { playSound } from '../platform/sound';
import { ErrorBoundary } from './ErrorBoundary';
import { Modal } from './Modal';
import {
  ParentGateForm,
  createChallenge,
  type Challenge,
  type GateMode,
} from './ParentGateForm';
import { ParentPinPanel } from './ParentPinPanel';
import { RatePanel } from './RatePanel';
import { ReadingLogPanel } from './ReadingLogPanel';
import { ScreenTimePanel } from './ScreenTimePanel';
import {
  READING_LEVELS,
  TEXT_SIZES,
  type ReadingLevel,
  type TextSize,
} from '../storage/preferences';
import {
  LOCKOUT_MS,
  clearGateState,
  hasPin,
  loadGateState,
  saveGateState,
  verifyPin,
} from '../storage/gate';
import { clearAllWonderBookData } from '../storage/reset';
import type { ScreenTimeLimit } from '../storage/screenTime';
import type { Profile } from '../storage/profiles';

// T-FIX50: the story source list stays out of the main JS file until a
// grown-up unlocks Parents' Corner.
const CreditsPanel = lazy(() =>
  import('./CreditsPanel').then((module) => ({
    default: module.CreditsPanel,
  })),
);

// T5b-3a-3: Read Aloud voice settings stay out of the main JS bundle.
const VoicePanel = lazy(() =>
  import('./VoicePanel').then((module) => ({
    default: module.VoicePanel,
  })),
);

// T10a-3: sibling readers live behind the gate in their own small chunk.
const ReadersPanel = lazy(() =>
  import('./ReadersPanel').then((module) => ({
    default: module.ReadersPanel,
  })),
);

export type PreferencePatch = {
  readingLevel?: ReadingLevel;
  textSize?: TextSize;
  readMyselfOnly?: boolean;
};

/** Wrong answers allowed before the gate rests, and how long it stays shut. */
const MAX_WRONG_TRIES = 3;

/** Milliseconds left in the persisted rest, or 0 when the gate is open. */
function lockSecondsLeft(lockedUntil: number): number {
  const msLeft = lockedUntil - Date.now();
  return msLeft > 0 ? Math.ceil(msLeft / 1000) : 0;
}

type ParentsGateProps = {
  onClose: () => void;
  readingLevel: ReadingLevel;
  textSize: TextSize;
  soundMuted: boolean;
  readMyselfOnly: boolean;
  screenLimit: ScreenTimeLimit;
  usedSeconds: number;
  profiles: Profile[];
  activeId: string;
  onPreferencesChange: (patch: PreferencePatch) => void;
  onSoundMutedChange: (muted: boolean) => void;
  onScreenLimitChange: (limit: ScreenTimeLimit) => void;
  onLocalReset: () => void;
  onProfilesChange: () => void;
};

const SOUND_STATES = ['on', 'off'] as const;

const SOUND_ICONS = {
  on: SpeakerHigh,
  off: SpeakerSlash,
} as const;

const READ_ALOUD_STATES = ['on', 'myself'] as const;

const READ_ALOUD_ICONS = {
  on: SpeakerHigh,
  myself: BookOpenText,
} as const;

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
  const [resetArmed, setResetArmed] = useState(false);
  const [resetError, setResetError] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [attributionOpen, setAttributionOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const keepDataRef = useRef<HTMLButtonElement>(null);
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

  const locked = lockedUntil !== null;
  const activeIndex = profiles.findIndex((reader) => reader.id === activeId);
  const activeReader =
    activeIndex >= 0 ? readerName(profiles[activeIndex], activeIndex) : '';
  const manyReaders = profiles.length >= 2 && activeIndex >= 0;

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
        return;
      }
      setLockSeconds(Math.ceil(msLeft / 1000));
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  useEffect(() => {
    if (resetArmed) keepDataRef.current?.focus();
  }, [resetArmed]);

  const armReset = () => {
    playSound('tap');
    void hapticTap();
    setResetError(false);
    setResetArmed(true);
  };

  const cancelReset = () => {
    playSound('tap');
    void hapticTap();
    setResetArmed(false);
  };

  const openPrivacy = () => {
    playSound('tap');
    void hapticTap();
    setPrivacyOpen(true);
  };

  const closePrivacy = () => {
    setPrivacyOpen(false);
  };

  const openAttribution = () => {
    playSound('tap');
    void hapticTap();
    setAttributionOpen(true);
  };

  const closeAttribution = () => {
    setAttributionOpen(false);
  };

  const confirmReset = async () => {
    // Wait for saved drawings to go before the app resets, so a leftover page
    // can never re-award First Drawing right after the reset (T-FIX40).
    if (!(await clearAllWonderBookData())) {
      setResetError(true);
      setResetArmed(false);
      return;
    }
    setResetArmed(false);
    onLocalReset();
  };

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
              onClick={onClose}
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
          <>
            <p className="overlay__subtitle" id="parents-subtitle">
              {copy.parents.welcomeTitle}
            </p>
            <p className="overlay__body">{copy.parents.settingsBody}</p>

            <ErrorBoundary variant="part">
              <Suspense fallback={null}>
                <ReadersPanel
                  profiles={profiles}
                  activeId={activeId}
                  readingLevel={readingLevel}
                  onProfilesChange={onProfilesChange}
                />
              </Suspense>
            </ErrorBoundary>

            <div className="parents-prefs" data-parents-prefs>
              {manyReaders && (
                <p className="parents-prefs__reader" data-parents-settings-for>
                  {format(copy.readers.settingsFor, { name: activeReader })}
                </p>
              )}
              <fieldset className="setup__levels">
                <legend className="setup__legend">
                  {copy.parents.readingLevelLabel}
                </legend>
                <div className="setup__options">
                  {READING_LEVELS.map((level) => {
                    const levelCopy = copy.setup.levels[level];
                    const isSelected = readingLevel === level;

                    return (
                      <label
                        key={level}
                        className="setup__level"
                        data-level={level}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="parents-reading-level"
                          value={level}
                          checked={isSelected}
                          onChange={() =>
                            onPreferencesChange({ readingLevel: level })
                          }
                        />
                        <span className="setup__level-text">
                          <span className="setup__level-head">
                            <span className="setup__level-name">
                              {levelCopy.label}
                            </span>
                            <span className="setup__level-age">
                              {levelCopy.age}
                            </span>
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="setup__sizes">
                <legend className="setup__legend">
                  {copy.parents.textSizeLabel}
                </legend>
                <div className="setup__size-options">
                  {TEXT_SIZES.map((size) => {
                    const isSelected = textSize === size;

                    return (
                      <label
                        key={size}
                        className="setup__size"
                        data-size={size}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="parents-text-size"
                          value={size}
                          checked={isSelected}
                          onChange={() => onPreferencesChange({ textSize: size })}
                        />
                        <span className="setup__size-sample" aria-hidden="true">
                          Aa
                        </span>
                        <span className="setup__size-name">
                          {copy.setup.textSizes[size]}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="setup__sounds" data-parents-sounds>
                <legend className="setup__legend">
                  {copy.parents.soundLabel}
                </legend>
                <div className="setup__sound-options">
                  {SOUND_STATES.map((state) => {
                    const Icon = SOUND_ICONS[state];
                    const isSelected = (state === 'off') === soundMuted;

                    return (
                      <label
                        key={state}
                        className="setup__sound"
                        data-sound-option={state}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="parents-sound-effects"
                          value={state}
                          checked={isSelected}
                          onChange={() =>
                            onSoundMutedChange(state === 'off')
                          }
                        />
                        <span className="setup__sound-mark" aria-hidden="true">
                          <Icon weight="duotone" focusable="false" />
                        </span>
                        <span className="setup__sound-name">
                          {copy.setup.sounds[state]}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="setup__sounds" data-parents-read-aloud>
                <legend className="setup__legend">
                  {copy.parents.readAloudLabel}
                </legend>
                <div className="setup__sound-options">
                  {READ_ALOUD_STATES.map((state) => {
                    const Icon = READ_ALOUD_ICONS[state];
                    const isSelected =
                      (state === 'myself') === readMyselfOnly;

                    return (
                      <label
                        key={state}
                        className="setup__sound"
                        data-read-aloud-option={state}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="parents-read-aloud"
                          value={state}
                          checked={isSelected}
                          onChange={() =>
                            onPreferencesChange({
                              readMyselfOnly: state === 'myself',
                            })
                          }
                        />
                        <span className="setup__sound-mark" aria-hidden="true">
                          <Icon weight="duotone" focusable="false" />
                        </span>
                        <span className="setup__sound-name">
                          {state === 'on'
                            ? copy.parents.readAloudOn
                            : copy.parents.readMyselfOnly}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <p className="parents-prefs__saved">{copy.parents.saved}</p>
            </div>

            <ErrorBoundary variant="part">
              <Suspense fallback={null}>
                <VoicePanel readingLevel={readingLevel} />
              </Suspense>
            </ErrorBoundary>

            <ParentPinPanel />

            <ReadingLogPanel
              readerName={manyReaders ? activeReader : undefined}
            />

            <ScreenTimePanel
              screenLimit={screenLimit}
              usedSeconds={usedSeconds}
              onScreenLimitChange={onScreenLimitChange}
            />

            <ErrorBoundary variant="part">
              <Suspense fallback={null}>
                <CreditsPanel />
              </Suspense>
            </ErrorBoundary>

            <section
              className="parents-attribution"
              data-parents-attribution
              aria-labelledby="parents-attribution-heading"
            >
              <h3
                className="parents-attribution__title"
                id="parents-attribution-heading"
              >
                {copy.parents.attributionTitle}
              </h3>
              <p className="parents-attribution__body">
                {copy.parents.attributionBody}
              </p>
              <button
                type="button"
                className="wb-btn wb-btn--ghost parents-attribution__button"
                data-parents-attribution-button
                aria-haspopup="dialog"
                onClick={openAttribution}
              >
                {copy.parents.attributionButton}
              </button>
            </section>

            {attributionOpen && (
              <Modal
                variant="dialog"
                labelledBy="parents-attribution-title"
                describedBy="parents-attribution-subtitle"
                onClose={closeAttribution}
                panelClassName="parents-attribution__panel"
              >
                <p className="overlay__eyebrow">{copy.parents.eyebrow}</p>
                <h2 className="overlay__title" id="parents-attribution-title">
                  {copy.parents.attributionTitle}
                </h2>
                <p
                  className="overlay__subtitle"
                  id="parents-attribution-subtitle"
                >
                  {copy.parents.attributionIntro}
                </p>
                <div
                  className="parents-attribution__groups"
                  data-parents-attribution-groups
                >
                  {copy.parents.attributionGroups.map((group) => (
                    <section
                      key={group.title}
                      className="parents-attribution__group"
                      data-attribution-group={group.title}
                    >
                      <h3 className="parents-attribution__group-title">
                        {group.title}
                      </h3>
                      <ul className="parents-attribution__points">
                        {group.points.map((point) => (
                          <li key={point} className="parents-attribution__point">
                            {point}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              </Modal>
            )}

            <section
              className="parents-privacy"
              data-parents-privacy
              aria-labelledby="parents-privacy-heading"
            >
              <h3 className="parents-privacy__title" id="parents-privacy-heading">
                {copy.parents.privacyTitle}
              </h3>
              <p className="parents-privacy__body">{copy.parents.privacyBody}</p>
              <button
                type="button"
                className="wb-btn wb-btn--ghost parents-privacy__button"
                data-parents-privacy-button
                aria-haspopup="dialog"
                onClick={openPrivacy}
              >
                {copy.parents.privacyButton}
              </button>
            </section>

            {privacyOpen && (
              <Modal
                variant="dialog"
                labelledBy="parents-privacy-title"
                describedBy="parents-privacy-subtitle"
                onClose={closePrivacy}
                panelClassName="parents-privacy__panel"
              >
                <p className="overlay__eyebrow">{copy.parents.eyebrow}</p>
                <h2 className="overlay__title" id="parents-privacy-title">
                  {copy.parents.privacyTitle}
                </h2>
                <p className="overlay__subtitle" id="parents-privacy-subtitle">
                  {copy.parents.privacyIntro}
                </p>
                <ul className="parents-privacy__points" data-parents-privacy-points>
                  {copy.parents.privacyPoints.map((point) => (
                    <li key={point} className="parents-privacy__point">
                      {point}
                    </li>
                  ))}
                </ul>
              </Modal>
            )}

            {canRateApp() && <RatePanel />}

            <section
              className="parents-reset"
              data-parents-reset
              aria-labelledby="parents-reset-title"
            >
              <h3 className="parents-reset__title" id="parents-reset-title">
                {copy.parents.resetTitle}
              </h3>
              <p className="parents-reset__body">
                {manyReaders
                  ? copy.readers.resetBodyMany
                  : copy.parents.resetBody}
              </p>

              {resetError && (
                <p
                  className="parents-reset__error"
                  role="alert"
                  data-parents-reset-error
                >
                  {copy.parents.resetError}
                </p>
              )}

              {resetArmed ? (
                <div
                  className="parents-reset__confirm"
                  data-parents-reset-confirm
                >
                  <p className="parents-reset__warning" role="alert">
                    {manyReaders
                      ? copy.readers.resetConfirmMany
                      : copy.parents.resetConfirm}
                  </p>
                  <div className="parents-reset__actions">
                    <button
                      ref={keepDataRef}
                      type="button"
                      className="wb-btn wb-btn--ghost parents-reset__button"
                      data-parents-reset-cancel
                      onClick={cancelReset}
                    >
                      {copy.parents.resetCancelButton}
                    </button>
                    <button
                      type="button"
                      className="wb-btn wb-btn--gold parents-reset__button"
                      data-parents-reset-confirm-button
                      onClick={confirmReset}
                    >
                      {copy.parents.resetConfirmButton}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="wb-btn wb-btn--ghost parents-reset__button"
                  data-parents-reset-button
                  onClick={armReset}
                >
                  {copy.parents.resetButton}
                </button>
              )}
            </section>
          </>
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
