import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import {
  OverlayCloseButton,
  backdropDismissHandlers,
  createBackdropPressState,
} from './OverlayChrome';

export type ModalVariant = 'fullscreen' | 'dialog' | 'page';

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

type OpenModal = {
  id: symbol;
  overlay: HTMLElement;
  panel: HTMLElement;
};

/** Counts open modals so the app shell stays inert until the last one closes. */
let openModalCount = 0;
let previousBodyOverflow = '';
/** Open modals oldest-to-newest so stacked overlays react one level at a time. */
let openModalStack: OpenModal[] = [];

function setAppShellInert(inert: boolean): void {
  const shell = document.querySelector<HTMLElement>('.app-shell');
  if (!shell) return;
  if (inert) shell.setAttribute('inert', '');
  else shell.removeAttribute('inert');
}

/**
 * Only the topmost dialog may announce itself as modal. Covered panels are
 * hidden from the accessibility tree and made inert so TalkBack cannot land on
 * controls the kid cannot see or tap. Closing the top dialog restores the one
 * below before focus is handed back to it.
 */
function syncModalAccessibility(): void {
  const topId = openModalStack[openModalStack.length - 1]?.id;
  for (const modal of openModalStack) {
    if (modal.id === topId) {
      modal.overlay.removeAttribute('inert');
      modal.overlay.removeAttribute('aria-hidden');
      modal.panel.setAttribute('aria-modal', 'true');
    } else {
      modal.overlay.setAttribute('inert', '');
      modal.overlay.setAttribute('aria-hidden', 'true');
      modal.panel.removeAttribute('aria-modal');
    }
  }
}

/**
 * One shared accessible overlay for stories, the reader and Parents' Corner.
 * `fullscreen` fills the phone screen and shows a centered full-height sheet on
 * tablets, with a pinned non-scrolling top bar above a dedicated scrolling
 * body. `page` is the same layout without the dimmed backdrop, placed below
 * the header (and beside the rail on tablets) so stories read like a real page.
 * `dialog` stays a compact centered card for the parental gate.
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
  const overlayRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const backdropPressRef = useRef(createBackdropPressState());
  const modalIdRef = useRef<symbol | null>(null);
  if (modalIdRef.current === null) modalIdRef.current = Symbol('modal');
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useOverlayHistory(true, onClose);

  useEffect(() => {
    openerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const panel = panelRef.current;
    const overlay = overlayRef.current;
    const body = bodyRef.current;
    if (body) body.scrollTop = 0;
    if (panel) panel.scrollTop = 0;

    const modalId = modalIdRef.current as symbol;
    if (panel && overlay) openModalStack.push({ id: modalId, overlay, panel });
    openModalCount += 1;
    if (openModalCount === 1) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      setAppShellInert(true);
    }
    syncModalAccessibility();
    if (panel) panel.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      // A stacked overlay (for example the photo lightbox over a story) owns
      // Escape and Tab until it closes, so one press never shuts two levels.
      const isTopModal =
        openModalStack[openModalStack.length - 1]?.id === modalIdRef.current;
      if (event.key === 'Escape') {
        if (isTopModal) onCloseRef.current();
        return;
      }
      if (!isTopModal) return;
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
      openModalStack = openModalStack.filter(
        (modal) => modal.id !== modalIdRef.current,
      );
      openModalCount = Math.max(0, openModalCount - 1);
      syncModalAccessibility();
      if (openModalCount === 0) {
        document.body.style.overflow = previousBodyOverflow;
        setAppShellInert(false);
        const opener = openerRef.current;
        if (opener?.isConnected) opener.focus();
      } else {
        // Another modal is still stacked below: hand focus back to its panel.
        openModalStack[openModalStack.length - 1]?.panel.focus({
          preventScroll: true,
        });
      }
    };
  }, []);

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

  const isFullscreen = variant === 'fullscreen' || variant === 'page';
  const isPage = variant === 'page';
  const panelClass = [
    'overlay__panel',
    isFullscreen ? 'overlay__panel--fullscreen' : '',
    isPage ? 'overlay__panel--page' : '',
    panelClassName ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const barClass = ['modal__bar', barClassName].filter(Boolean).join(' ');
  const backdropHandlers = backdropDismissHandlers(
    backdropPressRef.current,
    onClose,
  );

  return createPortal(
    <div
      ref={overlayRef}
      className={`overlay${isFullscreen ? ' overlay--fullscreen' : ''}${
        isPage ? ' overlay--page' : ''
      }`}
      data-modal-variant={variant}
      {...backdropHandlers}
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
              {topBar ? null : <OverlayCloseButton onClose={onClose} />}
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
    </div>,
    document.body,
  );
}
