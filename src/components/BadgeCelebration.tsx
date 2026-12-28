import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { Celebration } from '../content/celebrations';
import { levelTitle } from '../content/levels';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { hasBlockingOverlay, subscribeOverlayChange } from './Modal';

type BadgeCelebrationProps = {
  celebration: Celebration;
  onDismiss: () => void;
};

/** DESIGN_SYSTEM jewel accents for the one small celebration burst. */
const CONFETTI_TOKENS = [
  '--jewel-explore-light',
  '--jewel-sounds-light',
  '--jewel-top10-light',
  '--jewel-notebook-light',
  '--jewel-dino-light',
  '--jewel-wonders-light',
  '--jewel-brass-light',
] as const;
const CONFETTI_FALLBACKS = [
  '#22c55e',
  '#f97316',
  '#f59e0b',
  '#3b82f6',
  '#14b8a6',
  '#f43f5e',
  '#f4b942',
];
/** T-JOY1: at most 60 pieces, gone well under 2 seconds. */
const CONFETTI_PIECES = 48;
const CONFETTI_LIFETIME_MS = 1600;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function jewelColors(): string[] {
  const styles = getComputedStyle(document.documentElement);
  return CONFETTI_TOKENS.map(
    (token, index) =>
      styles.getPropertyValue(token).trim() || CONFETTI_FALLBACKS[index],
  );
}

/**
 * T-PROG3c / T-LEVEL1c: one calm celebration card for a newly earned badge or
 * a new reading level.
 *
 * It floats fixed above the bottom bar on phones and at bottom center on
 * tablets instead of being a dialog, so it stays in view without blocking
 * reading. The card closes with one tap on `Got it` or Android/Browser Back
 * through `useOverlayHistory`.
 * The celebrating Rex pose renders directly (without the rex-pop earcon) so
 * only the milestone `celebration` earcon plays. `App` marks the badge or
 * level shown only when the kid dismisses it, so each card appears at most once.
 */
export function BadgeCelebration({
  celebration,
  onDismiss,
}: BadgeCelebrationProps) {
  const cardRef = useRef<HTMLElement>(null);
  const isLevel = celebration.kind === 'level';
  // T-ARCH5: ask Modal's open stack instead of searching the DOM for dialogs.
  const blocked = useSyncExternalStore(
    subscribeOverlayChange,
    hasBlockingOverlay,
  );

  const eyebrow = isLevel
    ? copy.levels.celebration.eyebrow
    : copy.progress.celebration.eyebrow;
  const title = isLevel
    ? format(copy.levels.celebration.title, { level: celebration.level })
    : copy.progress.badges[celebration.badgeId].title;
  const praise = isLevel
    ? format(copy.levels.celebration.praise, {
        title: levelTitle(celebration.level),
      })
    : copy.progress.badges[celebration.badgeId].praise;

  const close = () => {
    playSound('tap');
    void hapticTap();
    onDismiss();
  };

  useOverlayHistory(true, close);

  const celebrationId = isLevel
    ? `level:${celebration.level}`
    : `badge:${celebration.badgeId}`;

  // T-JOY1: one short, calm confetti burst for each new card. The library
  // loads only when a card is actually shown, is skipped for reduced motion,
  // and its canvas never blocks taps and is removed well within 2 seconds.
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let cancelled = false;
    let timer: number | undefined;
    let cleanupCanvas: (() => void) | undefined;

    void import('canvas-confetti')
      .then(({ default: confetti }) => {
        if (cancelled || prefersReducedMotion()) return;
        const canvas = document.createElement('canvas');
        canvas.className = 'confetti-canvas';
        canvas.setAttribute('data-confetti', '');
        canvas.setAttribute('aria-hidden', 'true');
        canvas.style.position = 'fixed';
        canvas.style.inset = '0';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.pointerEvents = 'none';
        canvas.style.zIndex = '45';
        document.body.append(canvas);

        const burst = confetti.create(canvas, {
          resize: true,
          useWorker: false,
          disableForReducedMotion: true,
        });
        const remove = () => {
          if (timer !== undefined) {
            window.clearTimeout(timer);
            timer = undefined;
          }
          burst.reset();
          canvas.remove();
        };
        cleanupCanvas = remove;
        burst({
          particleCount: CONFETTI_PIECES,
          spread: 64,
          startVelocity: 32,
          scalar: 0.85,
          ticks: 75,
          colors: jewelColors(),
          disableForReducedMotion: true,
        });
        timer = window.setTimeout(remove, CONFETTI_LIFETIME_MS);
      })
      .catch(() => {
        // Confetti is a calm extra; a missing chunk never blocks a card.
      });

    return () => {
      cancelled = true;
      cleanupCanvas?.();
    };
  }, [celebrationId]);

  // T-FIX35: the card lives in body, not inert `main`, so Got it works over a
  // story page. Real dialogs still cover it, so hide it from assistive tech
  // while one is open.
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    card.toggleAttribute('inert', blocked);
    if (blocked) card.setAttribute('aria-hidden', 'true');
    else card.removeAttribute('aria-hidden');
  }, [celebration, blocked]);

  // The card floats over the end of the page, so the page gets that much more
  // room below it. Every row can then be scrolled clear of the card.
  useEffect(() => {
    const card = cardRef.current;
    if (!card || typeof ResizeObserver !== 'function') return;
    const root = document.documentElement;
    const measure = () =>
      root.style.setProperty('--badge-card-space', `${card.offsetHeight + 12}px`);
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(card);
    return () => {
      watcher.disconnect();
      root.style.removeProperty('--badge-card-space');
    };
  }, []);

  return createPortal(
    <aside
      ref={cardRef}
      className="badge-card"
      aria-labelledby="badge-celebration-title"
      {...(isLevel
        ? { 'data-level-celebration': celebration.level }
        : { 'data-badge-celebration': celebration.badgeId })}
    >
      <p className="sr-only" role="status">
        {eyebrow}: {title}. {praise}
      </p>
      <img
        className="rex rex--celebrating badge-card__rex"
        src={`${import.meta.env.BASE_URL}media/mascot/rex-celebrating.webp`}
        alt=""
        aria-hidden="true"
        draggable={false}
        width="319"
        height="319"
        decoding="async"
        data-rex-pose="celebrating"
      />
      <div className="badge-card__body">
        <p className="badge-card__eyebrow">{eyebrow}</p>
        <h2 className="badge-card__title" id="badge-celebration-title">
          {title}
        </h2>
        <p
          className="badge-card__praise"
          {...(isLevel
            ? { 'data-level-praise': true }
            : { 'data-badge-praise': true })}
        >
          {praise}
        </p>
      </div>
      <button
        type="button"
        className="wb-btn wb-btn--gold badge-card__dismiss"
        data-badge-dismiss
        onClick={close}
      >
        {copy.progress.celebration.dismiss}
      </button>
    </aside>,
    document.body,
  );
}
