import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { hapticSuccess, hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';
import { STARTER_ARTICLES } from '../content/explore';
import { STORY_TEXT_CREDITS } from '../content/storyCredits';
import {
  calculateProgress,
  evaluateBadges,
  loadBadgeDates,
  loadProgressSnapshot,
  visibleBadges,
} from '../content/progress';
import {
  READING_LEVELS,
  TEXT_SIZES,
  type ReadingLevel,
  type TextSize,
} from '../storage/preferences';
import {
  LOCKOUT_MS,
  clearGateState,
  loadGateState,
  saveGateState,
} from '../storage/gate';
import { readingLogLastDays } from '../storage/readingLog';
import { clearNotebookPages } from '../storage/notebookPages';
import {
  SCREEN_TIME_LIMITS,
  type ScreenTimeLimit,
} from '../storage/screenTime';

type Challenge = {
  a: number;
  b: number;
  answer: number;
};

function createChallenge(): Challenge {
  // Two-digit x two-digit multiplication (16-29 x 12-19) is hard enough for
  // young kids to need a grown-up's help, while staying quick for adults.
  const a = 16 + Math.floor(Math.random() * 14);
  const b = 12 + Math.floor(Math.random() * 8);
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

type ParentsSummary = {
  badgesEarned: number;
  badgeTotal: number;
  stories: number;
  stars: number;
  cards: number;
  drawings: number;
  days: number;
};

/** Wrong answers allowed before the gate rests, and how long it stays shut. */
const MAX_WRONG_TRIES = 3;

/** Milliseconds left in the persisted rest, or 0 when the gate is open. */
function lockSecondsLeft(lockedUntil: number): number {
  const msLeft = lockedUntil - Date.now();
  return msLeft > 0 ? Math.ceil(msLeft / 1000) : 0;
}

const ARTICLES_CREDITS_URL = `${import.meta.env.BASE_URL}media/articles/attribution.json`;
const DISCOVERY_CREDITS_URL = `${import.meta.env.BASE_URL}media/discovery/attribution.json`;

/** Story titles keep the credit list quiet; raw Wikimedia file names stay out. */
const STORY_TITLES = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article.title]),
);

function creditStoryTitle(credit: PhotoCredit): string {
  if (credit.article === 'blue-marble') return copy.discovery.storyTitle;
  return STORY_TITLES.get(credit.article) ?? credit.article;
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
  screenLimit: ScreenTimeLimit;
  usedSeconds: number;
  onPreferencesChange: (patch: PreferencePatch) => void;
  onScreenLimitChange: (limit: ScreenTimeLimit) => void;
  onLocalReset: () => void;
};

/** Every saved WonderBook key uses this prefix; unrelated keys stay untouched. */
const LOCAL_DATA_PREFIX = 'wonderbook.';

/**
 * Removes every locally saved WonderBook record. Collects keys first so
 * removing while walking storage never skips an entry, and reports failure
 * when the WebView blocks storage.
 */
function clearLocalData(): boolean {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key !== null && key.startsWith(LOCAL_DATA_PREFIX)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * Parental gate (never press-and-hold): a birth-year style math check keeps
 * kids out of Parents' Corner. Only after the sum is solved does the grown-ups
 * area open, where reading level and text size can be re-edited. Every
 * purchase, restore or review CTA belongs behind this same gate, and Kid
 * Mode never renders one. Back navigation is handled by useOverlayHistory.
 */
export function ParentsGate({
  onClose,
  readingLevel,
  textSize,
  screenLimit,
  usedSeconds,
  onPreferencesChange,
  onScreenLimitChange,
  onLocalReset,
}: ParentsGateProps) {
  const [challenge, setChallenge] = useState<Challenge>(createChallenge);
  const [value, setValue] = useState('');
  const [wrongAttempt, setWrongAttempt] = useState(false);
  const [wrongTries, setWrongTries] = useState(() => {
    const stored = loadGateState();
    return stored.lockedUntil > Date.now() ? 0 : stored.wrongAttempts;
  });
  const [lockedUntil, setLockedUntil] = useState<number | null>(() => {
    const stored = loadGateState();
    return stored.lockedUntil > Date.now() ? stored.lockedUntil : null;
  });
  const [lockSeconds, setLockSeconds] = useState(() => {
    const stored = loadGateState();
    return stored.lockedUntil > Date.now()
      ? lockSecondsLeft(stored.lockedUntil)
      : 0;
  });
  const [unlocked, setUnlocked] = useState(false);
  const [credits, setCredits] = useState<PhotoCredit[] | null>(null);
  const [creditsError, setCreditsError] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  const [resetError, setResetError] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [attributionOpen, setAttributionOpen] = useState(false);
  const [summary, setSummary] = useState<ParentsSummary | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const keepDataRef = useRef<HTMLButtonElement>(null);

  const locked = lockedUntil !== null;

  // Read the 7-day log only once the gate is solved; nothing loads before.
  const logDays = useMemo(
    () => (unlocked ? readingLogLastDays(7) : []),
    [unlocked],
  );

  // Badge and stats summary is read-only: no badge dates are saved here.
  useEffect(() => {
    if (!unlocked) {
      setSummary(null);
      return;
    }
    let cancelled = false;
    const loadSummary = async () => {
      const stats = calculateProgress(await loadProgressSnapshot());
      const visible = visibleBadges(
        evaluateBadges(stats, loadBadgeDates()),
      );
      if (cancelled) return;
      setSummary({
        badgesEarned: visible.earned,
        badgeTotal: visible.total,
        stories: stats.stories.total,
        stars: stats.quizStars,
        cards: stats.factCards,
        drawings: stats.drawings,
        days: stats.daysExplored,
      });
    };
    void loadSummary().catch(() => {
      if (!cancelled) setSummary(null);
    });
    return () => {
      cancelled = true;
    };
  }, [unlocked]);
  const logToday = logDays.length > 0 ? logDays[logDays.length - 1] : null;
  const logMaxMinutes = Math.max(1, ...logDays.map((day) => day.minutes));
  const remainingMinutes =
    screenLimit > 0
      ? Math.max(0, Math.ceil((screenLimit * 60 - usedSeconds) / 60))
      : 0;

  // Count down the short rest after repeated wrong answers, then let the
  // grown-up try a fresh sum.
  useEffect(() => {
    if (lockedUntil === null) return;
    const tick = () => {
      const msLeft = lockedUntil - Date.now();
      if (msLeft <= 0) {
        clearGateState();
        setLockedUntil(null);
        setLockSeconds(0);
        return;
      }
      setLockSeconds(Math.ceil(msLeft / 1000));
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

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
        // One bad entry must never hide the valid photo credits around it.
        const parsed = rawCredits
          .map(toPhotoCredit)
          .filter((credit): credit is PhotoCredit => credit !== null);
        if (parsed.length === 0) throw new Error('Credits format');
        if (cancelled) return;
        setCredits(parsed);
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
    if (resetArmed) keepDataRef.current?.focus();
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

  const openPrivacy = () => {
    playSound('tap');
    void hapticTap();
    setPrivacyOpen(true);
  };

  const closePrivacy = () => {
    setPrivacyOpen(false);
  };

  const openAttribution = () => {
    playSound('tap');
    void hapticTap();
    setAttributionOpen(true);
  };

  const closeAttribution = () => {
    setAttributionOpen(false);
  };

  const confirmReset = async () => {
    if (!clearLocalData()) {
      setResetError(true);
      setResetArmed(false);
      return;
    }
    setResetArmed(false);
    // Saved Field Notebook drawings live in IndexedDB, outside localStorage.
    // Wait for them to go before the app resets, so a leftover page can never
    // re-award First Drawing right after the reset (T-FIX40).
    try {
      await clearNotebookPages();
    } finally {
      onLocalReset();
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (locked) return;
    if (Number(value) === challenge.answer) {
      setWrongAttempt(false);
      setWrongTries(0);
      clearGateState();
      setLockedUntil(null);
      setUnlocked(true);
      playSound('gate-unlock');
      void hapticSuccess();
      return;
    }
    const tries = wrongTries + 1;
    setWrongAttempt(true);
    setValue('');
    setChallenge(createChallenge());
    playSound('gentle-try-again');
    if (tries >= MAX_WRONG_TRIES) {
      setWrongTries(0);
      const until = Date.now() + LOCKOUT_MS;
      saveGateState({ wrongAttempts: 0, lockedUntil: until });
      setLockedUntil(until);
      setLockSeconds(Math.ceil(LOCKOUT_MS / 1000));
      return;
    }
    setWrongTries(tries);
    saveGateState({ wrongAttempts: tries, lockedUntil: 0 });
    inputRef.current?.focus();
  };

  return (
    <Modal
      variant={unlocked ? 'fullscreen' : 'dialog'}
      labelledBy="parents-title"
      describedBy="parents-subtitle"
      onClose={onClose}
      resetKey={unlocked}
      panelClassName={unlocked ? undefined : 'overlay__panel--gate'}
      barClassName={unlocked ? 'reader__bar' : undefined}
      topBar={
        unlocked ? (
          <div className="reader__nav">
            <button
              type="button"
              className="wb-btn wb-btn--ghost reader__back"
              data-parents-back
              onClick={onClose}
            >
              <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
              <span>{copy.explore.readerBack}</span>
            </button>
          </div>
        ) : undefined
      }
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

            <section
              className="parents-log"
              data-parents-log
              aria-labelledby="parents-log-title"
            >
              <h3 className="parents-log__title" id="parents-log-title">
                {copy.parents.readingLogTitle}
              </h3>
              <p className="parents-log__body">{copy.parents.readingLogBody}</p>
              <p className="parents-log__today" data-parents-log-today>
                {format(copy.parents.readingLogToday, {
                  minutes: logToday?.minutes ?? 0,
                })}
              </p>
              <ul className="parents-log__bars">
                {logDays.map((day) => {
                  const dayName = copy.parents.readingLogDays[day.dayIndex];
                  const height =
                    day.minutes > 0
                      ? Math.max(8, Math.round((day.minutes / logMaxMinutes) * 100))
                      : 4;
                  return (
                    <li
                      key={day.dateKey}
                      className="parents-log__day"
                      data-log-bar={day.dateKey}
                      data-minutes={day.minutes}
                    >
                      <span className="parents-log__track" aria-hidden="true">
                        <span
                          className="parents-log__fill"
                          style={{ height: `${height}%` }}
                        />
                      </span>
                      <span className="parents-log__count" aria-hidden="true">
                        {day.minutes}
                      </span>
                      <span className="parents-log__label" aria-hidden="true">
                        {dayName}
                      </span>
                      <span className="sr-only">
                        {format(copy.parents.readingLogBar, {
                          day: dayName,
                          minutes: day.minutes,
                        })}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {summary && (
                <div className="parents-log__summary" data-parents-summary>
                  <h4 className="parents-log__summary-title">
                    {copy.parents.summaryTitle}
                  </h4>
                  <p
                    className="parents-log__summary-badges"
                    data-parents-summary-badges
                  >
                    {format(copy.parents.summaryBadges, {
                      earned: summary.badgesEarned,
                      total: summary.badgeTotal,
                    })}
                  </p>
                  <dl className="parents-log__stats">
                    {(
                      [
                        [
                          'stories',
                          copy.parents.statStories,
                          summary.stories,
                        ],
                        ['stars', copy.parents.statStars, summary.stars],
                        ['cards', copy.parents.statCards, summary.cards],
                        [
                          'drawings',
                          copy.parents.statDrawings,
                          summary.drawings,
                        ],
                        ['days', copy.parents.statDays, summary.days],
                      ] as const
                    ).map(([key, label, value]) => (
                      <div
                        className="parents-log__stat"
                        key={key}
                        data-parents-stat={key}
                      >
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </section>

            <section
              className="parents-timer"
              data-parents-timer
              aria-labelledby="parents-timer-title"
            >
              <h3 className="parents-timer__title" id="parents-timer-title">
                {copy.parents.screenTimeTitle}
              </h3>
              <p className="parents-timer__body">{copy.parents.screenTimeBody}</p>
              <div
                className="parents-timer__options"
                role="group"
                aria-label={copy.parents.screenTimeTitle}
              >
                {SCREEN_TIME_LIMITS.map((limit) => (
                  <button
                    key={limit}
                    type="button"
                    className="wb-btn wb-btn--ghost parents-timer__option"
                    data-parents-limit={limit}
                    data-selected={screenLimit === limit}
                    aria-pressed={screenLimit === limit}
                    onClick={() => {
                      playSound('tap');
                      void hapticTap();
                      onScreenLimitChange(limit);
                    }}
                  >
                    {limit === 0
                      ? copy.parents.screenTimeOff
                      : format(copy.parents.screenTimeMinutes, {
                          minutes: limit,
                        })}
                  </button>
                ))}
              </div>
              <p
                className="parents-timer__status"
                data-parents-timer-status
                aria-live="polite"
              >
                {screenLimit === 0
                  ? copy.parents.screenTimeOffNote
                  : format(copy.parents.screenTimeRemaining, {
                      minutes: remainingMinutes,
                    })}
              </p>
            </section>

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

                {/* Story text stays a plain credit list: no links, no buttons. */}
                <section
                  className="parents-credits__story"
                  data-parents-story-credits
                  aria-labelledby="parents-story-credits-heading"
                >
                  <h3
                    className="parents-credits__story-title"
                    id="parents-story-credits-heading"
                  >
                    {copy.parents.storyCreditsTitle}
                  </h3>
                  <p className="parents-credits__body">
                    {copy.parents.storyCreditsBody}
                  </p>
                  <ul className="parents-credits__list">
                    {STORY_TEXT_CREDITS.map((entry) => (
                      <li
                        key={entry.id}
                        className="parents-credits__item"
                        data-story-credit={entry.id}
                      >
                        <span className="parents-credits__photo">
                          {entry.title}
                        </span>
                        <span className="parents-credits__meta">
                          {format(copy.parents.storyCreditsMeta, {
                            article: entry.source,
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </details>

            <section
              className="parents-attribution"
              data-parents-attribution
              aria-labelledby="parents-attribution-heading"
            >
              <h3
                className="parents-attribution__title"
                id="parents-attribution-heading"
              >
                {copy.parents.attributionTitle}
              </h3>
              <p className="parents-attribution__body">
                {copy.parents.attributionBody}
              </p>
              <button
                type="button"
                className="wb-btn wb-btn--ghost parents-attribution__button"
                data-parents-attribution-button
                aria-haspopup="dialog"
                onClick={openAttribution}
              >
                {copy.parents.attributionButton}
              </button>
            </section>

            {attributionOpen && (
              <Modal
                variant="dialog"
                labelledBy="parents-attribution-title"
                describedBy="parents-attribution-subtitle"
                onClose={closeAttribution}
                panelClassName="parents-attribution__panel"
              >
                <p className="overlay__eyebrow">{copy.parents.eyebrow}</p>
                <h2 className="overlay__title" id="parents-attribution-title">
                  {copy.parents.attributionTitle}
                </h2>
                <p
                  className="overlay__subtitle"
                  id="parents-attribution-subtitle"
                >
                  {copy.parents.attributionIntro}
                </p>
                <div
                  className="parents-attribution__groups"
                  data-parents-attribution-groups
                >
                  {copy.parents.attributionGroups.map((group) => (
                    <section
                      key={group.title}
                      className="parents-attribution__group"
                      data-attribution-group={group.title}
                    >
                      <h3 className="parents-attribution__group-title">
                        {group.title}
                      </h3>
                      <ul className="parents-attribution__points">
                        {group.points.map((point) => (
                          <li key={point} className="parents-attribution__point">
                            {point}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
                <button
                  type="button"
                  className="wb-btn wb-btn--gold overlay__dismiss"
                  data-parents-attribution-close
                  onClick={closeAttribution}
                >
                  {copy.parents.attributionClose}
                </button>
              </Modal>
            )}

            <section
              className="parents-privacy"
              data-parents-privacy
              aria-labelledby="parents-privacy-heading"
            >
              <h3 className="parents-privacy__title" id="parents-privacy-heading">
                {copy.parents.privacyTitle}
              </h3>
              <p className="parents-privacy__body">{copy.parents.privacyBody}</p>
              <button
                type="button"
                className="wb-btn wb-btn--ghost parents-privacy__button"
                data-parents-privacy-button
                aria-haspopup="dialog"
                onClick={openPrivacy}
              >
                {copy.parents.privacyButton}
              </button>
            </section>

            {privacyOpen && (
              <Modal
                variant="dialog"
                labelledBy="parents-privacy-title"
                describedBy="parents-privacy-subtitle"
                onClose={closePrivacy}
                panelClassName="parents-privacy__panel"
              >
                <p className="overlay__eyebrow">{copy.parents.eyebrow}</p>
                <h2 className="overlay__title" id="parents-privacy-title">
                  {copy.parents.privacyTitle}
                </h2>
                <p className="overlay__subtitle" id="parents-privacy-subtitle">
                  {copy.parents.privacyIntro}
                </p>
                <ul className="parents-privacy__points" data-parents-privacy-points>
                  {copy.parents.privacyPoints.map((point) => (
                    <li key={point} className="parents-privacy__point">
                      {point}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="wb-btn wb-btn--gold overlay__dismiss"
                  data-parents-privacy-close
                  onClick={closePrivacy}
                >
                  {copy.parents.privacyClose}
                </button>
              </Modal>
            )}

            <section
              className="parents-reset"
              data-parents-reset
              aria-labelledby="parents-reset-title"
            >
              <h3 className="parents-reset__title" id="parents-reset-title">
                {copy.parents.resetTitle}
              </h3>
              <p className="parents-reset__body">{copy.parents.resetBody}</p>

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
                <div
                  className="parents-reset__confirm"
                  data-parents-reset-confirm
                >
                  <p className="parents-reset__warning" role="alert">
                    {copy.parents.resetConfirm}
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
          </>
        ) : (
          <>
            <p className="overlay__subtitle" id="parents-subtitle">
              {copy.parents.subtitle}
            </p>
            <form
              className="gate"
              data-gate-locked={locked}
              onSubmit={handleSubmit}
            >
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
                disabled={locked}
                aria-describedby={
                  locked || wrongAttempt ? 'parents-error' : undefined
                }
                value={value}
                onChange={(event) =>
                  setValue(event.target.value.replace(/[^0-9]/g, ''))
                }
              />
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
                    {copy.parents.wrong}
                  </p>
                )
              )}
              <button
                type="submit"
                className="wb-btn wb-btn--gold gate__submit"
                disabled={locked}
              >
                {copy.parents.submit}
              </button>
            </form>
          </>
        )}
    </Modal>
  );
}
