import { copy } from '../i18n';
import { Modal } from './Modal';

const photoSrc = `${import.meta.env.BASE_URL}media/discovery/blue-marble.webp`;

type DiscoveryStoryProps = {
  onClose: () => void;
};

/**
 * Kid-facing preview of Today's Discovery. Back navigation is handled by
 * useOverlayHistory so Android/Browser Back dismisses it before leaving the app.
 */
export function DiscoveryStory({ onClose }: DiscoveryStoryProps) {
  return (
    <Modal
      variant="fullscreen"
      labelledBy="discovery-story-title"
      onClose={onClose}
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
        type="button"
        className="wb-btn wb-btn--gold overlay__dismiss"
        onClick={onClose}
      >
        {copy.discovery.close}
      </button>
    </Modal>
  );
}
