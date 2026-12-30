import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  LockKey,
  SpeakerHigh,
  SpeakerSlash,
} from '@phosphor-icons/react';
import { copy } from '../i18n';
import { STARTER_ARTICLES } from '../content/explore';
import {
  applyTextSize,
  READING_LEVELS,
  TEXT_SIZES,
  type ReadingLevel,
  type TextSize,
} from '../storage/preferences';
import { applySoundMuted, type SoundState } from '../storage/sound';
import { savePin } from '../storage/gate';
import { MAX_NAME_LENGTH } from '../storage/profiles';
import { useBarTint } from '../hooks/barTint';
import { PinFields, pinPairStatus } from './PinFields';
import { RexMascot } from './RexMascot';
import { ReaderPictureMark } from './ReaderSwitcher';
import { Modal } from './Modal';

const SOUND_STATES: SoundState[] = ['on', 'off'];

const SOUND_ICONS = {
  on: SpeakerHigh,
  off: SpeakerSlash,
} as const;

type ParentSetupProps = {
  initialNickname: string;
  initialTextSize: TextSize;
  initialSoundMuted: boolean;
  onComplete: (
    readingLevel: ReadingLevel,
    textSize: TextSize,
    soundMuted: boolean,
    nickname: string,
  ) => void;
};

/**
 * One-time grown-up setup shown before Kid Mode on first launch. It only
 * chooses a reading level, text size + sound effects and hands the device to
 * the kid. No purchases, no links, no account prompts. The choice is saved
 * locally by the caller.
 */
export function ParentSetup({
  initialNickname,
  initialTextSize,
  initialSoundMuted,
  onComplete,
}: ParentSetupProps) {
  const [nickname, setNickname] = useState(initialNickname);
  const [readingLevel, setReadingLevel] = useState<ReadingLevel | null>(null);
  const [textSize, setTextSize] = useState<TextSize>(initialTextSize);
  const [soundState, setSoundState] = useState<SoundState>(
    initialSoundMuted ? 'off' : 'on',
  );
  const soundMuted = soundState === 'off';
  const [choicesOpen, setChoicesOpen] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const choicesRef = useRef<HTMLDivElement>(null);
  const pinFieldsRef = useRef<HTMLDivElement>(null);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [pinSaveError, setPinSaveError] = useState(false);
  const tint = useBarTint();
  const pinStatus = pinOpen ? pinPairStatus(pin, confirmPin) : 'empty';
  const pinMessage = !pinOpen
    ? null
    : pinStatus === 'partial'
      ? copy.setup.pinIncomplete
      : pinStatus === 'mismatch'
        ? copy.parents.pinMismatch
        : null;
  const pinBlocked = pinMessage !== null;
  const pinBaseId = 'setup-pin';

  const closePinFields = () => {
    setPinOpen(false);
    setPin('');
    setConfirmPin('');
    setPinSaveError(false);
  };

  // Live preview: picking a size scales this card before it is handed over.
  useEffect(() => {
    applyTextSize(textSize);
  }, [textSize]);

  // Same for sound: the saved mute flag paints before the kid gets the app.
  useEffect(() => {
    applySoundMuted(soundMuted);
  }, [soundMuted]);

  // Opening More choices or the PIN boxes brings them above the fixed bottom
  // button without focusing an input, so no keyboard pops up by itself.
  useEffect(() => {
    if (!choicesOpen) return;
    const target = pinOpen ? pinFieldsRef.current : choicesRef.current;
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      target.scrollIntoView({ block: pinOpen ? 'nearest' : 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [choicesOpen, pinOpen]);

  const toggleChoices = () => {
    if (choicesOpen) {
      setChoicesOpen(false);
      // A finished PIN is kept like every other choice; a half-typed one goes.
      if (pinStatus !== 'ready') closePinFields();
    } else {
      setChoicesOpen(true);
    }
  };

  // Hand to Kid only checks the choices and opens the hand-over card. Nothing
  // is saved until Start exploring, so Back returns to setup with choices kept.
  const handleHandOff = () => {
    if (!readingLevel || pinBlocked || savingPin) return;
    setPinSaveError(false);
    setHandoffOpen(true);
  };

  const handleStart = async () => {
    if (!readingLevel || savingPin) return;
    if (pinOpen && pinStatus === 'ready') {
      setSavingPin(true);
      setPinSaveError(false);
      const saved = await savePin(pin);
      setSavingPin(false);
      if (!saved) {
        setPinSaveError(true);
        setChoicesOpen(true);
        setHandoffOpen(false);
        return;
      }
    }
    onComplete(readingLevel, textSize, soundMuted, nickname);
  };

  return (
    <>
    <main
      className="setup"
      data-parent-setup
      inert={handoffOpen ? true : undefined}
    >
      <section className="setup__card" aria-labelledby="setup-title">
        <div className="setup__hero">
          <RexMascot pose="waving" className="setup__mascot" />
          <div className="setup__intro">
            <p className="setup__eyebrow">{copy.setup.eyebrow}</p>
            <h1 className="setup__title" id="setup-title">
              {copy.setup.title}
            </h1>
            <div className="setup__facts">
              <p className="setup__fact">
                {copy.setup.stories.replace(
                  '{count}',
                  String(STARTER_ARTICLES.length),
                )}
              </p>
              <p className="setup__fact">{copy.setup.safe}</p>
            </div>
          </div>
        </div>

        <fieldset className="setup__levels">
          <legend className="setup__legend">{copy.setup.levelsLabel}</legend>
          <div className="setup__options parents-switch setup__switch">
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
                    name="reading-level"
                    value={level}
                    checked={isSelected}
                    onChange={() => setReadingLevel(level)}
                  />
                  <span className="setup__level-text">
                    <span className="setup__level-age">
                      {levelCopy.age}
                    </span>
                    <span className="setup__level-name">
                      {levelCopy.label}
                    </span>
                    <span className="setup__level-note">
                      {levelCopy.note}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="setup__who">
          <h2 className="setup__legend">{copy.readers.title}</h2>
          <label className="reader-form__label" htmlFor="setup-nickname">
            {copy.setup.nicknameLabel}
          </label>
          <input
            id="setup-nickname"
            className="reader-form__input"
            data-setup-nickname
            type="text"
            value={nickname}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            aria-describedby="setup-nickname-hint"
            onChange={(event) => setNickname(event.target.value)}
          />
          <p className="reader-form__hint" id="setup-nickname-hint">
            {copy.readers.nameHint}
          </p>
        </div>

        <div
          className="setup__choices"
          data-setup-choices
          data-choices-open={choicesOpen}
          ref={choicesRef}
        >
          <button
            type="button"
            className="wb-btn wb-btn--ghost setup__choices-toggle"
            data-setup-choices-toggle
            aria-expanded={choicesOpen}
            aria-controls="setup-choices"
            onClick={toggleChoices}
          >
            {choicesOpen ? copy.setup.choicesClose : copy.setup.choicesOpen}
          </button>
          {choicesOpen && (
            <div className="setup__choices-body" id="setup-choices">
              <fieldset className="setup__sizes">
                <legend className="setup__legend">
                  {copy.setup.textSizeLabel}
                </legend>
                <div className="setup__size-options parents-switch setup__switch">
                  {TEXT_SIZES.map((size) => {
                    const isSelected = textSize === size;

                    return (
                      <label
                        key={size}
                        className="setup__size parents-switch__option"
                        data-size={size}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="text-size"
                          value={size}
                          checked={isSelected}
                          onChange={() => setTextSize(size)}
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

              <fieldset className="setup__sounds">
                <legend className="setup__legend">
                  {copy.setup.soundLabel}
                </legend>
                <div className="setup__sound-options parents-switch setup__switch">
                  {SOUND_STATES.map((state) => {
                    const Icon = SOUND_ICONS[state];
                    const isSelected = soundState === state;

                    return (
                      <label
                        key={state}
                        className="setup__sound parents-switch__option"
                        data-sound-option={state}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="sound-effects"
                          value={state}
                          checked={isSelected}
                          onChange={() => setSoundState(state)}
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

              <fieldset
                className="setup__pin"
                data-setup-pin
                data-pin-open={pinOpen}
              >
                {pinOpen ? (
                  <>
                    <legend className="setup__legend">
                      {copy.setup.pinLabel}
                    </legend>
                    <p className="setup__pin-hint" id={`${pinBaseId}-hint`}>
                      {copy.setup.pinHint}
                    </p>
                    <div className="setup__pin-fields" ref={pinFieldsRef}>
                      <PinFields
                        idPrefix={pinBaseId}
                        pin={pin}
                        confirm={confirmPin}
                        newLabel={copy.setup.pinNewLabel}
                        confirmLabel={copy.parents.pinConfirmLabel}
                        describedBy={
                          pinMessage
                            ? `${pinBaseId}-message`
                            : `${pinBaseId}-hint`
                        }
                        onPinChange={(next) => {
                          setPin(next);
                          setPinSaveError(false);
                        }}
                        onConfirmChange={(next) => {
                          setConfirmPin(next);
                          setPinSaveError(false);
                        }}
                      />
                    </div>
                    {pinMessage && (
                      <p
                        className="setup__pin-message"
                        id={`${pinBaseId}-message`}
                        role="status"
                      >
                        {pinMessage}
                      </p>
                    )}
                    {pinSaveError && (
                      <p className="setup__pin-message" role="alert">
                        {copy.parents.pinError}
                      </p>
                    )}
                    <button
                      type="button"
                      className="wb-btn wb-btn--ghost setup__pin-toggle"
                      data-setup-pin-toggle
                      aria-expanded="true"
                      onClick={closePinFields}
                    >
                      {copy.setup.pinClose}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="wb-btn wb-btn--ghost setup__pin-toggle"
                    data-setup-pin-toggle
                    aria-expanded="false"
                    onClick={() => setPinOpen(true)}
                  >
                    {copy.setup.pinAdd}
                  </button>
                )}
              </fieldset>
            </div>
          )}
        </div>
      </section>
      <footer className="setup__footer" data-repaint={tint}>
        {!readingLevel && (
          <p className="setup__age-hint" data-setup-age-hint>
            {copy.setup.pickAge}
          </p>
        )}
        <button
          type="button"
          className="wb-btn wb-btn--gold setup__cta"
          disabled={!readingLevel || pinBlocked || savingPin}
          onClick={handleHandOff}
        >
          {copy.setup.cta}
          <ArrowRight weight="bold" aria-hidden="true" />
        </button>
      </footer>
    </main>
    {handoffOpen && (
      <Modal
        variant="dialog"
        labelledBy="setup-handoff-title"
        describedBy="setup-handoff-intro"
        onClose={() => setHandoffOpen(false)}
        panelClassName="setup-handoff-panel"
      >
        <div className="setup-handoff" data-setup-handoff>
          <h2
            className="overlay__title setup-handoff__title"
            id="setup-handoff-title"
          >
            {copy.setup.handoff.title}
          </h2>
          <p
            className="overlay__body setup-handoff__intro"
            id="setup-handoff-intro"
          >
            {copy.setup.handoff.intro}
          </p>
          <div className="setup-handoff__steps">
            <div className="setup-handoff__step">
              <span
                className="wb-medallion reader-picture--paw setup-handoff__icon"
                aria-hidden="true"
              >
                <ReaderPictureMark picture="paw" />
              </span>
              <span className="setup-handoff__text">
                {copy.setup.handoff.stepPaw}
              </span>
            </div>
            <div className="setup-handoff__step">
              <span
                className="wb-medallion setup-handoff__icon setup-handoff__icon--lock"
                aria-hidden="true"
              >
                <LockKey weight="fill" />
              </span>
              <span className="setup-handoff__text">
                {copy.setup.handoff.stepLock}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="wb-btn wb-btn--gold overlay__dismiss setup-handoff__start"
            data-setup-handoff-start
            disabled={savingPin}
            onClick={() => void handleStart()}
          >
            {copy.setup.handoff.start}
          </button>
        </div>
      </Modal>
    )}
    </>
  );
}
