import { useState, type FormEvent } from 'react';
import { copy } from '../i18n';
import { hapticSuccess, hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { clearPin, hasPin, savePin } from '../storage/gate';
import { PinFields, pinPairStatus } from './PinFields';

type PinStatus = 'saved' | 'removed' | 'error' | null;

type ParentPinPanelProps = {
  onPinChange?: (isSet: boolean) => void;
};

/** Grown-up PIN setup inside Parents' Corner: set, change or remove the PIN. */
export function ParentPinPanel({ onPinChange }: ParentPinPanelProps) {
  const [pinIsSet, setPinIsSet] = useState(() => hasPin());
  const [editing, setEditing] = useState(false);
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<PinStatus>(null);
  const [removeArmed, setRemoveArmed] = useState(false);

  const pairStatus = pinPairStatus(pin, confirm);
  const pinMessage =
    pairStatus === 'partial'
      ? copy.setup.pinIncomplete
      : pairStatus === 'mismatch'
        ? copy.parents.pinMismatch
        : null;
  const saveOff = saving || pairStatus !== 'ready';

  const startEditing = () => {
    playSound('tap');
    void hapticTap();
    setPin('');
    setConfirm('');
    setStatus(null);
    setRemoveArmed(false);
    setEditing(true);
  };

  const cancelEditing = () => {
    playSound('tap');
    void hapticTap();
    setPin('');
    setConfirm('');
    setEditing(false);
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saveOff) return;
    setSaving(true);
    const ok = await savePin(pin);
    setSaving(false);
    if (!ok) {
      setStatus('error');
      return;
    }
    setPinIsSet(true);
    onPinChange?.(true);
    setPin('');
    setConfirm('');
    setEditing(false);
    setRemoveArmed(false);
    setStatus('saved');
    playSound('gate-unlock');
    void hapticSuccess();
  };

  const handleRemove = () => {
    playSound('tap');
    void hapticTap();
    if (!removeArmed) {
      setRemoveArmed(true);
      return;
    }
    clearPin();
    setPinIsSet(false);
    onPinChange?.(false);
    setPin('');
    setConfirm('');
    setEditing(false);
    setRemoveArmed(false);
    setStatus('removed');
  };

  const cancelRemove = () => {
    playSound('tap');
    void hapticTap();
    setRemoveArmed(false);
  };

  return (
    <section
      className="parents-pin"
      data-parents-pin
      aria-labelledby="parents-pin-title"
    >
      <h3 className="parents-pin__title" id="parents-pin-title">
        {copy.parents.pinTitle}
      </h3>
      <p className="parents-pin__body">{copy.parents.pinBody}</p>

      {status !== null && (
        <p
          className="parents-pin__status"
          role={status === 'error' ? 'alert' : 'status'}
          data-parents-pin-status={status}
        >
          {status === 'saved'
            ? copy.parents.pinSaved
            : status === 'removed'
              ? copy.parents.pinRemoved
              : copy.parents.pinError}
        </p>
      )}

      {editing ? (
        <form className="parents-pin__form" onSubmit={handleSave}>
          <PinFields
            idPrefix="parents-pin"
            pin={pin}
            confirm={confirm}
            describedBy={pinMessage ? 'parents-pin-message' : undefined}
            onPinChange={setPin}
            onConfirmChange={setConfirm}
          />
          {pinMessage && (
            <p
              className="parents-pin__hint"
              id="parents-pin-message"
              role="status"
            >
              {pinMessage}
            </p>
          )}
          <div className="parents-pin__actions">
            <button
              type="button"
              className="wb-btn wb-btn--ghost parents-pin__button"
              data-parents-pin-cancel
              onClick={cancelEditing}
            >
              {copy.parents.pinCancelButton}
            </button>
            <button
              type="submit"
              className="wb-btn wb-btn--gold parents-pin__button"
              data-parents-pin-save
              disabled={saveOff}
            >
              {copy.parents.pinSaveButton}
            </button>
          </div>
        </form>
      ) : pinIsSet ? (
        <div className="parents-pin__actions">
          {!removeArmed && (
            <button
              type="button"
              className="wb-btn wb-btn--ghost parents-pin__button"
              data-parents-pin-change
              onClick={startEditing}
            >
              {copy.parents.pinChangeButton}
            </button>
          )}
          <button
            type="button"
            className="wb-btn wb-btn--ghost parents-pin__button"
            data-parents-pin-remove
            data-armed={removeArmed ? 'true' : 'false'}
            onClick={handleRemove}
          >
            {removeArmed
              ? copy.parents.pinRemoveConfirm
              : copy.parents.pinRemoveButton}
          </button>
          {removeArmed && (
            <button
              type="button"
              className="wb-btn wb-btn--ghost parents-pin__button"
              data-parents-pin-remove-cancel
              onClick={cancelRemove}
            >
              {copy.parents.pinCancelButton}
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          className="wb-btn wb-btn--ghost parents-pin__button"
          data-parents-pin-set
          onClick={startEditing}
        >
          {copy.parents.pinSetButton}
        </button>
      )}
    </section>
  );
}
