import { useEffect, useRef } from 'react';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { copy } from '../i18n';
import { OverlayCloseButton, dismissOnBackdrop } from './OverlayChrome';

const photoSrc = `${import.meta.env.BASE_URL}media/discovery/blue-marble.webp`;

type DiscoveryStoryProps = {
  onClose: () => void;
};

/**
 * Kid-facing preview of Today's Discovery. Back navigation is handled by
 * useOverlayHistory so Android/Browser Back dismisses it before leaving the app.
 */
export function DiscoveryStory({ onClose }: DiscoveryStoryProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useOverlayHistory(true, onClose);

  useEffect(() => {
    // Focus the panel itself (never the bottom close button) and reset its
    // scroll so a tall story always opens showing its title on real phones.
    const panel = panelRef.current;
    if (panel) {
      panel.scrollTop = 0;
      panel.focus({ preventScroll: true });
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      document
        .querySelector<HTMLElement>('[data-discovery-trigger]')
        ?.focus();
    };
  }, [onClose]);

  return (
    <div className="overlay" onPointerDown={dismissOnBackdrop(onClose)}>
      <div
        ref={panelRef}
        tabIndex={-1}
        className="overlay__panel story"
        role="dialog"
        aria-modal="true"
        aria-labelledby="discovery-story-title"
      >
        <OverlayCloseButton onClose={onClose} />
        <div className="story__head">
          <img
            className="story__photo wb-hero-frame"
            src={photoSrc}
            alt=""
            width="120"
            height="120"
          />
          <div>
            <p className="overlay__eyebrow">{copy.discovery.eyebrow}</p>
            <h2 className="overlay__title" id="discovery-story-title">
              {copy.discovery.storyTitle}
            </h2>
          </div>
        </div>

        <p className="overlay__body">{copy.discovery.storyIntro}</p>
        <p className="overlay__body">{copy.discovery.storyBody}</p>

        <p className="story__facts-label">{copy.discovery.factsLabel}</p>
        <ul className="story__facts">
          {copy.discovery.facts.map((fact) => (
            <li key={fact} className="story__fact">
              {fact}
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="wb-btn wb-btn--gold overlay__dismiss"
          onClick={onClose}
        >
          {copy.discovery.close}
        </button>
      </div>
    </div>
  );
}
