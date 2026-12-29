import { createContext, useContext } from 'react';
import { copy } from '../i18n';

/** Turns the app sound on from anywhere. `App` gives the real switch. */
export const TurnSoundOnContext = createContext<() => void>(() => {});

/**
 * The button beside a "Sound is off." line. The sound switch lives in My
 * Trophies, so a kid in Sound Lab or a story can turn it on right there.
 */
export function TurnSoundOnButton() {
  const turnSoundOn = useContext(TurnSoundOnContext);
  return (
    <button
      type="button"
      className="wb-btn wb-btn--ghost sound-off__button"
      data-turn-sound-on
      onClick={turnSoundOn}
    >
      {copy.sound.turnOn}
    </button>
  );
}
