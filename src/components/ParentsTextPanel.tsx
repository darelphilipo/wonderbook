import { useState, type ReactNode } from 'react';
import {
  BookOpenText,
  DeviceMobile,
  SpeakerHigh,
  SpeakerSlash,
  Vibrate,
  type Icon,
} from '@phosphor-icons/react';
import { copy } from '../i18n';
import { hapticTap, isHapticsAvailable } from '../platform/haptics';
import { TEXT_SIZES, type TextSize } from '../storage/preferences';
import { loadVibrationOff, saveVibrationOff } from '../storage/vibration';

export type ParentsPreferencePatch = {
  textSize?: TextSize;
  readMyselfOnly?: boolean;
};

const SOUND_STATES = ['on', 'off'] as const;

const SOUND_ICONS = {
  on: SpeakerHigh,
  off: SpeakerSlash,
} as const;

const VIBRATION_ICONS = {
  on: Vibrate,
  off: DeviceMobile,
} as const;

const READ_ALOUD_STATES = ['on', 'myself'] as const;

const READ_ALOUD_ICONS = {
  on: SpeakerHigh,
  myself: BookOpenText,
} as const;

type ChoiceProps = {
  kind: 'size' | 'sound';
  name: string;
  value: string;
  checked: boolean;
  attrName: string;
  label: string;
  mark: ReactNode;
  onChange: () => void;
};

/** One radio card in the text size, sound or Read Aloud fieldsets. */
function SettingsChoice({
  kind,
  name,
  value,
  checked,
  attrName,
  label,
  mark,
  onChange,
}: ChoiceProps) {
  return (
    <label
      className={kind === 'size' ? 'setup__size' : 'setup__sound'}
      {...{ [attrName]: value }}
      data-selected={checked}
    >
      <input
        className="setup__radio"
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
      />
      <span
        className={kind === 'size' ? 'setup__size-sample' : 'setup__sound-mark'}
        aria-hidden="true"
      >
        {mark}
      </span>
      <span className={kind === 'size' ? 'setup__size-name' : 'setup__sound-name'}>
        {label}
      </span>
    </label>
  );
}

type OnOffChoiceProps = {
  name: string;
  legend: string;
  off: boolean;
  attrName: string;
  icons: Record<(typeof SOUND_STATES)[number], Icon>;
  groupAttrs: Record<string, string>;
  onChange: (off: boolean) => void;
};

/** One On and Off pair: sound, or vibration. */
function OnOffChoice({
  name,
  legend,
  off,
  attrName,
  icons,
  groupAttrs,
  onChange,
}: OnOffChoiceProps) {
  return (
    <fieldset className="setup__sounds" {...groupAttrs}>
      <legend className="setup__legend">{legend}</legend>
      <div className="setup__sound-options">
        {SOUND_STATES.map((state) => {
          const StateIcon = icons[state];

          return (
            <SettingsChoice
              key={state}
              kind="sound"
              name={name}
              value={state}
              checked={(state === 'off') === off}
              attrName={attrName}
              label={copy.setup.sounds[state]}
              mark={<StateIcon weight="duotone" focusable="false" />}
              onChange={() => onChange(state === 'off')}
            />
          );
        })}
      </div>
    </fieldset>
  );
}

/** Shown only where the app can vibrate, so the switch always does something. */
function VibrationChoice() {
  const [off, setOff] = useState(loadVibrationOff);
  if (!isHapticsAvailable()) return null;
  return (
    <OnOffChoice
      name="parents-vibration"
      legend={copy.parents.vibrationLabel}
      off={off}
      attrName="data-vibration-option"
      icons={VIBRATION_ICONS}
      groupAttrs={{ 'data-parents-vibration': '' }}
      onChange={(next) => {
        saveVibrationOff(next);
        setOff(next);
        // Turning it on gives one buzz to feel; turning it off stays still.
        void hapticTap();
      }}
    />
  );
}

type ParentsTextPanelProps = {
  textSize: TextSize;
  soundMuted: boolean;
  readMyselfOnly: boolean;
  onPreferencesChange: (patch: ParentsPreferencePatch) => void;
  onSoundMutedChange: (muted: boolean) => void;
  voicePanel: ReactNode;
};

/** Text size, sound and Read Aloud choices inside the shared row page. */
export function ParentsTextPanel({
  textSize,
  soundMuted,
  readMyselfOnly,
  onPreferencesChange,
  onSoundMutedChange,
  voicePanel,
}: ParentsTextPanelProps) {
  return (
    <>
      <div className="parents-prefs" data-parents-prefs>
        <fieldset className="setup__sizes">
          <legend className="setup__legend">
            {copy.parents.textSizeLabel}
          </legend>
          <div className="setup__size-options">
            {TEXT_SIZES.map((size) => (
              <SettingsChoice
                key={size}
                kind="size"
                name="parents-text-size"
                value={size}
                checked={textSize === size}
                attrName="data-size"
                label={copy.setup.textSizes[size]}
                mark="Aa"
                onChange={() => onPreferencesChange({ textSize: size })}
              />
            ))}
          </div>
        </fieldset>

        <OnOffChoice
          name="parents-sound-effects"
          legend={copy.parents.soundLabel}
          off={soundMuted}
          attrName="data-sound-option"
          icons={SOUND_ICONS}
          groupAttrs={{ 'data-parents-sounds': '' }}
          onChange={onSoundMutedChange}
        />

        <VibrationChoice />

        <fieldset className="setup__sounds" data-parents-read-aloud>
          <legend className="setup__legend">
            {copy.parents.readAloudLabel}
          </legend>
          <div className="setup__sound-options">
            {READ_ALOUD_STATES.map((state) => {
              const StateIcon = READ_ALOUD_ICONS[state];

              return (
                <SettingsChoice
                  key={state}
                  kind="sound"
                  name="parents-read-aloud"
                  value={state}
                  checked={(state === 'myself') === readMyselfOnly}
                  attrName="data-read-aloud-option"
                  label={
                    state === 'on'
                      ? copy.parents.readAloudOn
                      : copy.parents.readMyselfOnly
                  }
                  mark={<StateIcon weight="duotone" focusable="false" />}
                  onChange={() =>
                    onPreferencesChange({
                      readMyselfOnly: state === 'myself',
                    })
                  }
                />
              );
            })}
          </div>
        </fieldset>

        <p className="parents-prefs__saved">{copy.parents.saved}</p>
      </div>

      {voicePanel}
    </>
  );
}
