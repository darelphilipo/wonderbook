import { ArrowRight } from '@phosphor-icons/react';
import type { DiscoveryPick } from '../content/explore';
import { copy } from '../i18n';

type DiscoveryHeroProps = {
  /** Today's Discovery pick, with its own photo, title and hook. */
  discovery: DiscoveryPick;
  /** Opens the full story reader; also used by the photo, title and hook. */
  onOpen: () => void;
};

/**
 * T-ARCH9: the Today's Discovery hero card, moved out of App with the same
 * copy, markup, data hooks and tap targets.
 */
export function DiscoveryHero({ discovery, onOpen }: DiscoveryHeroProps) {
  return (
    <section
      className="hero-card"
      data-discovery-hero
      aria-labelledby="discovery-title"
    >
      <img
        className="hero-card__photo wb-hero-frame"
        src={discovery.photoSrc}
        alt={discovery.photoAlt}
        width="800"
        height="800"
        loading="eager"
        decoding="async"
        data-discovery-photo
        onClick={onOpen}
      />
      <div className="hero-card__body">
        <p className="hero-card__eyebrow">{copy.discovery.eyebrow}</p>
        <h2
          className="hero-card__title"
          id="discovery-title"
          data-discovery-title
          onClick={onOpen}
        >
          {discovery.title}
        </h2>
        <p className="hero-card__hook" data-discovery-hook onClick={onOpen}>
          {discovery.hook}
        </p>
        <button
          type="button"
          className="wb-btn wb-btn--gold hero-card__cta"
          data-discovery-trigger
          aria-haspopup="dialog"
          onClick={onOpen}
        >
          {copy.discovery.cta}
          <ArrowRight weight="bold" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
