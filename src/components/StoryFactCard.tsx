import { useState } from 'react';
import {
  articlePhotoAlt,
  articlePhotoFile,
  articlePhotoSrc,
  categoryHasSpeed,
  type ExploreArticle,
} from '../content/explore';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import {
  CARD_STAT_MAX,
  CARD_STAT_MIN,
  addNotebookCard,
} from '../storage/cards';
import { Modal } from './Modal';

const STAT_LEVELS = Array.from(
  { length: CARD_STAT_MAX - CARD_STAT_MIN + 1 },
  (_, index) => CARD_STAT_MIN + index,
);

/** T-POLISH14: the fact box holds this many letters; warn near the end. */
const FACT_MAX_LENGTH = 180;
const FACT_LEFT_WARN_AT = 30;

type StoryFactCardProps = {
  article: ExploreArticle;
  onClose: () => void;
  onSaved: () => void;
};

/**
 * T9c-3a: `Make a fact card` at the end of a story opens the Field Notebook
 * card form already filled in from the story: title, habitat and the first fun
 * fact. The kid can tap one of the story's facts or type their own, set Speed
 * and Size with the same bars as the notebook, and save a normal local Fact
 * Card. Back closes this dialog one level and returns to the story.
 */
export function StoryFactCard({
  article,
  onClose,
  onSaved,
}: StoryFactCardProps) {
  const [name, setName] = useState(article.title);
  const [speed, setSpeed] = useState(3);
  const [size, setSize] = useState(3);
  const [habitat, setHabitat] = useState(article.habitat ?? '');
  const [fact, setFact] = useState(article.facts[0] ?? '');
  const [usePhoto, setUsePhoto] = useState(true);
  const [error, setError] = useState(false);
  const showSpeed = categoryHasSpeed(article.category);
  const placeholders = copy.explore.factCardPlaceholders[article.category];
  const factLeft = FACT_MAX_LENGTH - fact.length;
  const canSave = Boolean(name.trim() && fact.trim());
  const saveHint = canSave
    ? ''
    : !name.trim() && !fact.trim()
      ? copy.notebook.cardMissingBoth
      : !name.trim()
        ? copy.notebook.cardMissingName
        : copy.notebook.cardMissingFact;

  const pickFact = (next: string) => {
    playSound('tap');
    void hapticTap();
    setFact(next);
  };

  const save = () => {
    if (!name.trim() || !fact.trim()) return;
    const { saved } = addNotebookCard({
      title: name,
      ...(showSpeed ? { speed } : {}),
      size,
      habitat,
      funFact: fact,
      photo: usePhoto ? articlePhotoFile(article) : undefined,
    });
    playSound(saved ? 'favorite-on' : 'tap');
    void hapticTap();
    if (!saved) {
      setError(true);
      return;
    }
    setError(false);
    onSaved();
    onClose();
  };

  return (
    <Modal
      variant="dialog"
      panelClassName="overlay__panel--sheet"
      labelledBy="story-fact-card-title"
      describedBy="story-fact-card-intro"
      onClose={onClose}
    >
      <div className="overlay__sheet-body" data-story-fact-card-body>
      <h2 className="overlay__title" id="story-fact-card-title">
        {copy.explore.factCardTitle}
      </h2>
      <p className="overlay__body" id="story-fact-card-intro">
        {copy.explore.factCardIntro}
      </p>
      <form
        className="notebook__card-form"
        data-story-fact-card-form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        {error && (
          <p
            className="notebook__card-error"
            role="alert"
            data-story-fact-card-error
          >
            {copy.notebook.cardSaveFailed}
          </p>
        )}

        <div className="notebook__card-picture story-card__photo">
          <span className="notebook__field-label">
            {copy.explore.factCardPhotoLabel}
          </span>
          <img
            className="notebook__card-preview"
            data-story-fact-card-preview
            data-enabled={usePhoto}
            src={articlePhotoSrc(article)}
            alt={articlePhotoAlt(article)}
          />
          <button
            type="button"
            role="switch"
            aria-checked={usePhoto}
            className="notebook__switch"
            data-story-fact-card-use-photo
            onClick={() => {
              playSound('tap');
              void hapticTap();
              setUsePhoto((value) => !value);
            }}
          >
            <span className="notebook__switch-track" aria-hidden="true">
              <span className="notebook__switch-thumb" />
            </span>
            <span>{copy.explore.factCardUsePhoto}</span>
          </button>
        </div>

        <label className="notebook__field">
          <span className="notebook__field-label">
            {copy.notebook.cardNameLabel}
          </span>
          <input
            className="notebook__input"
            data-story-fact-card-name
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
          <fieldset className="notebook__stat" data-story-fact-card-speed-field>
            <legend className="notebook__field-label">
              {copy.notebook.cardSpeed}
            </legend>
            <div
              className="notebook__stat-bar"
              role="group"
              aria-label={copy.notebook.cardSpeed}
            >
              {STAT_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  className="notebook__stat-pip"
                  data-story-fact-card-speed={level}
                  data-filled={level <= speed}
                  aria-pressed={speed === level}
                  aria-label={format(copy.notebook.cardStatLevel, {
                    stat: copy.notebook.cardSpeed,
                    level,
                  })}
                  onClick={() => {
                    playSound('tap');
                    void hapticTap();
                    setSpeed(level);
                  }}
                >
                  <span className="notebook__stat-mark" aria-hidden="true" />
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset className="notebook__stat">
          <legend className="notebook__field-label">
            {copy.notebook.cardSize}
          </legend>
          <div
            className="notebook__stat-bar"
            role="group"
            aria-label={copy.notebook.cardSize}
          >
            {STAT_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                className="notebook__stat-pip"
                data-story-fact-card-size={level}
                data-filled={level <= size}
                aria-pressed={size === level}
                aria-label={format(copy.notebook.cardStatLevel, {
                  stat: copy.notebook.cardSize,
                  level,
                })}
                onClick={() => {
                  playSound('tap');
                  void hapticTap();
                  setSize(level);
                }}
              >
                <span className="notebook__stat-mark" aria-hidden="true" />
              </button>
            ))}
          </div>
        </fieldset>

        <label className="notebook__field">
          <span className="notebook__field-label">
            {copy.notebook.cardHabitatLabel}
          </span>
          <input
            className="notebook__input"
            data-story-fact-card-habitat
            type="text"
            autoComplete="off"
            maxLength={60}
            placeholder={placeholders.habitat}
            value={habitat}
            onChange={(event) => setHabitat(event.target.value)}
          />
        </label>

        {article.facts.length > 0 && (
          <fieldset className="story-card__facts">
            <legend className="notebook__field-label">
              {copy.explore.factCardPickFact}
            </legend>
            {article.facts.map((storyFact, index) => (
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
            {copy.explore.factCardOwnFact}
          </span>
          <textarea
            className="notebook__input notebook__input--fact"
            data-story-fact-card-fact
            rows={2}
            maxLength={FACT_MAX_LENGTH}
            placeholder={placeholders.fact}
            value={fact}
            onChange={(event) => setFact(event.target.value)}
          />
          {factLeft <= FACT_LEFT_WARN_AT && (
            <span
              className="notebook__field-hint"
              data-story-fact-card-left
              aria-live="polite"
            >
              {format(copy.explore.factCardCharsLeft, { count: factLeft })}
            </span>
          )}
        </label>

        <div className="notebook__confirm">
          <button
            type="submit"
            className="wb-btn wb-btn--gold notebook__confirm-btn"
            data-story-fact-card-save
            disabled={!canSave}
          >
            {copy.explore.factCardSave}
          </button>
          {!canSave && (
            <p
              className="notebook__field-hint"
              data-story-fact-card-hint
              aria-live="polite"
            >
              {saveHint}
            </p>
          )}
          <button
            type="button"
            className="wb-btn wb-btn--ghost notebook__confirm-btn"
            data-story-fact-card-cancel
            onClick={onClose}
          >
            {copy.explore.factCardCancel}
          </button>
        </div>
      </form>
      </div>
    </Modal>
  );
}
