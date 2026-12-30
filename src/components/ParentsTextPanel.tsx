import type { ReactNode } from 'react';
import {
  BookOpenText,
  SpeakerHigh,
  SpeakerSlash,
} from '@phosphor-icons/react';
import { copy } from '../i18n';
import { TEXT_SIZES, type TextSize } from '../storage/preferences';

export type ParentsPreferencePatch = {
  textSize?: TextSize;
  readMyselfOnly?: boolean;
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

        <fieldset className="setup__sounds" data-parents-sounds>
          <legend className="setup__legend">
            {copy.parents.soundLabel}
          </legend>
          <div className="setup__sound-options">
            {SOUND_STATES.map((state) => {
              const Icon = SOUND_ICONS[state];

              return (
                <SettingsChoice
                  key={state}
                  kind="sound"
                  name="parents-sound-effects"
                  value={state}
                  checked={(state === 'off') === soundMuted}
                  attrName="data-sound-option"
                  label={copy.setup.sounds[state]}
                  mark={<Icon weight="duotone" focusable="false" />}
                  onChange={() => onSoundMutedChange(state === 'off')}
                />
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
                  mark={<Icon weight="duotone" focusable="false" />}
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
