import type { PointerEvent as ReactPointerEvent } from 'react';
import { X } from '@phosphor-icons/react';
import { copy } from '../i18n';

/**
 * Closes a dialog when a tap lands on the dimmed backdrop instead of inside the
 * panel. Uses pointer-down so a drag that happens to end on the backdrop never
 * closes a story by accident.
 */
export function dismissOnBackdrop(
  onClose: () => void,
): (event: ReactPointerEvent<HTMLDivElement>) => void {
  return (event) => {
    if (event.target === event.currentTarget) onClose();
  };
}

/**
 * 56px top-right X shared by every dialog. It lives inside the scrolling panel
 * and sticks to the top, so a kid can always leave a long story in one tap
 * without scrolling back up to the bottom button.
 */
export function OverlayCloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      className="overlay__close"
      data-overlay-close
      aria-label={copy.app.closeOverlay}
      onClick={onClose}
    >
      <X weight="bold" aria-hidden="true" focusable="false" />
    </button>
  );
}
