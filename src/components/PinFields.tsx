import { copy } from '../i18n';

export type PinPairStatus = 'empty' | 'partial' | 'mismatch' | 'ready';

export function onlyDigits(value: string): string {
  return value.replace(/[^0-9]/g, '').slice(0, 4);
}

/** Shared PIN pair rules for setup and Parents' Corner. */
export function pinPairStatus(pin: string, confirm: string): PinPairStatus {
  if (pin.length === 0 && confirm.length === 0) return 'empty';
  if (pin.length !== 4 || confirm.length !== 4) return 'partial';
  return pin === confirm ? 'ready' : 'mismatch';
}

type PinFieldsProps = {
  idPrefix: string;
  pin: string;
  confirm: string;
  newLabel?: string;
  confirmLabel?: string;
  describedBy?: string;
  onPinChange: (value: string) => void;
  onConfirmChange: (value: string) => void;
};

/** One shared pair of 4-digit PIN boxes, used at setup and in Parents' Corner. */
export function PinFields({
  idPrefix,
  pin,
  confirm,
  newLabel = copy.parents.pinNewLabel,
  confirmLabel = copy.parents.pinConfirmLabel,
  describedBy,
  onPinChange,
  onConfirmChange,
}: PinFieldsProps) {
  const newId = `${idPrefix}-new`;
  const confirmId = `${idPrefix}-confirm`;

  return (
    <>
      <label className="parents-pin__label" htmlFor={newId}>
        {newLabel}
      </label>
      <input
        id={newId}
        className="gate__input gate__input--pin"
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={4}
        aria-describedby={describedBy}
        value={pin}
        onChange={(event) => onPinChange(onlyDigits(event.target.value))}
      />
      <label className="parents-pin__label" htmlFor={confirmId}>
        {confirmLabel}
      </label>
      <input
        id={confirmId}
        className="gate__input gate__input--pin"
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={4}
        aria-describedby={describedBy}
        value={confirm}
        onChange={(event) => onConfirmChange(onlyDigits(event.target.value))}
      />
    </>
  );
}
