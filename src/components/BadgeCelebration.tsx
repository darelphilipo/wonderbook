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
