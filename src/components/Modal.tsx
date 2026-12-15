import { useEffect, useRef, type ReactNode } from 'react';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { OverlayCloseButton, dismissOnBackdrop } from './OverlayChrome';

export type ModalVariant = 'fullscreen' | 'dialog';

type ModalProps = {
  variant?: ModalVariant;
  labelledBy: string;
  describedBy?: string;
  onClose: () => void;
  children: ReactNode;
  /** Controls placed on the left side of the pinned full-screen top bar. */
  topBar?: ReactNode;
  panelClassName?: string;
  barClassName?: string;
  /** Resets the body scroll and focuses the panel when this value changes. */
  resetKey?: string | number | boolean;
};

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * One shared accessible overlay for stories, the reader and Parents' Corner.
 * `fullscreen` fills the phone screen and shows a centered full-height sheet on
 * tablets, with a pinned non-scrolling top bar above a dedicated scrolling
 * body. `dialog` stays a compact centered card for the parental gate.
 */
export function Modal({
  variant = 'dialog',
  labelledBy,
  describedBy,
  onClose,
  children,
  topBar,
  panelClassName,
  barClassName,
  resetKey,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useOverlayHistory(true, onClose);

  useEffect(() => {
    openerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const panel = panelRef.current;
    const body = bodyRef.current;
    if (body) body.scrollTop = 0;
    if (panel) {
      panel.scrollTop = 0;
      panel.focus({ preventScroll: true });
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;

      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((node) => node.offsetParent !== null);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || active === panel) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      const opener = openerRef.current;
      if (opener?.isConnected) opener.focus();
    };
  }, [onClose]);

  useEffect(() => {
    if (resetKey === undefined) return;
    const panel = panelRef.current;
    const body = bodyRef.current;
    if (body) body.scrollTop = 0;
    if (panel) {
      panel.scrollTop = 0;
      panel.focus({ preventScroll: true });
    }
  }, [resetKey]);

  const isFullscreen = variant === 'fullscreen';
  const panelClass = [
    'overlay__panel',
    isFullscreen ? 'overlay__panel--fullscreen' : '',
    panelClassName ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const barClass = ['modal__bar', barClassName].filter(Boolean).join(' ');

  return (
    <div
      className={`overlay${isFullscreen ? ' overlay--fullscreen' : ''}`}
      data-modal-variant={variant}
      onPointerDown={dismissOnBackdrop(onClose)}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={panelClass}
        data-modal-variant={variant}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
      >
        {isFullscreen ? (
          <>
            <div className={barClass} data-modal-bar>
              {topBar}
              <OverlayCloseButton onClose={onClose} />
            </div>
            <div className="modal__body" data-modal-body ref={bodyRef}>
              {children}
            </div>
          </>
        ) : (
          <>
            <OverlayCloseButton onClose={onClose} />
            {children}
          </>
        )}
      </div>
    </div>
  );
}
