import { useEffect, useRef, useState } from 'react';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { clearAllWonderBookData } from '../storage/reset';

type ParentsResetPanelProps = {
  manyReaders: boolean;
  onLocalReset: () => void;
};

/** Two-step local data reset shown on its own Parents' Corner row page. */
export function ParentsResetPanel({
  manyReaders,
  onLocalReset,
}: ParentsResetPanelProps) {
  const [resetArmed, setResetArmed] = useState(false);
  const [resetError, setResetError] = useState(false);
  const keepDataRef = useRef<HTMLButtonElement>(null);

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

  return (
    <section
      className="parents-reset"
      data-parents-reset
      aria-label={copy.parents.resetTitle}
    >
      <p className="parents-reset__body">
        {manyReaders ? copy.readers.resetBodyMany : copy.parents.resetBody}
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
        <div className="parents-reset__confirm" data-parents-reset-confirm>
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
  );
}
