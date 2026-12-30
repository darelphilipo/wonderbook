import { useState, type ReactNode } from 'react';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { LicenseTexts } from './LicenseTexts';
import { Modal } from './Modal';

type NoticeKind = 'attribution' | 'privacy';

type NoticeSectionProps = {
  kind: NoticeKind;
  title: string;
  body: string;
  buttonLabel: string;
  intro: string;
  children: ReactNode;
};

/**
 * One shared Parents' Corner notice section (T-ARCH11). Each section owns its
 * own dialog so copy, data attributes and one-level Back behavior stay the
 * same as when both lived inside ParentsGate.
 */
function NoticeSection({
  kind,
  title,
  body,
  buttonLabel,
  intro,
  children,
}: NoticeSectionProps) {
  const [open, setOpen] = useState(false);
  const sectionAttrs = { [`data-parents-${kind}`]: '' };
  const buttonAttrs = { [`data-parents-${kind}-button`]: '' };

  const openModal = () => {
    playSound('tap');
    void hapticTap();
    setOpen(true);
  };

  return (
    <>
      <section
        className={`parents-${kind}`}
        {...sectionAttrs}
        aria-labelledby={`parents-${kind}-heading`}
      >
        <h3 className={`parents-${kind}__title`} id={`parents-${kind}-heading`}>
          {title}
        </h3>
        <p className={`parents-${kind}__body`}>{body}</p>
        <button
          type="button"
          className={`wb-btn wb-btn--ghost parents-${kind}__button`}
          {...buttonAttrs}
          aria-haspopup="dialog"
          onClick={openModal}
        >
          {buttonLabel}
        </button>
      </section>

      {open && (
        <Modal
          variant="dialog"
          labelledBy={`parents-${kind}-title`}
          describedBy={`parents-${kind}-subtitle`}
          onClose={() => setOpen(false)}
          panelClassName={`parents-${kind}__panel`}
        >
          <p className="overlay__eyebrow">{copy.parents.eyebrow}</p>
          <h2 className="overlay__title" id={`parents-${kind}-title`}>
            {title}
          </h2>
          <p className="overlay__subtitle" id={`parents-${kind}-subtitle`}>
            {intro}
          </p>
          {children}
        </Modal>
      )}
    </>
  );
}

/** Attribution & Licenses and Privacy Policy sections with their dialogs. */
export function ParentsNotices() {
  return (
    <>
      <NoticeSection
        kind="attribution"
        title={copy.parents.attributionTitle}
        body={copy.parents.attributionBody}
        buttonLabel={copy.parents.attributionButton}
        intro={copy.parents.attributionIntro}
      >
        <div
          className="parents-attribution__groups"
          data-parents-attribution-groups
        >
          {copy.parents.attributionGroups.map((group) => (
            <section
              key={group.title}
              className="parents-attribution__group"
              data-attribution-group={group.title}
            >
              <h3 className="parents-attribution__group-title">
                {group.title}
              </h3>
              <ul className="parents-attribution__points">
                {group.points.map((point) => (
                  <li key={point} className="parents-attribution__point">
                    {point}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <LicenseTexts />
        </div>
      </NoticeSection>

      <NoticeSection
        kind="privacy"
        title={copy.parents.privacyTitle}
        body={copy.parents.privacyBody}
        buttonLabel={copy.parents.privacyButton}
        intro={copy.parents.privacyIntro}
      >
        <ul className="parents-privacy__points" data-parents-privacy-points>
          {copy.parents.privacyPoints.map((point) => (
            <li key={point} className="parents-privacy__point">
              {point}
            </li>
          ))}
        </ul>
      </NoticeSection>
    </>
  );
}
