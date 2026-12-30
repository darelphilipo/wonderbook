import {
  Suspense,
  lazy,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  ArrowLeft,
  BookOpenText,
  LockKey,
  SpeakerHigh,
  SpeakerSlash,
  TextAa,
  Users,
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
import { ParentsNotices } from './ParentsNotices';
import { ParentsRow, ParentsRowPage } from './ParentsRows';
import { RatePanel } from './RatePanel';
import { ReadingLogPanel } from './ReadingLogPanel';
import { ReadingWeekChart } from './ReadingWeekChart';
import { ScreenTimePanel } from './ScreenTimePanel';
import { readingLogLastDays } from '../storage/readingLog';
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
import { MAX_PROFILES, type Profile } from '../storage/profiles';

// T-FIX50: the story source list stays out of the main JS file until a
// grown-up unlocks Parents' Corner.
const loadCreditsPanel = () =>
  import('./CreditsPanel').then((module) => ({
    default: module.CreditsPanel,
  }));
const CreditsPanel = lazy(loadCreditsPanel);

// T5b-3a-3: Read Aloud voice settings stay out of the main JS bundle.
const loadVoicePanel = () =>
  import('./VoicePanel').then((module) => ({
    default: module.VoicePanel,
  }));
const VoicePanel = lazy(loadVoicePanel);

// T10a-3: sibling readers live behind the gate in their own small chunk.
const loadReadersPanel = () =>
  import('./ReadersPanel').then((module) => ({
    default: module.ReadersPanel,
  }));
const ReadersPanel = lazy(loadReadersPanel);

/** Loads all grown-up panels together so the unlocked page never jumps. */
function preloadParentsPanels(): Promise<void> {
  return Promise.all([
    loadCreditsPanel(),
    loadVoicePanel(),
    loadReadersPanel(),
  ]).then(
    () => undefined,
    () => undefined,
  );
}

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
  const [openRow, setOpenRow] = useState<'readers' | 'text' | 'pin' | null>(
    null,
  );
  const [pinSet, setPinSet] = useState(() => hasPin());
  const [resetArmed, setResetArmed] = useState(false);
  const [resetError, setResetError] = useState(false);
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

  // Start loading the grown-up panels while the gate is still open.
  useEffect(() => {
    void preloadParentsPanels();
  }, []);

  const locked = lockedUntil !== null;
  const activeIndex = profiles.findIndex((reader) => reader.id === activeId);
  const activeReader =
    activeIndex >= 0 ? readerName(profiles[activeIndex], activeIndex) : '';
  const manyReaders = profiles.length >= 2 && activeIndex >= 0;
  const weekDays = useMemo(() => readingLogLastDays(7), []);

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
    if (!resetArmed) return;
    const keep = keepDataRef.current;
    keep?.focus();
    // Both answers must be on screen, not only the focused one.
    keep?.parentElement?.scrollIntoView({ block: 'center' });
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
      await preloadParentsPanels();
      if (!openRef.current || modeRef.current !== mode) return;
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

  const textLine = format(copy.parents.rowTextLine, {
    size: copy.setup.textSizes[textSize],
    sound: copy.setup.sounds[soundMuted ? 'off' : 'on'].toLowerCase(),
    readAloud: readMyselfOnly
      ? copy.parents.readMyselfOnly
      : copy.parents.readAloudOn,
  });
  const readersLine = format(copy.parents.rowReadersLine, {
    count: profiles.length,
    max: MAX_PROFILES,
  });

  return (
    <>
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
            <p className="overlay__subtitle" id="parents-subtitle">
              {copy.parents.welcomeTitle}
            </p>
            <p className="overlay__body">{copy.parents.settingsBody}</p>

            <ReadingWeekChart
              days={weekDays}
              title={copy.parents.weekMinutesTitle}
            />

            <div className="parents-top">
              {manyReaders && (
                <p className="parents-prefs__reader" data-parents-settings-for>
                  {format(copy.readers.settingsFor, { name: activeReader })}
                </p>
              )}
              <fieldset
                className="setup__levels parents-levels"
                data-parents-levels
              >
                <legend className="setup__legend">
                  {copy.parents.readingLevelLabel}
                </legend>
                <div className="parents-switch">
                  {READING_LEVELS.map((level) => {
                    const levelCopy = copy.setup.levels[level];
                    const isSelected = readingLevel === level;

                    return (
                      <label
                        key={level}
                        className="setup__level parents-switch__option"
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

              <ScreenTimePanel
                screenLimit={screenLimit}
                usedSeconds={usedSeconds}
                onScreenLimitChange={onScreenLimitChange}
              />
            </div>

            <div className="parents-rows" data-parents-rows>
              <ParentsRow
                id="readers"
                icon={<Users weight="bold" />}
                label={copy.parents.rowReaders}
                detail={readersLine}
                onOpen={() => setOpenRow('readers')}
              />
              <ParentsRow
                id="text"
                icon={<TextAa weight="bold" />}
                label={copy.parents.rowText}
                detail={textLine}
                onOpen={() => setOpenRow('text')}
              />
              <ParentsRow
                id="pin"
                icon={<LockKey weight="bold" />}
                label={copy.parents.rowPin}
                detail={
                  pinSet ? copy.parents.rowPinSet : copy.parents.rowPinNotSet
                }
                onOpen={() => setOpenRow('pin')}
              />
            </div>

            <ReadingLogPanel
              readerName={manyReaders ? activeReader : undefined}
            />

            <ErrorBoundary variant="part">
              <CreditsPanel />
            </ErrorBoundary>

            <ParentsNotices />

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
    {unlocked && openRow === 'readers' && (
      <ParentsRowPage
        title={copy.readers.sectionTitle}
        onClose={() => setOpenRow(null)}
      >
        <ErrorBoundary variant="part">
          <ReadersPanel
            profiles={profiles}
            activeId={activeId}
            readingLevel={readingLevel}
            onProfilesChange={onProfilesChange}
          />
        </ErrorBoundary>
      </ParentsRowPage>
    )}
    {unlocked && openRow === 'text' && (
      <ParentsRowPage
        title={copy.parents.rowText}
        onClose={() => setOpenRow(null)}
      >
        <div className="parents-prefs" data-parents-prefs>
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
                      onChange={() => onSoundMutedChange(state === 'off')}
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
                const isSelected = (state === 'myself') === readMyselfOnly;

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
          <VoicePanel readingLevel={readingLevel} />
        </ErrorBoundary>
      </ParentsRowPage>
    )}
    {unlocked && openRow === 'pin' && (
      <ParentsRowPage
        title={copy.parents.pinTitle}
        onClose={() => setOpenRow(null)}
      >
        <ParentPinPanel onPinChange={setPinSet} />
      </ParentsRowPage>
    )}
    </>
  );
}
