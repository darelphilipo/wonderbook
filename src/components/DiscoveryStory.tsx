import { useEffect, useRef } from 'react';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { copy } from '../i18n';

const photoSrc = `${import.meta.env.BASE_URL}media/discovery/blue-marble.webp`;

type DiscoveryStoryProps = {
  onClose: () => void;
};

/**
 * Kid-facing preview of Today's Discovery. Back navigation is handled by
 * useOverlayHistory so Android/Browser Back dismisses it before leaving the app.
 */
export function DiscoveryStory({ onClose }: DiscoveryStoryProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useOverlayHistory(true, onClose);

  useEffect(() => {
    closeRef.current?.focus();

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
    <div className="overlay">
      <div
        className="overlay__panel story"
        role="dialog"
        aria-modal="true"
        aria-labelledby="discovery-story-title"
      >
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
          ref={closeRef}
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
