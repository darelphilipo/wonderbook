import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { copy, format } from '../i18n';

type Challenge = {
  a: number;
  b: number;
  answer: number;
};

function createChallenge(): Challenge {
  const a = 3 + Math.floor(Math.random() * 7);
  const b = 4 + Math.floor(Math.random() * 6);
  return { a, b, answer: a + b };
}

type ParentsGateProps = {
  onClose: () => void;
};

/**
 * Parental gate (never press-and-hold): a birth-year style math check keeps
 * kids out of Parents' Corner. Back navigation is handled by useOverlayHistory.
 */
export function ParentsGate({ onClose }: ParentsGateProps) {
  const [challenge, setChallenge] = useState<Challenge>(createChallenge);
  const [value, setValue] = useState('');
  const [wrongAttempt, setWrongAttempt] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useOverlayHistory(true, onClose);

  useEffect(() => {
    inputRef.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
      document
        .querySelector<HTMLElement>('[data-parents-trigger]')
        ?.focus();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (Number(value) === challenge.answer) {
      setWrongAttempt(false);
      setUnlocked(true);
      return;
    }
    setWrongAttempt(true);
    setValue('');
    setChallenge(createChallenge());
    inputRef.current?.focus();
  };

  return (
    <div className="overlay">
      <div
        className="overlay__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="parents-title"
        aria-describedby="parents-subtitle"
      >
        <p className="overlay__eyebrow">{copy.parents.eyebrow}</p>
        <h2 className="overlay__title" id="parents-title">
          {copy.parents.title}
        </h2>

        {unlocked ? (
          <>
            <p className="overlay__subtitle" id="parents-subtitle">
              {copy.parents.welcomeTitle}
            </p>
            <p className="overlay__body">{copy.parents.welcomeBody}</p>
            <button
              type="button"
              className="button-primary"
              onClick={onClose}
            >
              {copy.parents.close}
            </button>
          </>
        ) : (
          <>
            <p className="overlay__subtitle" id="parents-subtitle">
              {copy.parents.subtitle}
            </p>
            <form className="gate" onSubmit={handleSubmit}>
              <label className="gate__label" htmlFor="parents-answer">
                {format(copy.parents.question, {
                  a: challenge.a,
                  b: challenge.b,
                })}
              </label>
              <input
                ref={inputRef}
                id="parents-answer"
                className="gate__input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                placeholder={copy.parents.answerPlaceholder}
                aria-describedby={wrongAttempt ? 'parents-error' : undefined}
                value={value}
                onChange={(event) =>
                  setValue(event.target.value.replace(/[^0-9]/g, ''))
                }
              />
              {wrongAttempt && (
                <p className="gate__error" id="parents-error" role="alert">
                  {copy.parents.wrong}
                </p>
              )}
              <button type="submit" className="button-primary">
                {copy.parents.submit}
              </button>
            </form>
          </>
        )}

        {!unlocked && (
          <button
            type="button"
            className="button-ghost overlay__dismiss"
            onClick={onClose}
          >
            {copy.parents.close}
          </button>
        )}
      </div>
    </div>
  );
}
