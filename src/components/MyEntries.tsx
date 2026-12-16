import { useState } from 'react';
import { ArrowLeft, Trash } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  CARD_STAT_MAX,
  loadNotebookCards,
  removeNotebookCard,
  type NotebookCard,
} from '../storage/cards';
import { Modal } from './Modal';

function newestFirst(cards: NotebookCard[]): NotebookCard[] {
  // Sort by the saved timestamp so a reordered or migrated store still lists
  // the newest card first. Equal timestamps fall back to stored order, where
  // the later entry is the newer one.
  return cards
    .map((card, index) => ({ card, index }))
    .sort((a, b) => b.card.createdAt - a.card.createdAt || b.index - a.index)
    .map(({ card }) => card);
}

/**
 * T9b-2: My Entries lists the Fact Cards saved on this device. Back-aware,
 * newest first, and every card needs two taps before it is removed.
 */
export function MyEntries({ onClose }: { onClose: () => void }) {
  const [cards, setCards] = useState<NotebookCard[]>(() =>
    newestFirst(loadNotebookCards()),
  );
  const [armedId, setArmedId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState(false);

  const close = () => {
    playSound('tap');
    onClose();
  };

  const deleteCard = (card: NotebookCard) => {
    playSound('tap');
    void hapticTap();
    setDeleteError(false);
    if (armedId !== card.id) {
      setArmedId(card.id);
      return;
    }
    const result = removeNotebookCard(card.id);
    if (!result.saved) {
      setDeleteError(true);
      return;
    }
    setCards(newestFirst(result.cards));
    setArmedId(null);
  };

  return (
    <Modal
      variant="fullscreen"
      labelledBy="notebook-entries-title"
      describedBy="notebook-entries-intro"
      onClose={close}
      barClassName="reader__bar"
      panelClassName="overlay__panel--reader"
      topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-notebook-entries-back
            onClick={close}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.notebook.entriesBack}</span>
          </button>
        </div>
      }
    >
      <div className="entries" data-notebook-entries-panel>
        <p className="overlay__eyebrow">{copy.tabs.notebook.label}</p>
        <h2 className="overlay__title" id="notebook-entries-title">
          {copy.notebook.entriesTitle}
        </h2>
        <p className="overlay__body" id="notebook-entries-intro">
          {copy.notebook.entriesIntro}
        </p>

        {deleteError && (
          <p
            className="notebook__card-error"
            role="alert"
            data-notebook-entries-error
          >
            {copy.notebook.cardDeleteFailed}
          </p>
        )}

        {cards.length === 0 ? (
          // `entriesEmpty` names the "Fact card" button in plain words; if that
          // button label in `copy.notebook.factCard` ever changes, update both.
          <p className="entries__empty" data-notebook-entries-empty>
            {copy.notebook.entriesEmpty}
          </p>
        ) : (
          <ul className="entries__list">
            {cards.map((card) => {
              const armed = armedId === card.id;
              return (
                <li
                  key={card.id}
                  className="entries__card"
                  data-entry-card={card.id}
                >
                  <h3 className="entries__card-title">{card.title}</h3>

                  <div className="entries__stats">
                    <div className="entries__stat">
                      <span className="entries__stat-label">
                        {copy.notebook.cardSpeed}
                      </span>
                      <span
                        className="entries__pips"
                        role="img"
                        aria-label={format(copy.notebook.cardStatValue, {
                          stat: copy.notebook.cardSpeed,
                          value: card.speed,
                        })}
                      >
                        {Array.from({ length: CARD_STAT_MAX }, (_, i) => i + 1).map(
                          (level) => (
                            <span
                              key={level}
                              className="entries__pip"
                              data-filled={level <= card.speed}
                              aria-hidden="true"
                            />
                          ),
                        )}
                      </span>
                    </div>

                    <div className="entries__stat">
                      <span className="entries__stat-label">
                        {copy.notebook.cardSize}
                      </span>
                      <span
                        className="entries__pips"
                        role="img"
                        aria-label={format(copy.notebook.cardStatValue, {
                          stat: copy.notebook.cardSize,
                          value: card.size,
                        })}
                      >
                        {Array.from({ length: CARD_STAT_MAX }, (_, i) => i + 1).map(
                          (level) => (
                            <span
                              key={level}
                              className="entries__pip"
                              data-filled={level <= card.size}
                              aria-hidden="true"
                            />
                          ),
                        )}
                      </span>
                    </div>
                  </div>

                  {card.habitat && (
                    <p className="entries__line">
                      <span className="entries__line-label">
                        {copy.notebook.cardHabitatLabel}
                      </span>{' '}
                      <span className="entries__line-text">{card.habitat}</span>
                    </p>
                  )}

                  {card.funFact && (
                    <p className="entries__line">
                      <span className="entries__line-label">
                        {copy.notebook.cardFactLabel}
                      </span>{' '}
                      <span className="entries__line-text">{card.funFact}</span>
                    </p>
                  )}

                  <button
                    type="button"
                    className="wb-btn wb-btn--ghost entries__delete"
                    data-entry-delete={card.id}
                    data-armed={armed}
                    aria-label={
                      armed
                        ? format(copy.notebook.deleteCardConfirmLabel, {
                            title: card.title,
                          })
                        : format(copy.notebook.deleteCardLabel, {
                            title: card.title,
                          })
                    }
                    onClick={() => deleteCard(card)}
                  >
                    <Trash
                      weight="duotone"
                      aria-hidden="true"
                      focusable="false"
                    />
                    <span>
                      {armed
                        ? copy.notebook.deleteCardConfirm
                        : copy.notebook.deleteCard}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
