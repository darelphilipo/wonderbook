import type { ReactNode } from 'react';
import { ArrowLeft, CaretRight } from '@phosphor-icons/react';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { Modal } from './Modal';

type ParentsRowProps = {
  id: string;
  icon: ReactNode;
  label: string;
  detail: string;
  onOpen: () => void;
  tone?: 'danger';
  dataAttrs?: Record<string, string>;
};

/** One grown-up settings row: icon, name, current setting and a chevron. */
export function ParentsRow({
  id,
  icon,
  label,
  detail,
  onOpen,
  tone,
  dataAttrs,
}: ParentsRowProps) {
  return (
    <button
      type="button"
      className={`parents-row${tone === 'danger' ? ' parents-row--danger' : ''}`}
      data-parents-row={id}
      {...dataAttrs}
      onClick={() => {
        playSound('tap');
        void hapticTap();
        onOpen();
      }}
    >
      <span className="parents-row__icon" aria-hidden="true">
        {icon}
      </span>
      <span className="parents-row__text">
        <span className="parents-row__label">{label}</span>
        <span className="parents-row__detail">{detail}</span>
      </span>
      <CaretRight
        className="parents-row__arrow"
        weight="bold"
        aria-hidden="true"
        focusable="false"
      />
    </button>
  );
}

type ParentsRowPageProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/** Shared full-screen page opened from a Parents' Corner row. */
export function ParentsRowPage({
  title,
  onClose,
  children,
}: ParentsRowPageProps) {
  return (
    <Modal
      variant="fullscreen"
      labelledBy="parents-row-title"
      onClose={onClose}
      barClassName="reader__bar"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-parents-row-back
            onClick={() => {
              playSound('back');
              onClose();
            }}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.readerBack}</span>
          </button>
        </div>
      }
    >
      <h2 className="overlay__title parents-row-page__title" id="parents-row-title">
        {title}
      </h2>
      <div className="parents-row-page">{children}</div>
    </Modal>
  );
}
