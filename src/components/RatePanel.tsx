import { copy } from '../i18n';
import { openPlayPage } from '../platform/rateApp';

/**
 * Parents' Corner "Rate WonderBook" section (T13b). Shown only inside the
 * unlocked gate on Android; it reuses the privacy section's classes so both
 * sections look the same. It opens the Play Store page and never asks a kid
 * for a rating.
 */
export function RatePanel() {
  return (
    <section
      className="parents-privacy"
      data-parents-rate
      aria-labelledby="parents-rate-heading"
    >
      <h3 className="parents-privacy__title" id="parents-rate-heading">
        {copy.parents.rateTitle}
      </h3>
      <p className="parents-privacy__body">{copy.parents.rateBody}</p>
      <button
        type="button"
        className="wb-btn wb-btn--ghost parents-privacy__button"
        data-parents-rate-button
        onClick={openPlayPage}
      >
        {copy.parents.rateButton}
      </button>
    </section>
  );
}
