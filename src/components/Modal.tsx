import {
  useCallback,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useBarTint } from '../hooks/barTint';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { playSound } from '../platform/sound';
import { setCoveringPanel } from '../platform/systemBars';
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
  /** Extra CSS variables or colors for one screen, for example shelf ink. */
  style?: CSSProperties;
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
  isPage: boolean;
  coversHeader: boolean;
  overlay: HTMLElement;
  panel: HTMLElement;
};

/** Counts open modals so the app shell stays inert until the last one closes. */
let openModalCount = 0;
let previousBodyOverflow = '';
/** Open modals oldest-to-newest so stacked overlays react one level at a time. */
let openModalStack: OpenModal[] = [];
const overlayListeners = new Set<() => void>();

/** True while a dimmed dialog or full-screen sheet covers the app shell. */
export function hasBlockingOverlay(): boolean {
  return openModalStack.some((modal) => !modal.isPage);
}

/** How many overlays are open right now (story, lightbox, dialog or sheet). */
export function openOverlayCount(): number {
  return openModalStack.length;
}

/** Subscribe to dialog stack changes (for delaying badge cards calmly). */
export function subscribeOverlayChange(listener: () => void): () => void {
  overlayListeners.add(listener);
  return () => {
    overlayListeners.delete(listener);
  };
}

function notifyOverlayChange(): void {
  const covering = openModalStack.filter((modal) => modal.coversHeader);
  setCoveringPanel(covering[covering.length - 1]?.panel ?? null);
  for (const listener of overlayListeners) listener();
}

/**
 * Dimmed dialogs and full-screen sheets block the whole app shell as before.
 * A full-page story only makes the page content inert so the header controls
 * and the tab bar or rail stay live while the story is open (T-FIX20).
 */
function syncAppShellInert(): void {
  const hasBlocking = openModalStack.some((modal) => !modal.isPage);
  const hasPage = openModalStack.some((modal) => modal.isPage);
  const shell = document.querySelector<HTMLElement>('.app-shell');
  if (!shell) return;
  const content = shell.querySelector<HTMLElement>('main.content');

  if (hasBlocking) {
    shell.setAttribute('inert', '');
    content?.removeAttribute('inert');
    return;
  }
  shell.removeAttribute('inert');
  if (!content) return;
  if (hasPage) content.setAttribute('inert', '');
  else content.removeAttribute('inert');
}

/**
 * Only the topmost dialog may announce itself as modal. Covered panels are
 * hidden from the accessibility tree and made inert so TalkBack cannot land on
 * controls the kid cannot see or tap. Closing the top dialog restores the one
 * below before focus is handed back to it. A full-page story leaves the live
 * shell around it, so it never announces `aria-modal`.
 */
function syncModalAccessibility(): void {
  const topId = openModalStack[openModalStack.length - 1]?.id;
  for (const modal of openModalStack) {
    if (modal.id === topId) {
      modal.overlay.removeAttribute('inert');
      modal.overlay.removeAttribute('aria-hidden');
      if (modal.isPage) modal.panel.removeAttribute('aria-modal');
      else modal.panel.setAttribute('aria-modal', 'true');
    } else {
      modal.overlay.setAttribute('inert', '');
      modal.overlay.setAttribute('aria-hidden', 'true');
      modal.panel.removeAttribute('aria-modal');
    }
  }
}

/**
 * One shared accessible overlay for stories, the reader and Parents' Corner.
 * `fullscreen` fills the whole screen on phones and tablets, with a pinned
 * non-scrolling top bar above a dedicated scrolling body. `page` is the same layout without the dimmed backdrop, placed below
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
  style,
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

  const tint = useBarTint();
  const closeWithBackSound = useCallback(() => {
    playSound('back');
    onCloseRef.current();
  }, []);
  useOverlayHistory(true, closeWithBackSound);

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
    const isPage = variant === 'page';
    if (panel && overlay) {
      openModalStack.push({
        id: modalId,
        isPage,
        coversHeader:
          variant === 'fullscreen' ||
          (variant === 'page' && window.matchMedia('(max-width: 899px)').matches),
        overlay,
        panel,
      });
    }
    openModalCount += 1;
    if (openModalCount === 1) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    syncAppShellInert();
    syncModalAccessibility();
    notifyOverlayChange();
    if (panel) panel.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      // A stacked overlay (for example the photo lightbox over a story) owns
      // Escape and Tab until it closes, so one press never shuts two levels.
      const isTopModal =
        openModalStack[openModalStack.length - 1]?.id === modalIdRef.current;
      if (event.key === 'Escape') {
        if (isTopModal) closeWithBackSound();
        return;
      }
      if (!isTopModal) return;
      if (event.key !== 'Tab' || !panel) return;
      // A story page keeps the header and tabs live, so Tab may reach them.
      if (openModalStack[openModalStack.length - 1]?.isPage) return;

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
      syncAppShellInert();
      syncModalAccessibility();
      notifyOverlayChange();
      if (openModalCount === 0) {
        document.body.style.overflow = previousBodyOverflow;
        const opener = openerRef.current;
        // Explore and other screens restore their own scroll position; focusing
        // without preventScroll would yank the page back to the opener card.
        if (opener?.isConnected) opener.focus({ preventScroll: true });
      } else {
        // Another modal is still stacked below: hand focus back to its panel.
        openModalStack[openModalStack.length - 1]?.panel.focus({
          preventScroll: true,
        });
      }
    };
  }, []);

  // Parents' Corner opens as a small dialog and grows into a full page once the
  // sum is right, so the clock icons must hear about the change.
  useEffect(() => {
    const open = openModalStack.find((modal) => modal.id === modalIdRef.current);
    const coversHeader =
      variant === 'fullscreen' ||
      (variant === 'page' && window.matchMedia('(max-width: 899px)').matches);
    if (!open || open.coversHeader === coversHeader) return;
    open.coversHeader = coversHeader;
    notifyOverlayChange();
  }, [variant]);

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
    closeWithBackSound,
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
        style={style}
        data-modal-variant={variant}
        role="dialog"
        aria-modal={isPage ? undefined : 'true'}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
      >
        {isFullscreen ? (
          <>
            <div className={barClass} data-modal-bar data-repaint={tint}>
              {topBar}
              {topBar ? null : (
                <OverlayCloseButton onClose={closeWithBackSound} />
              )}
            </div>
            <div className="modal__body" data-modal-body ref={bodyRef}>
              {children}
            </div>
          </>
        ) : (
          <>
            <OverlayCloseButton onClose={closeWithBackSound} />
            {children}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
