import type { ReactNode } from 'react';
import { ArrowRight, MagnifyingGlass } from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import type { DiscoveryPick } from '../content/explore';
import { copy } from '../i18n';
import { FavoriteButton } from './FavoriteButton';

type DiscoveryHeroProps = {
  /** Today's Discovery pick, with its own photo, title and hook. */
  discovery: DiscoveryPick;
  /** Opens the full story reader; also used by the photo, title and hook. */
  onOpen: () => void;
  /** T-NEW6: Today's Discovery heart shares Explore's saved stories. */
  saved: boolean;
  onToggleFavorite: () => void;
  /** T-NEW10a: opens the search page from the photo's top right corner. */
  onOpenSearch: () => void;
  /** T-NEW11: tablets put the round Search button beside Pick a shelf. */
  showSearch?: boolean;
  /** T-NEW21a: the reader's picture with the level ring, top left on phones. */
  trophiesButton?: ReactNode;
};

/**
 * T-NEW6: Today's Discovery becomes a big edge-to-edge photo under the old
 * header, with the white Explore sheet sliding up over its bottom edge.
 */
export function DiscoveryHero({
  discovery,
  onOpen,
  saved,
  onToggleFavorite,
  onOpenSearch,
  showSearch = true,
  trophiesButton,
}: DiscoveryHeroProps) {
  return (
    <section
      className="discovery-hero"
      data-discovery-hero
      aria-labelledby="discovery-title"
    >
      <img
        className="discovery-hero__photo"
        src={discovery.photoSrc}
        srcSet={`${discovery.photoThumbSrc} 400w, ${discovery.photoSrc} 800w`}
        sizes="(min-width: 900px) 876px, 100vw"
        alt={discovery.photoAlt}
        width="800"
        height="800"
        loading="eager"
        decoding="async"
        style={photoFocusStyle(discovery)}
        data-discovery-photo
        onClick={onOpen}
      />
      {trophiesButton}
      {showSearch && (
        <button
          type="button"
          className="discovery-hero__search"
          data-search-open
          aria-label={copy.explore.searchLabel}
          onClick={onOpenSearch}
        >
          <MagnifyingGlass weight="bold" aria-hidden="true" focusable="false" />
        </button>
      )}
      <div className="discovery-hero__content">
        <div className="discovery-hero__fade" aria-hidden="true" />
        <p className="discovery-hero__eyebrow" onClick={onOpen}>
          {copy.discovery.eyebrow}
        </p>
        <h2
          className="discovery-hero__title"
          id="discovery-title"
          data-discovery-title
          onClick={onOpen}
        >
          {discovery.title}
        </h2>
        <p
          className="discovery-hero__hook"
          data-discovery-hook
          onClick={onOpen}
        >
          {discovery.hook}
        </p>
        <div className="discovery-hero__actions">
          <button
            type="button"
            className="wb-btn wb-btn--gold discovery-hero__cta"
            data-discovery-trigger
            aria-haspopup="dialog"
            onClick={onOpen}
          >
            {copy.discovery.cta}
            <ArrowRight weight="bold" aria-hidden="true" />
          </button>
          <FavoriteButton
            articleId={discovery.id}
            title={discovery.title}
            saved={saved}
            dataName="data-discovery-favorite"
            className="discovery-hero__fav"
            onToggle={onToggleFavorite}
          />
        </div>
      </div>
    </section>
  );
}
