import { useEffect, useRef, useState } from 'react';
import {
  categoryHasSpeed,
  type ExploreCategory,
} from '../content/explore';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  addNotebookCard,
  CARD_STAT_MAX,
  CARD_STAT_MIN,
} from '../storage/cards';
import { removeNotebookPage } from '../storage/notebookPages';
import { Modal } from './Modal';

const STAT_LEVELS = Array.from(
  { length: CARD_STAT_MAX - CARD_STAT_MIN + 1 },
  (_unused, index) => CARD_STAT_MIN + index,
);

/** T-POLISH14: the fact box holds this many letters; warn near the end. */
const FACT_MAX_LENGTH = 180;
const FACT_LEFT_WARN_AT = 30;

export type FactCardVariant = 'story' | 'notebook';

function StatBar({
  label,
  value,
  dataAttr,
  fieldAttr,
  minLabel,
  maxLabel,
  onChange,
}: {
  label: string;
  value: number;
  dataAttr: string;
  fieldAttr?: string;
  minLabel?: string;
  maxLabel?: string;
  onChange: (level: number) => void;
}) {
  return (
    <fieldset
      className="notebook__stat"
      {...(fieldAttr ? { [fieldAttr]: true } : {})}
    >
      <legend className="notebook__field-label">{label}</legend>
      <div className="notebook__stat-bar" role="group" aria-label={label}>
        {STAT_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            className="notebook__stat-pip"
            {...{ [dataAttr]: level }}
            data-filled={level <= value}
            aria-pressed={value === level}
            aria-label={format(copy.notebook.cardStatLevel, {
              stat: label,
              level,
            })}
            onClick={() => {
              playSound('tap');
              void hapticTap();
              onChange(level);
            }}
          >
            <span className="notebook__stat-mark" aria-hidden="true" />
          </button>
        ))}
      </div>
      {(minLabel || maxLabel) && (
        <div className="notebook__stat-scale" data-stat-scale>
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      )}
    </fieldset>
  );
}

export type FactCardPhoto = {
  /** Image shown in the card preview. */
  src: string;
  alt: string;
  /** Bundled story photo saved on a story card. */
  file?: string;
  /** Notebook drawing paper color for the letterbox sides. */
  paper?: string;
};

type FactCardFormProps = {
  variant: FactCardVariant;
  /** Whether the sheet is open; kept for the notebook so typed text survives. */
  open: boolean;
  /** Story shelf: picks placeholders and whether Speed shows. */
  category?: ExploreCategory;
  initialName?: string;
  initialHabitat?: string;
  initialFact?: string;
  /** Story fun facts offered as one-tap choices. */
  facts?: readonly string[];
  /** Photo or drawing preview; leaving it out hides the picture row. */
  photo?: FactCardPhoto;
  /** Notebook only: save the current drawing and return its page id. */
  saveDrawing?: () => Promise<{
    pageId?: string;
    full?: boolean;
    failed?: boolean;
  }>;
  /** Notebook only: show the "Card saved." line below the sheet. */
  saved?: boolean;
  onClose: () => void;
  onSaved: () => void;
};

/**
 * T-ARCH2: one shared Fact Card form for both the story sheet and the Field
 * Notebook sheet. Holds the fields, the trimmed required name and fun fact, the
 * per-shelf placeholders, Speed only for animal shelves, the photo choice, the
 * disabled Save look with its hint, and the notebook's Card saved line. The
 * `variant` keeps every existing `data-story-fact-card-*` and
 * `data-notebook-card-*` test hook.
 */
export function FactCardForm({
  variant,
  open,
  category,
  initialName = '',
  initialHabitat = '',
  initialFact = '',
  facts = [],
  photo,
  saveDrawing,
  saved = false,
  onClose,
  onSaved,
}: FactCardFormProps) {
  const isStory = variant === 'story';
  const [name, setName] = useState(initialName);
  const [speed, setSpeed] = useState(3);
  const [size, setSize] = useState(3);
  const [habitat, setHabitat] = useState(initialHabitat);
  const [fact, setFact] = useState(initialFact);
  const [usePhoto, setUsePhoto] = useState(Boolean(photo));
  const [error, setError] = useState<'failed' | 'full' | null>(null);
  const savingRef = useRef(false);
  const savedRef = useRef<HTMLParagraphElement | null>(null);

  const showSpeed = isStory
    ? Boolean(category && categoryHasSpeed(category))
    : true;
  const placeholders = category
    ? copy.explore.factCardPlaceholders[category]
    : {
        name: copy.notebook.cardNamePlaceholder,
        habitat: copy.notebook.cardHabitatPlaceholder,
        fact: copy.notebook.cardFactPlaceholder,
      };
  const factLeft = FACT_MAX_LENGTH - fact.length;
  const canSave = Boolean(name.trim() && fact.trim());
  const saveHint = canSave
    ? ''
    : !name.trim() && !fact.trim()
      ? copy.notebook.cardMissingBoth
      : !name.trim()
        ? copy.notebook.cardMissingName
        : copy.notebook.cardMissingFact;

  const attrs = isStory
    ? {
        body: 'data-story-fact-card-body',
        form: 'data-story-fact-card-form',
        error: 'data-story-fact-card-error',
        picture: '',
        preview: 'data-story-fact-card-preview',
        photoToggle: 'data-story-fact-card-use-photo',
        name: 'data-story-fact-card-name',
        speedField: 'data-story-fact-card-speed-field',
        speed: 'data-story-fact-card-speed',
        size: 'data-story-fact-card-size',
        habitat: 'data-story-fact-card-habitat',
        fact: 'data-story-fact-card-fact',
        factLeft: 'data-story-fact-card-left',
        save: 'data-story-fact-card-save',
        hint: 'data-story-fact-card-hint',
      }
    : {
        body: 'data-notebook-card-body',
        form: 'data-notebook-card-form',
        error: 'data-notebook-card-error',
        picture: 'data-notebook-card-picture',
        preview: 'data-notebook-card-preview',
        photoToggle: 'data-notebook-card-use-drawing',
        name: 'data-notebook-card-name',
        speedField: '',
        speed: 'data-notebook-speed',
        size: 'data-notebook-size',
        habitat: 'data-notebook-card-habitat',
        fact: 'data-notebook-card-fact',
        factLeft: '',
        save: 'data-notebook-card-save',
        hint: 'data-notebook-card-hint',
      };

  // Opening the notebook sheet defaults the drawing switch on when a preview
  // exists; closing drops any old error, as the separate sheets did before.
  useEffect(() => {
    setError(null);
    if (!open) return;
    if (!isStory) setUsePhoto(Boolean(photo?.src));
  }, [open, isStory, photo?.src]);

  useEffect(() => {
    if (!saved) return;
    // Wait one frame so the closed dialog has handed scrolling back to the page.
    const frame = window.requestAnimationFrame(() => {
      savedRef.current?.scrollIntoView({ block: 'center', inline: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [saved]);

  const pickFact = (next: string) => {
    playSound('tap');
    void hapticTap();
    setFact(next);
  };

  const save = async () => {
    if (!canSave || savingRef.current) return;
    savingRef.current = true;
    setError(null);
    let pageId: string | undefined;
    if (!isStory && usePhoto && saveDrawing) {
      const drawing = await saveDrawing();
      if (drawing.full || drawing.failed) {
        savingRef.current = false;
        playSound('tap');
        void hapticTap();
        setError(drawing.full ? 'full' : 'failed');
        return;
      }
      pageId = drawing.pageId;
    }
    const result = addNotebookCard({
      title: name,
      ...(showSpeed ? { speed } : {}),
      size,
      habitat,
      funFact: fact,
      ...(isStory
        ? { photo: usePhoto ? photo?.file : undefined }
        : { pageId }),
    });
    if (!result.saved) {
      // T-FIX48: a retry must not leave a copy of the drawing behind.
      if (!isStory && pageId) await removeNotebookPage(pageId);
      savingRef.current = false;
      playSound('tap');
      void hapticTap();
      setError(result.full ? 'full' : 'failed');
      return;
    }
    savingRef.current = false;
    playSound('favorite-on');
    void hapticTap();
    setError(null);
    setName('');
    setSpeed(3);
    setSize(3);
    setHabitat('');
    setFact('');
    setUsePhoto(false);
    onSaved();
    onClose();
  };

  const titleId = isStory ? 'story-fact-card-title' : 'notebook-card-title';
  const introId = isStory ? 'story-fact-card-intro' : undefined;
  const title = isStory ? copy.explore.factCardTitle : copy.notebook.cardTitle;
  const intro = isStory ? copy.explore.factCardIntro : undefined;

  return (
    <>
      {open && (
        <Modal
          variant="dialog"
          panelClassName="overlay__panel--sheet"
          labelledBy={titleId}
          describedBy={introId}
          onClose={onClose}
        >
          <div
            className="overlay__sheet-body"
            {...{ [attrs.body]: true }}
          >
            <h2 className="overlay__title" id={titleId}>
              {title}
            </h2>
            {intro && (
              <p className="overlay__body" id={introId}>
                {intro}
              </p>
            )}
            <form
              className="notebook__card-form"
              {...{ [attrs.form]: true }}
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              {error && (
                <p
                  className="notebook__card-error"
                  role="alert"
                  {...{ [attrs.error]: true }}
                >
                  {error === 'full'
                    ? copy.notebook.savesFull
                    : copy.notebook.cardSaveFailed}
                </p>
              )}

              {photo && (
                <div
                  className={
                    isStory
                      ? 'notebook__card-picture story-card__photo'
                      : 'notebook__card-picture'
                  }
                  {...(attrs.picture ? { [attrs.picture]: true } : {})}
                >
                  <span className="notebook__field-label">
                    {isStory
                      ? copy.explore.factCardPhotoLabel
                      : copy.notebook.cardPictureLabel}
                  </span>
                  <img
                    className="notebook__card-preview"
                    {...{ [attrs.preview]: true }}
                    data-enabled={usePhoto}
                    src={photo.src}
                    alt={photo.alt}
                    style={
                      photo.paper ? { background: photo.paper } : undefined
                    }
                  />
                  <button
                    type="button"
                    role="switch"
                    aria-checked={usePhoto}
                    className="notebook__switch"
                    {...{ [attrs.photoToggle]: true }}
                    onClick={() => {
                      playSound('tap');
                      void hapticTap();
                      setUsePhoto((value) => !value);
                    }}
                  >
                    <span className="notebook__switch-track" aria-hidden="true">
                      <span className="notebook__switch-thumb" />
                    </span>
                    <span>
                      {isStory
                        ? copy.explore.factCardUsePhoto
                        : copy.notebook.cardUseDrawing}
                    </span>
                  </button>
                </div>
              )}

              <label className="notebook__field">
                <span className="notebook__field-label">
                  {copy.notebook.cardNameLabel}
                </span>
                <input
                  className="notebook__input"
                  {...{ [attrs.name]: true }}
                  type="text"
                  autoComplete="off"
                  maxLength={40}
                  placeholder={placeholders.name}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </label>

              {showSpeed && (
                <StatBar
                  label={copy.notebook.cardSpeed}
                  value={speed}
                  dataAttr={attrs.speed}
                  fieldAttr={attrs.speedField}
                  minLabel={copy.notebook.cardSpeedSlow}
                  maxLabel={copy.notebook.cardSpeedFast}
                  onChange={setSpeed}
                />
              )}

              <StatBar
                label={copy.notebook.cardSize}
                value={size}
                dataAttr={attrs.size}
                minLabel={copy.notebook.cardSizeSmall}
                maxLabel={copy.notebook.cardSizeHuge}
                onChange={setSize}
              />

              <label className="notebook__field">
                <span className="notebook__field-label">
                  {copy.notebook.cardHabitatLabel}
                </span>
                <input
                  className="notebook__input"
                  {...{ [attrs.habitat]: true }}
                  type="text"
                  autoComplete="off"
                  maxLength={60}
                  placeholder={placeholders.habitat}
                  value={habitat}
                  onChange={(event) => setHabitat(event.target.value)}
                />
              </label>

              {facts.length > 0 && (
                <fieldset className="story-card__facts">
                  <legend className="notebook__field-label">
                    {copy.explore.factCardPickFact}
                  </legend>
                  {facts.map((storyFact, index) => (
                    <button
                      key={storyFact}
                      type="button"
                      className="story-card__fact"
                      data-story-fact-choice={index}
                      aria-pressed={fact === storyFact}
                      onClick={() => pickFact(storyFact)}
                    >
                      {storyFact}
                    </button>
                  ))}
                </fieldset>
              )}

              <label className="notebook__field">
                <span className="notebook__field-label">
                  {isStory
                    ? copy.explore.factCardOwnFact
                    : copy.notebook.cardFactLabel}
                </span>
                <textarea
                  className="notebook__input notebook__input--fact"
                  {...{ [attrs.fact]: true }}
                  rows={2}
                  maxLength={FACT_MAX_LENGTH}
                  placeholder={placeholders.fact}
                  value={fact}
                  onChange={(event) => setFact(event.target.value)}
                />
                {isStory && factLeft <= FACT_LEFT_WARN_AT && (
                  <span
                    className="notebook__field-hint"
                    {...{ [attrs.factLeft]: true }}
                    aria-live="polite"
                  >
                    {format(copy.explore.factCardCharsLeft, {
                      count: factLeft,
                    })}
                  </span>
                )}
              </label>

              <div className="notebook__confirm">
                <button
                  type="submit"
                  className="wb-btn wb-btn--gold notebook__confirm-btn"
                  {...{ [attrs.save]: true }}
                  disabled={!canSave}
                >
                  {isStory ? copy.explore.factCardSave : copy.notebook.cardSave}
                </button>
                {!canSave && (
                  <p
                    className="notebook__field-hint"
                    {...{ [attrs.hint]: true }}
                    aria-live="polite"
                  >
                    {saveHint}
                  </p>
                )}
              </div>
            </form>
          </div>
        </Modal>
      )}
      {!isStory && saved && (
        <p
          ref={savedRef}
          className="notebook__card-saved"
          role="status"
          data-notebook-card-status="saved"
        >
          {copy.notebook.cardSaved}
        </p>
      )}
    </>
  );
}
