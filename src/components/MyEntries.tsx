import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useState } from 'react';
import { ArrowLeft, NotePencil, Trash } from '@phosphor-icons/react';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  CARD_STAT_MAX,
  clearCardPageLink,
  loadNotebookCards,
  removeNotebookCard,
  type NotebookCard,
} from '../storage/cards';
import {
  loadNotebookPages,
  onNotebookPagesRestored,
  removeNotebookPage,
  type SavedNotebookPage,
} from '../storage/notebookPages';
import {
  categoryHasSpeed,
  storyCategoryForPhoto,
  storyPhotoSrc,
} from '../content/explore';
import { Modal } from './Modal';

/**
 * T-FIX36: Speed shows only for cards that actually saved a speed and, for
 * cards made before the speed fix, only when their story photo is an Animals
 * or Dinosaurs photo (Space and History cards never had a Speed picker).
 */
function cardSpeedValue(card: NotebookCard): number | undefined {
  if (card.speed == null) return undefined;
  if (!card.photo) return card.speed;
  const category = storyCategoryForPhoto(card.photo);
  if (!category) return card.speed;
  return categoryHasSpeed(category) ? card.speed : undefined;
}

type Entry =
  | { kind: 'card'; id: string; createdAt: number; card: NotebookCard }
  | { kind: 'drawing'; id: string; createdAt: number; page: SavedNotebookPage };

function sortEntries(entries: Entry[]): Entry[] {
  // Newest first across both drawings and Fact Cards. Equal timestamps keep
  // stored order, where the later entry is the newer one.
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort(
      (a, b) =>
        b.entry.createdAt - a.entry.createdAt || b.index - a.index,
    )
    .map(({ entry }) => entry);
}

function savedDate(createdAt: number): string {
  try {
    const date = new Date(createdAt);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

/**
 * T9b-2 / T9c-1: My Entries shows saved drawings and Fact Cards together,
 * newest first. Drawings open big with Keep drawing and a two-tap delete.
 * Every panel is Back-aware through Modal and useOverlayHistory.
 */
export function MyEntries({
  onClose,
  onKeepDrawing,
}: {
  onClose: () => void;
  /** T-FIX47: the notebook owns the whole keep step; true means it worked. */
  onKeepDrawing: (page: SavedNotebookPage) => Promise<boolean>;
}) {
  const [cards, setCards] = useState<NotebookCard[]>(() =>
    loadNotebookCards(),
  );
  const [pages, setPages] = useState<SavedNotebookPage[]>([]);
  const [pagesStatus, setPagesStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [armedId, setArmedId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState(false);
  const [viewerPage, setViewerPage] = useState<SavedNotebookPage | null>(null);
  const [viewerArmed, setViewerArmed] = useState(false);
  const [viewerError, setViewerError] = useState<'delete' | 'keep' | null>(
    null,
  );

  // T-MOTION1: deleting a card or drawing lets the list glide closed.
  // The library turns this off by itself under prefers-reduced-motion.
  const [entriesRef] = useAutoAnimate<HTMLUListElement>({
    duration: 220,
    easing: 'ease-out',
  });

  useEffect(() => {
    let active = true;
    const load = () => {
      void loadNotebookPages().then((result) => {
        if (!active) return;
        setPages(result.pages);
        setPagesStatus(result.ok ? 'ready' : 'error');
      });
    };
    load();
    const unsubscribe = onNotebookPagesRestored(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const close = () => {
    onClose();
  };

  const goBack = () => {
    playSound('back');
    close();
  };

  const startDrawing = () => {
    playSound('tap');
    close();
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
    setCards(result.cards);
    setArmedId(null);
  };

  const openDrawing = (page: SavedNotebookPage) => {
    playSound('tap');
    void hapticTap();
    setViewerArmed(false);
    setViewerError(null);
    setViewerPage(page);
  };

  const closeViewer = () => {
    setViewerPage(null);
    setViewerArmed(false);
    setViewerError(null);
  };

  const goViewerBack = () => {
    playSound('back');
    closeViewer();
  };

  const deleteDrawing = async () => {
    const page = viewerPage;
    if (!page) return;
    playSound('tap');
    void hapticTap();
    setViewerError(null);
    if (!viewerArmed) {
      setViewerArmed(true);
      return;
    }
    const removed = await removeNotebookPage(page.id);
    if (!removed) {
      setViewerError('delete');
      return;
    }
    // T-FIX41b: cards that used this drawing lose their link and plain look.
    setCards(clearCardPageLink(page.id).cards);
    setPages((prev) => prev.filter((item) => item.id !== page.id));
    setViewerPage(null);
    setViewerArmed(false);
  };

  /**
   * T-FIX47: the notebook does the saving and the removing. This panel only
   * asks, then closes on success or keeps the drawing open with a short error.
   */
  const keepDrawing = async () => {
    const page = viewerPage;
    if (!page) return;
    playSound('tap');
    void hapticTap();
    setViewerError(null);
    const kept = await onKeepDrawing(page);
    if (!kept) {
      setViewerError('keep');
      return;
    }
    setViewerArmed(false);
    setViewerPage(null);
  };

  const entries = sortEntries([
    ...cards.map((card) => ({
      kind: 'card' as const,
      id: card.id,
      createdAt: card.createdAt,
      card,
    })),
    ...pages.map((page) => ({
      kind: 'drawing' as const,
      id: page.id,
      createdAt: page.createdAt,
      page,
    })),
  ]);

  const viewerDate = viewerPage ? savedDate(viewerPage.createdAt) : '';
  const viewerLinked = viewerPage
    ? cards.some((card) => card.pageId === viewerPage.id)
    : false;

  return (
    <>
      <Modal
        variant="fullscreen"
        labelledBy="notebook-entries-title"
        onClose={close}
        barClassName="reader__bar"
        panelClassName="overlay__panel--reader"
        topBar={
          <div className="reader__nav">
            <button
              type="button"
              className="wb-btn wb-btn--ghost reader__back"
              data-notebook-entries-back
              onClick={goBack}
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

          {deleteError && (
            <p
              className="notebook__card-error"
              role="alert"
              data-notebook-entries-error
            >
              {copy.notebook.cardDeleteFailed}
            </p>
          )}

          {pagesStatus === 'error' && (
            <p
              className="notebook__card-error"
              role="alert"
              data-notebook-pages-error
            >
              {copy.notebook.entriesLoadFailed}
            </p>
          )}

          {pagesStatus === 'loading' ? (
            <p className="entries__empty" data-notebook-entries-loading>
              {copy.notebook.entriesLoading}
            </p>
          ) : entries.length === 0 ? (
            <div className="entries__blank">
              <p className="entries__empty" data-notebook-entries-empty>
                {copy.notebook.entriesEmpty}
              </p>
              <button
                type="button"
                className="wb-btn entries__start"
                data-notebook-entries-start
                onClick={startDrawing}
              >
                {copy.notebook.entriesStart}
              </button>
            </div>
          ) : (
            <ul className="entries__list" ref={entriesRef}>
              {entries.map((entry) => {
                if (entry.kind === 'drawing') {
                  const { page } = entry;
                  const date = savedDate(page.createdAt);
                  return (
                    <li
                      key={entry.id}
                      className="entries__card"
                      data-entry-drawing={page.id}
                    >
                      <button
                        type="button"
                        className="entries__drawing-open"
                        data-entry-drawing-open={page.id}
                        aria-label={format(copy.notebook.drawingOpen, {
                          date,
                        })}
                        onClick={() => openDrawing(page)}
                      >
                        {page.thumbnail ? (
                          <img
                            className="entries__thumb"
                            data-entry-drawing-thumb={page.id}
                            src={page.thumbnail}
                            alt={copy.notebook.drawingAlt}
                            style={{ background: page.paper }}
                          />
                        ) : (
                          <span
                            className="entries__thumb entries__thumb--blank"
                            aria-hidden="true"
                          />
                        )}
                        <span className="entries__card-meta">
                          <span className="entries__card-title">
                            {copy.notebook.drawingTitle}
                          </span>
                          <span className="entries__card-date">
                            {date}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                }

                const { card } = entry;
                const cardDate = savedDate(card.createdAt);
                const armed = armedId === card.id;
                const cardSpeed = cardSpeedValue(card);
                const picturePage = card.pageId
                  ? pages.find((page) => page.id === card.pageId)
                  : undefined;
                const drawingPicture = picturePage?.thumbnail ?? '';
                const storyPhoto = !drawingPicture ? (card.photo ?? '') : '';
                const picture =
                  drawingPicture || (storyPhoto ? storyPhotoSrc(storyPhoto) : '');
                return (
                  <li
                    key={card.id}
                    className="entries__card"
                    data-entry-card={card.id}
                  >
                    <div className="entries__card-meta">
                      <h3 className="entries__card-title">{card.title}</h3>
                      <span
                        className="entries__card-date"
                        data-entry-card-date={card.id}
                      >
                        {cardDate}
                      </span>
                    </div>

                    {picture ? (
                      <img
                        className="entries__card-picture"
                        data-entry-card-picture={card.id}
                        data-card-photo={storyPhoto ? 'true' : undefined}
                        src={picture}
                        alt={
                          storyPhoto
                            ? copy.notebook.cardStoryPhotoAlt
                            : copy.notebook.cardPictureAlt
                        }
                        style={
                          drawingPicture && picturePage
                            ? { background: picturePage.paper }
                            : undefined
                        }
                      />
                    ) : (
                      <span
                        className="wb-medallion entries__card-medallion"
                        data-entry-card-medallion={card.id}
                        aria-hidden="true"
                      >
                        <NotePencil weight="duotone" focusable="false" />
                      </span>
                    )}

                    <div className="entries__stats">
                      {cardSpeed != null && (
                        <div
                          className="entries__stat"
                          data-entry-card-speed={card.id}
                        >
                          <span className="entries__stat-label">
                            {copy.notebook.cardSpeed}
                          </span>
                          <span
                            className="entries__pips"
                            role="img"
                            aria-label={format(copy.notebook.cardStatValue, {
                              stat: copy.notebook.cardSpeed,
                              value: cardSpeed,
                            })}
                          >
                            {Array.from(
                              { length: CARD_STAT_MAX },
                              (_, i) => i + 1,
                            ).map((level) => (
                              <span
                                key={level}
                                className="entries__pip"
                                data-filled={level <= cardSpeed}
                                aria-hidden="true"
                              />
                            ))}
                          </span>
                        </div>
                      )}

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
                          {Array.from(
                            { length: CARD_STAT_MAX },
                            (_, i) => i + 1,
                          ).map((level) => (
                            <span
                              key={level}
                              className="entries__pip"
                              data-filled={level <= card.size}
                              aria-hidden="true"
                            />
                          ))}
                        </span>
                      </div>
                    </div>

                    {card.habitat && (
                      <p className="entries__line">
                        <span className="entries__line-label">
                          {copy.notebook.cardHabitatLabel}
                        </span>{' '}
                        <span className="entries__line-text">
                          {card.habitat}
                        </span>
                      </p>
                    )}

                    {card.funFact && (
                      <p className="entries__line">
                        <span className="entries__line-label">
                          {copy.notebook.cardFactLabel}
                        </span>{' '}
                        <span className="entries__line-text">
                          {card.funFact}
                        </span>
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

      {viewerPage && (
        <Modal
          variant="fullscreen"
          labelledBy="notebook-drawing-title"
          describedBy="notebook-drawing-date"
          onClose={closeViewer}
          barClassName="reader__bar"
          panelClassName="overlay__panel--reader"
          topBar={
            <div className="reader__nav">
              <button
                type="button"
                className="wb-btn wb-btn--ghost reader__back"
                data-notebook-drawing-back
                onClick={goViewerBack}
              >
                <ArrowLeft
                  weight="bold"
                  aria-hidden="true"
                  focusable="false"
                />
                <span>{copy.notebook.entriesBack}</span>
              </button>
            </div>
          }
        >
          <div className="drawing-viewer" data-notebook-drawing-viewer>
            <p className="overlay__eyebrow">{copy.tabs.notebook.label}</p>
            <h2 className="overlay__title" id="notebook-drawing-title">
              {copy.notebook.drawingViewerTitle}
            </h2>
            <p className="overlay__body" id="notebook-drawing-date">
              {format(copy.notebook.drawingViewerDate, { date: viewerDate })}
            </p>

            {viewerPage.thumbnail ? (
              <img
                className="drawing-viewer__image"
                data-notebook-drawing-image
                src={viewerPage.thumbnail}
                alt={copy.notebook.drawingAlt}
                style={{ background: viewerPage.paper }}
              />
            ) : (
              <div
                className="drawing-viewer__image drawing-viewer__image--blank"
                aria-hidden="true"
                style={{ background: viewerPage.paper }}
              />
            )}

            {viewerError && (
              <p
                className="notebook__card-error"
                role="alert"
                data-notebook-drawing-error={viewerError}
              >
                {viewerError === 'keep'
                  ? copy.notebook.keepDrawingFailed
                  : copy.notebook.drawingDeleteFailed}
              </p>
            )}

            {viewerLinked && viewerArmed && (
              <p
                className="notebook__card-error"
                role="status"
                data-notebook-drawing-linked-warning
              >
                {copy.notebook.deleteDrawingUsed}
              </p>
            )}

            <div className="drawing-viewer__actions">
              <button
                type="button"
                className="wb-btn wb-btn--gold drawing-viewer__btn"
                data-notebook-keep-drawing
                onClick={() => void keepDrawing()}
              >
                {copy.notebook.keepDrawing}
              </button>
              <button
                type="button"
                className="wb-btn wb-btn--ghost drawing-viewer__btn drawing-viewer__delete"
                data-notebook-drawing-delete
                data-armed={viewerArmed}
                onClick={() => void deleteDrawing()}
              >
                <Trash
                  weight="duotone"
                  aria-hidden="true"
                  focusable="false"
                />
                <span>
                  {viewerArmed
                    ? viewerLinked
                      ? copy.notebook.deleteDrawingUsedConfirm
                      : copy.notebook.deleteDrawingConfirm
                    : copy.notebook.deleteDrawing}
                </span>
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
