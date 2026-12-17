import { ArrowLeft } from '@phosphor-icons/react';
import type { DiscoveryPick } from '../content/explore';
import { copy } from '../i18n';
import type { ReadingLevel } from '../storage/preferences';
import { Modal } from './Modal';

type DiscoveryStoryProps = {
  story: DiscoveryPick;
  readingLevel: ReadingLevel;
  onClose: () => void;
};

/**
 * Kid-facing preview of Today's Discovery. Back navigation is handled by
 * useOverlayHistory so Android/Browser Back dismisses it before leaving the app.
 */
export function DiscoveryStory({
  story,
  readingLevel,
  onClose,
}: DiscoveryStoryProps) {
  const body =
    readingLevel === 'scholar' ? story.scholarBody : story.explorerBody;

  return (
    <Modal
      variant="fullscreen"
      labelledBy="discovery-story-title"
      onClose={onClose}
      barClassName="reader__bar"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-discovery-back
            onClick={onClose}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.readerBack}</span>
          </button>
        </div>
      }
    >
      <div className="story-column" data-discovery-story={story.id}>
        <img
          className="story__photo wb-hero-frame"
          src={story.photoSrc}
          alt={story.photoAlt}
          width="120"
          height="120"
        />
        <p className="overlay__eyebrow">{copy.discovery.eyebrow}</p>
        <h2 className="overlay__title" id="discovery-story-title">
          {story.title}
        </h2>

        <p className="overlay__body">{body}</p>
        <div className="story__facts-block">
          <p className="story__facts-label">{copy.discovery.factsLabel}</p>
          <ul className="story__facts">
            {story.facts.map((fact) => (
              <li key={fact} className="story__fact">
                {fact}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
