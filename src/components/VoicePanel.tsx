/**
 * T5b-3a-3: Read Aloud settings in Parents' Corner.
 *
 * Shows the two tested speeds and the installed offline English voices as
 * `Voice 1`, `Voice 2` with their country. Choices save straight away through
 * `storage/voice.ts`; with nothing saved the defaults stay virtual (Explorer
 * 0.85, Scholar 1.0). With no offline voice the panel shows only a plain note.
 */
import { useEffect, useState } from 'react';
import { copy, format } from '../i18n';
import {
  getReadAloudState,
  loadOfflineVoices,
  play,
  stop,
  type ReadAloudVoice,
} from '../platform/readAloud';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import type { ReadingLevel } from '../storage/preferences';
import {
  loadVoiceSettings,
  saveVoiceSettings,
  type VoiceSettings,
  type VoiceSpeed,
} from '../storage/voice';

export const VOICE_PREVIEW_STORY_ID = 'voice-settings';

const VOICE_SPEEDS = [0.85, 1] as const;

const SPEED_COPY: Record<VoiceSpeed, string> = {
  0.85: copy.parents.voiceSpeedSlower,
  1: copy.parents.voiceSpeedNormal,
};

const COUNTRY_NAMES =
  typeof Intl !== 'undefined' && 'DisplayNames' in Intl
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

function voiceCountry(lang: string): string {
  const region = lang.split(/[-_]/)[1]?.toUpperCase() ?? '';
  if (!region) return copy.parents.voiceCountryOther;
  try {
    return COUNTRY_NAMES?.of(region) ?? copy.parents.voiceCountryOther;
  } catch {
    return copy.parents.voiceCountryOther;
  }
}

function isPreviewPlaying(): boolean {
  return getReadAloudState().storyId === VOICE_PREVIEW_STORY_ID;
}

type VoicePanelProps = {
  readingLevel: ReadingLevel;
};

export function VoicePanel({ readingLevel }: VoicePanelProps) {
  const [voices, setVoices] = useState<ReadAloudVoice[] | null>(null);
  const [settings, setSettings] = useState<VoiceSettings>(() =>
    loadVoiceSettings(readingLevel),
  );

  useEffect(() => {
    setSettings(loadVoiceSettings(readingLevel));
    if (isPreviewPlaying()) stop();
  }, [readingLevel]);

  useEffect(() => {
    let active = true;
    void loadOfflineVoices()
      .then((next) => {
        if (active) setVoices(next);
      })
      .catch(() => {
        if (active) setVoices([]);
      });
    return () => {
      active = false;
    };
  }, []);

  // Closing Parents' Corner or pressing Back stops the Try it sentence.
  useEffect(
    () => () => {
      if (isPreviewPlaying()) stop();
    },
    [],
  );

  const save = (next: VoiceSettings) => {
    setSettings(next);
    saveVoiceSettings(next);
    if (isPreviewPlaying()) stop();
  };

  const selectSpeed = (speed: VoiceSpeed) => {
    playSound('tap');
    void hapticTap();
    save({ ...settings, speed });
  };

  const selectVoice = (voiceURI: string) => {
    playSound('tap');
    void hapticTap();
    save({ ...settings, voiceURI });
  };

  const tryIt = () => {
    playSound('tap');
    void hapticTap();
    play(
      [
        {
          section: 0,
          sentence: copy.parents.voiceTryText,
          spoken: copy.parents.voiceTryText,
          kind: 'body',
        },
      ],
      0,
      { storyId: VOICE_PREVIEW_STORY_ID },
    );
  };

  const list = voices ?? [];
  const selectedVoiceURI = list.some(
    (voice) =>
      Boolean(settings.voiceURI) && voice.voiceURI === settings.voiceURI,
  )
    ? settings.voiceURI
    : (list[0]?.voiceURI ?? '');

  return (
    <section
      className="parents-voice"
      data-parents-voice
      aria-labelledby="parents-voice-title"
    >
      <h3 className="parents-voice__title" id="parents-voice-title">
        {copy.parents.voiceTitle}
      </h3>

      {voices !== null && voices.length === 0 && (
        <p
          className="parents-voice__note"
          data-parents-voice-note
          role="status"
        >
          {copy.parents.voiceNoVoice}
        </p>
      )}

      {voices !== null && voices.length > 0 && (
        <>
          <fieldset className="parents-voice__group" data-voice-speed-group>
            <legend className="setup__legend">
              {copy.parents.voiceSpeedLabel}
            </legend>
            <div className="parents-voice__options">
              {VOICE_SPEEDS.map((speed) => {
                const isSelected = settings.speed === speed;
                return (
                  <label
                    key={speed}
                    className="setup__sound parents-voice__option"
                    data-voice-speed={speed}
                    data-selected={isSelected}
                  >
                    <input
                      className="setup__radio"
                      type="radio"
                      name="parents-voice-speed"
                      value={speed}
                      checked={isSelected}
                      onChange={() => selectSpeed(speed)}
                    />
                    <span className="setup__sound-name">
                      {SPEED_COPY[speed]}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="parents-voice__group" data-voice-list>
            <legend className="setup__legend">
              {copy.parents.voicePickLabel}
            </legend>
            <div className="parents-voice__voices">
              {list.map((voice, index) => {
                const isSelected = voice.voiceURI === selectedVoiceURI;
                return (
                  <label
                    key={voice.voiceURI || `voice-${index}`}
                    className="setup__sound parents-voice__option parents-voice__voice"
                    data-voice-option={voice.voiceURI}
                    data-voice-index={index + 1}
                    data-selected={isSelected}
                  >
                    <input
                      className="setup__radio"
                      type="radio"
                      name="parents-voice-pick"
                      value={voice.voiceURI}
                      checked={isSelected}
                      onChange={() => selectVoice(voice.voiceURI)}
                    />
                    <span className="parents-voice__voice-text">
                      <span className="setup__sound-name">
                        {format(copy.parents.voiceName, {
                          number: index + 1,
                        })}
                      </span>
                      <span className="parents-voice__country">
                        {voiceCountry(voice.lang)}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <button
            type="button"
            className="wb-btn wb-btn--ghost parents-voice__try"
            data-parents-voice-try
            onClick={tryIt}
          >
            {copy.parents.voiceTry}
          </button>
        </>
      )}
    </section>
  );
}
