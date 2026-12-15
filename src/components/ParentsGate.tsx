import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { copy, format } from '../i18n';
import { hapticSuccess } from '../platform/haptics';
import { OverlayCloseButton, dismissOnBackdrop } from './OverlayChrome';
import { STARTER_ARTICLES } from '../content/explore';
import {
  READING_LEVELS,
  TEXT_SIZES,
  type ReadingLevel,
  type TextSize,
} from '../storage/preferences';

type Challenge = {
  a: number;
  b: number;
  answer: number;
};

function createChallenge(): Challenge {
  // Two-digit x single-digit multiplication is hard enough for young kids to
  // need a grown-up's help, while staying quick for adults to solve.
  const a = 12 + Math.floor(Math.random() * 8);
  const b = 3 + Math.floor(Math.random() * 6);
  return { a, b, answer: a * b };
}

type PhotoCredit = {
  article: string;
  title: string;
  author: string;
  license: string;
};

export type PreferencePatch = {
  readingLevel?: ReadingLevel;
  textSize?: TextSize;
};

const ARTICLES_CREDITS_URL = `${import.meta.env.BASE_URL}media/articles/attribution.json`;
const DISCOVERY_CREDITS_URL = `${import.meta.env.BASE_URL}media/discovery/attribution.json`;

/** Story titles keep the credit list quiet; raw Wikimedia file names stay out. */
const STORY_TITLES = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article.title]),
);

function creditStoryTitle(credit: PhotoCredit): string {
  if (credit.article === 'blue-marble') return copy.discovery.storyTitle;
  return STORY_TITLES.get(credit.article) ?? credit.title;
}

function toPhotoCredit(raw: unknown): PhotoCredit | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (
    typeof record.title !== 'string' ||
    typeof record.author !== 'string' ||
    typeof record.license !== 'string'
  ) {
    return null;
  }
  const article =
    typeof record.article === 'string'
      ? record.article
      : typeof record.file === 'string'
        ? (record.file.split('/').pop()?.replace(/\.[^.]+$/, '') ?? '')
        : '';
  if (!article) return null;
  return {
    article,
    title: record.title,
    author: record.author,
    license: record.license,
  };
}

type ParentsGateProps = {
  onClose: () => void;
  readingLevel: ReadingLevel;
  textSize: TextSize;
  onPreferencesChange: (patch: PreferencePatch) => void;
};

/**
 * Parental gate (never press-and-hold): a birth-year style math check keeps
 * kids out of Parents' Corner. Only after the sum is solved does the grown-ups
 * area open, where reading level and text size can be re-edited. Every
 * purchase, restore or review CTA belongs behind this same gate — Kid Mode
 * never renders one. Back navigation is handled by useOverlayHistory.
 */
export function ParentsGate({
  onClose,
  readingLevel,
  textSize,
  onPreferencesChange,
}: ParentsGateProps) {
  const [challenge, setChallenge] = useState<Challenge>(createChallenge);
  const [value, setValue] = useState('');
  const [wrongAttempt, setWrongAttempt] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [credits, setCredits] = useState<PhotoCredit[] | null>(null);
  const [creditsError, setCreditsError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useOverlayHistory(true, onClose);

  useEffect(() => {
    // Bundled local JSON only, and only after the gate is solved so credits
    // never load while the locked gate is on screen.
    if (!unlocked) return;
    let cancelled = false;

    const loadCredits = async () => {
      try {
        const responses = await Promise.all([
          fetch(ARTICLES_CREDITS_URL),
          fetch(DISCOVERY_CREDITS_URL),
        ]);
        for (const response of responses) {
          if (!response.ok) throw new Error(`Credits ${response.status}`);
        }
        const creditPayloads: unknown[] = await Promise.all(
          responses.map((response) => response.json()),
        );
        const [articlesData, discoveryData] = creditPayloads;
        if (!Array.isArray(articlesData)) throw new Error('Credits format');
        const rawCredits: unknown[] = [...articlesData, discoveryData];
        const parsed = rawCredits.map(toPhotoCredit);
        if (parsed.some((credit) => credit === null)) {
          throw new Error('Credits format');
        }
        if (cancelled) return;
        setCredits(parsed as PhotoCredit[]);
      } catch {
        if (!cancelled) setCreditsError(true);
      }
    };

    void loadCredits();
    return () => {
      cancelled = true;
    };
  }, [unlocked]);

  useEffect(() => {
    // Focus the panel, not the text field: auto-focusing the field pops the
    // Android keyboard and can scroll the gate's title out of view.
    const panel = panelRef.current;
    if (panel) {
      panel.scrollTop = 0;
      panel.focus({ preventScroll: true });
    }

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
    // Solving the sum swaps the gate for the settings list; start at the top.
    if (unlocked) panelRef.current?.scrollTo({ top: 0 });
  }, [unlocked]);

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
      void hapticSuccess();
      return;
    }
    setWrongAttempt(true);
    setValue('');
    setChallenge(createChallenge());
    inputRef.current?.focus();
  };

  return (
    <div className="overlay" onPointerDown={dismissOnBackdrop(onClose)}>
      <div
        ref={panelRef}
        tabIndex={-1}
        className="overlay__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="parents-title"
        aria-describedby="parents-subtitle"
      >
        <OverlayCloseButton onClose={onClose} />
        <p className="overlay__eyebrow">{copy.parents.eyebrow}</p>
        <h2 className="overlay__title" id="parents-title">
          {copy.parents.title}
        </h2>

        {unlocked ? (
          <>
            <p className="overlay__subtitle" id="parents-subtitle">
              {copy.parents.welcomeTitle}
            </p>
            <p className="overlay__body">{copy.parents.settingsBody}</p>

            <div className="parents-prefs" data-parents-prefs>
              <fieldset className="setup__levels">
                <legend className="setup__legend">
                  {copy.parents.readingLevelLabel}
                </legend>
                <div className="setup__options">
                  {READING_LEVELS.map((level) => {
                    const levelCopy = copy.setup.levels[level];
                    const isSelected = readingLevel === level;

                    return (
                      <label
                        key={level}
                        className="setup__level"
                        data-level={level}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="parents-reading-level"
                          value={level}
                          checked={isSelected}
                          onChange={() =>
                            onPreferencesChange({ readingLevel: level })
                          }
                        />
                        <span className="setup__level-text">
                          <span className="setup__level-head">
                            <span className="setup__level-name">
                              {levelCopy.label}
                            </span>
                            <span className="setup__level-age">
                              {levelCopy.age}
                            </span>
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="setup__sizes">
                <legend className="setup__legend">
                  {copy.parents.textSizeLabel}
                </legend>
                <div className="setup__size-options">
                  {TEXT_SIZES.map((size) => {
                    const isSelected = textSize === size;

                    return (
                      <label
                        key={size}
                        className="setup__size"
                        data-size={size}
                        data-selected={isSelected}
                      >
                        <input
                          className="setup__radio"
                          type="radio"
                          name="parents-text-size"
                          value={size}
                          checked={isSelected}
                          onChange={() => onPreferencesChange({ textSize: size })}
                        />
                        <span className="setup__size-sample" aria-hidden="true">
                          Aa
                        </span>
                        <span className="setup__size-name">
                          {copy.setup.textSizes[size]}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <p className="parents-prefs__saved">{copy.parents.saved}</p>
            </div>

            <details className="parents-credits" data-parents-credits>
              <summary
                className="parents-credits__summary"
                data-parents-credits-summary
              >
                <span className="parents-credits__summary-text">
                  {copy.parents.creditsTitle}
                </span>
                {credits && (
                  <span className="parents-credits__summary-count">
                    {format(copy.parents.creditsCount, {
                      count: credits.length,
                    })}
                  </span>
                )}
              </summary>

              <div className="parents-credits__panel">
                <p className="parents-credits__body">
                  {copy.parents.creditsBody}
                </p>
                {credits ? (
                  <ul className="parents-credits__list">
                    {credits.map((credit) => (
                      <li
                        key={credit.article}
                        className="parents-credits__item"
                        data-photo-credit={credit.article}
                      >
                        <span className="parents-credits__photo">
                          {creditStoryTitle(credit)}
                        </span>
                        <span className="parents-credits__meta">
                          {format(copy.parents.creditMeta, {
                            author: credit.author,
                            license: credit.license,
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="parents-credits__body" role="status">
                    {creditsError
                      ? copy.parents.creditsError
                      : copy.parents.creditsLoading}
                  </p>
                )}
              </div>
            </details>

            <button
              type="button"
              className="wb-btn wb-btn--gold overlay__dismiss"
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
              <button type="submit" className="wb-btn wb-btn--gold gate__submit">
                {copy.parents.submit}
              </button>
            </form>
          </>
        )}

        {!unlocked && (
          <button
            type="button"
            className="wb-btn wb-btn--ghost overlay__dismiss"
            onClick={onClose}
          >
            {copy.parents.close}
          </button>
        )}
      </div>
    </div>
  );
}
