import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { BadgeId } from '../content/progress';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { hasBlockingOverlay, subscribeOverlayChange } from './Modal';

type BadgeCelebrationProps = {
  badgeId: BadgeId;
  onDismiss: () => void;
};

/**
 * T-PROG3c: one calm celebration card for a newly earned badge.
 *
 * It floats fixed above the bottom bar on phones and at bottom center on
 * tablets instead of being a dialog, so it stays in view without blocking
 * reading. The card closes with one tap on `Got it` or Android/Browser Back
 * through `useOverlayHistory`.
 * The celebrating Rex pose renders directly (without the rex-pop earcon) so
 * only the milestone `celebration` earcon plays. `App` marks the badge shown in
 * `wonderbook.badges.v1` so each card appears at most once per badge.
 */
export function BadgeCelebration({
  badgeId,
  onDismiss,
}: BadgeCelebrationProps) {
  const badge = copy.progress.badges[badgeId];
  const cardRef = useRef<HTMLElement>(null);
  // T-ARCH5: ask Modal's open stack instead of searching the DOM for dialogs.
  const blocked = useSyncExternalStore(
    subscribeOverlayChange,
    hasBlockingOverlay,
  );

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
  }, [badgeId, blocked]);

  return createPortal(
    <aside
      ref={cardRef}
      className="badge-card"
      aria-labelledby="badge-celebration-title"
      data-badge-celebration={badgeId}
    >
      <p className="sr-only" role="status">
        {copy.progress.celebration.eyebrow}: {badge.title}. {badge.praise}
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
        <p className="badge-card__eyebrow">
          {copy.progress.celebration.eyebrow}
        </p>
        <h2 className="badge-card__title" id="badge-celebration-title">
          {badge.title}
        </h2>
        <p className="badge-card__praise" data-badge-praise>
          {badge.praise}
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
