import { copy, format } from '../i18n';
import { openPlayPage } from '../platform/rateApp';

type RateCardProps = {
  nickname: string;
  stories: number;
  /** Either button answers the card for good. */
  onAnswer: () => void;
};

/** Asks the grown-up once for a rating. Kids never see it (Parents' Corner). */
export function RateCard({ nickname, stories, onAnswer }: RateCardProps) {
  return (
    <section
      className="parents-support parents-rate"
      data-rate-card
      aria-labelledby="rate-card-title"
    >
      <h2
        className="parents-support__title"
        id="rate-card-title"
        data-rate-card-title
      >
        {format(copy.parents.supportProgress, {
          name: nickname.trim() || copy.parents.supportChildName,
          stories,
        })}
      </h2>
      <p className="parents-support__body">{copy.parents.rateCardBody}</p>
      <div className="parents-support__buttons">
        <button
          type="button"
          className="wb-btn wb-btn--gold parents-support__button"
          data-rate-card-yes
          onClick={() => {
            onAnswer();
            openPlayPage();
          }}
        >
          {copy.parents.rowRate}
        </button>
        <button
          type="button"
          className="wb-btn wb-btn--ghost parents-support__button"
          data-rate-card-no
          onClick={onAnswer}
        >
          {copy.parents.rateCardNo}
        </button>
      </div>
    </section>
  );
}
