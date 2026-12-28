import { Shuffle } from '@phosphor-icons/react';
import { copy } from '../i18n';
import { RexMascot } from './RexMascot';

type SurpriseCardProps = {
  hidden: boolean;
  onSurprise: () => void;
};

/**
 * T-NEW9b: the yellow "Cannot pick?" card on Explore home. Rex peeks from the
 * corner while the words keep their own column, so he never covers them even
 * at 360px with Extra large text. The card stays mounted while search words
 * are typed, so Rex never pops or plays his sound again on a scroll or a
 * search change.
 */
export function SurpriseCard({ hidden, onSurprise }: SurpriseCardProps) {
  return (
    <section
      className="surprise-card"
      data-surprise-card
      aria-labelledby="surprise-card-title"
      hidden={hidden}
    >
      <div className="surprise-card__content">
        <h2 className="surprise-card__title" id="surprise-card-title">
          {copy.explore.cannotPick}
        </h2>
        <button
          type="button"
          className="surprise-card__btn"
          data-surprise-me
          aria-label={copy.explore.surpriseMe}
          onClick={onSurprise}
        >
          <Shuffle weight="bold" aria-hidden="true" focusable="false" />
          <span>{copy.explore.surpriseMe}</span>
        </button>
      </div>
      <RexMascot pose="peeking" className="surprise-card__rex" />
    </section>
  );
}
