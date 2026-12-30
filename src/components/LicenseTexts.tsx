import { useEffect, useRef, useState } from 'react';
import { loadLicenseText } from '../content/licenseText';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';

/** Opens every full license text in place, inside Attribution & Licenses. */
export function LicenseTexts() {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const textRef = useRef<HTMLPreElement | null>(null);

  // The tapped button is gone, so focus moves to the text in its place.
  useEffect(() => {
    if (text === null) return;
    textRef.current?.focus({ preventScroll: true });
    textRef.current?.scrollIntoView({ block: 'start' });
  }, [text]);

  if (text !== null) {
    return (
      <pre
        ref={textRef}
        tabIndex={-1}
        className="parents-licenses"
        data-license-texts
      >
        {text}
      </pre>
    );
  }

  return (
    <div className="parents-licenses__ask">
      <button
        type="button"
        className="wb-btn wb-btn--ghost"
        data-license-texts-button
        onClick={() => {
          playSound('tap');
          void hapticTap();
          setFailed(false);
          loadLicenseText().then(setText, () => setFailed(true));
        }}
      >
        {copy.parents.licenseTextsButton}
      </button>
      {failed && (
        <p className="parents-licenses__error" role="status">
          {copy.parents.licenseTextsError}
        </p>
      )}
    </div>
  );
}
