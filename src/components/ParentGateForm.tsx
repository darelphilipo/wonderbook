import type { FormEvent, RefObject } from 'react';
import { copy, format } from '../i18n';

export type Challenge = {
  a: number;
  b: number;
  answer: number;
};

export type GateMode = 'sum' | 'pin';

export function createChallenge(): Challenge {
  // Two-digit x two-digit multiplication (16-29 x 12-19) is hard enough for
  // young kids to need a grown-up's help, while staying quick for adults.
  const a = 16 + Math.floor(Math.random() * 14);
  const b = 12 + Math.floor(Math.random() * 8);
  return { a, b, answer: a * b };
}

type ParentGateFormProps = {
  mode: GateMode;
  challenge: Challenge;
  value: string;
  locked: boolean;
  lockSeconds: number;
  wrongAttempt: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onForgotPin: () => void;
};

/** The compact gate form: a 4-digit PIN when one is set, or the math sum. */
export function ParentGateForm({
  mode,
  challenge,
  value,
  locked,
  lockSeconds,
  wrongAttempt,
  inputRef,
  onChange,
  onSubmit,
  onForgotPin,
}: ParentGateFormProps) {
  const isPin = mode === 'pin';
  const submitOff = locked || (isPin ? value.length !== 4 : value.trim() === '');

  return (
    <form className="gate" data-gate-locked={locked} onSubmit={onSubmit}>
      <label className="gate__label" htmlFor="parents-answer">
        {isPin
          ? copy.parents.pinPrompt
          : format(copy.parents.question, {
              a: challenge.a,
              b: challenge.b,
            })}
      </label>
      <input
        ref={inputRef}
        id="parents-answer"
        className={isPin ? 'gate__input gate__input--pin' : 'gate__input'}
        type={isPin ? 'password' : 'text'}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        placeholder={
          isPin ? copy.parents.pinPlaceholder : copy.parents.answerPlaceholder
        }
        disabled={locked}
        maxLength={isPin ? 4 : undefined}
        aria-describedby={locked || wrongAttempt ? 'parents-error' : undefined}
        value={value}
        onChange={(event) =>
          onChange(
            event.target.value
              .replace(/[^0-9]/g, '')
              .slice(0, isPin ? 4 : undefined),
          )
        }
      />
      {isPin && (
        <button
          type="button"
          className="wb-btn wb-btn--ghost gate__forgot"
          data-gate-forgot-pin
          disabled={locked}
          onClick={onForgotPin}
        >
          {copy.parents.forgotPin}
        </button>
      )}
      {locked ? (
        <p
          className="gate__error"
          id="parents-error"
          role="status"
          data-gate-lock-message
        >
          {format(copy.parents.locked, { seconds: lockSeconds })}
        </p>
      ) : (
        wrongAttempt && (
          <p className="gate__error" id="parents-error" role="alert">
            {isPin ? copy.parents.wrongPin : copy.parents.wrong}
          </p>
        )
      )}
      <button
        type="submit"
        className="wb-btn wb-btn--gold gate__submit"
        disabled={submitOff}
      >
        {copy.parents.submit}
      </button>
    </form>
  );
}
