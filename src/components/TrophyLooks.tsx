import { CheckCircle } from '@phosphor-icons/react';
import { THEMES, type ThemeId } from '../content/themes';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';

/**
 * T-PREP5a: Pick a look picker moved out of MyTrophies.
 * Shows the two looks and calls back when a kid picks one.
 */
export function TrophyLooks({
  theme,
  onThemeChange,
}: {
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
}) {
  return (
    <div
      className="trophies__look"
      data-theme-picker
      role="group"
      aria-labelledby="trophies-look-label"
    >
      <p className="trophies__about-label" id="trophies-look-label">
        {copy.themes.pick}
      </p>
      <div className="trophies__look-options">
        {THEMES.map((entry) => {
          const picked = theme === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              className="trophies__look-option"
              data-theme-option={entry.id}
              aria-pressed={picked}
              onClick={() => {
                playSound('tap');
                void hapticTap();
                onThemeChange(entry.id);
              }}
            >
              <span
                className="trophies__look-preview"
                data-theme-preview={entry.id}
                aria-hidden="true"
              />
              <span className="trophies__look-name">
                {copy.themes[entry.nameKey]}
              </span>
              {picked && (
                <span
                  className="trophies__look-check"
                  data-theme-check={entry.id}
                  aria-hidden="true"
                >
                  <CheckCircle weight="fill" focusable="false" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
