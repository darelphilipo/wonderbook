import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { X } from '@phosphor-icons/react';
import { copy } from '../i18n';

type BackdropPressState = {
  downOnBackdrop: boolean;
  upOnBackdrop: boolean;
};

type BackdropDismissHandlers = {
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onClick: (event: ReactMouseEvent<HTMLDivElement>) => void;
};

export function createBackdropPressState(): BackdropPressState {
  return { downOnBackdrop: false, upOnBackdrop: false };
}

/**
 * Closes a dialog only when both the pointer-down and the pointer-up landed on
 * the dimmed backdrop. A drag that starts or ends inside the panel never closes
 * a story, and Android WebView ghost-clicks after a panel tap cannot dismiss
 * the overlay underneath.
 */
export function backdropDismissHandlers(
  press: BackdropPressState,
  onClose: () => void,
): BackdropDismissHandlers {
  return {
    onPointerDown: (event) => {
      press.downOnBackdrop = event.target === event.currentTarget;
      press.upOnBackdrop = false;
    },
    onPointerUp: (event) => {
      press.upOnBackdrop = event.target === event.currentTarget;
    },
    onClick: (event) => {
      const cleanTap =
        press.downOnBackdrop &&
        press.upOnBackdrop &&
        event.target === event.currentTarget;
      press.downOnBackdrop = false;
      press.upOnBackdrop = false;
      if (cleanTap) onClose();
    },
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
