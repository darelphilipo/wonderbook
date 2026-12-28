/**
 * T10a-3: Readers in Parents' Corner. Grown-ups add, edit and delete the
 * readers kept on this device (up to four). Each nickname is optional and
 * stays on this device only. Loaded lazily behind the parental gate.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  READER_PICTURES,
  readerName,
  readerPictures,
  type ReaderPicture,
} from '../content/readers';
import { copy, format } from '../i18n';
import { hapticSuccess, hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { READING_LEVELS, type ReadingLevel } from '../storage/preferences';
import {
  MAX_NAME_LENGTH,
  MAX_PROFILES,
  addProfile,
  deleteProfile,
  editProfile,
  type Profile,
} from '../storage/profiles';
import { ReaderPictureMark } from './ReaderSwitcher';

type FormState = { kind: 'add' } | { kind: 'edit'; id: string };
type ErrorState = 'save' | 'delete' | null;

type ReadersPanelProps = {
  profiles: Profile[];
  activeId: string;
  readingLevel: ReadingLevel;
  onProfilesChange: () => void;
};

export function ReadersPanel({
  profiles,
  activeId,
  readingLevel,
  onProfilesChange,
}: ReadersPanelProps) {
  const [form, setForm] = useState<FormState | null>(null);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<ReaderPicture>('paw');
  const [level, setLevel] = useState<ReadingLevel>(readingLevel);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<ErrorState>(null);
  const aliveRef = useRef(true);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);

  const pictures = readerPictures(profiles);
  const takenPictures = new Set<ReaderPicture>(
    form?.kind === 'edit'
      ? pictures.filter((_picture, index) => profiles[index].id !== form.id)
      : pictures,
  );
  const editingIndex =
    form?.kind === 'edit'
      ? profiles.findIndex((reader) => reader.id === form.id)
      : -1;
  const namePlaceholder =
    form?.kind === 'edit' && editingIndex >= 0
      ? readerName({ name: '' }, editingIndex)
      : format(copy.readers.defaultName, { number: profiles.length + 1 });

  const tap = () => {
    playSound('tap');
    void hapticTap();
  };

  const closeForm = () => {
    tap();
    setForm(null);
    setError(null);
  };

  const openAdd = () => {
    tap();
    const taken = new Set<ReaderPicture>(pictures);
    const free =
      READER_PICTURES.find((picture) => !taken.has(picture)) ??
      READER_PICTURES[0];
    setDeleteId(null);
    setError(null);
    setName('');
    setAvatar(free);
    setLevel(readingLevel);
    setForm({ kind: 'add' });
  };

  const openEdit = (reader: Profile, index: number) => {
    tap();
    setDeleteId(null);
    setError(null);
    setName(reader.name);
    setAvatar(pictures[index]);
    setForm({ kind: 'edit', id: reader.id });
  };

  const armDelete = (id: string) => {
    tap();
    setForm(null);
    setError(null);
    setDeleting(false);
    setDeleteId(id);
  };

  const cancelDelete = () => {
    tap();
    setDeleteId(null);
    setError(null);
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form) return;
    tap();
    setError(null);
    const saved =
      form.kind === 'add'
        ? addProfile(name, avatar, level) !== null
        : editProfile(form.id, name, avatar);
    if (!saved) {
      setError('save');
      return;
    }
    setForm(null);
    setName('');
    onProfilesChange();
    playSound('gate-unlock');
    void hapticSuccess();
  };

  const confirmDelete = async (id: string) => {
    if (deleting) return;
    tap();
    setDeleting(true);
    setError(null);
    const deleted = await deleteProfile(id);
    if (deleted) onProfilesChange();
    if (!aliveRef.current) return;
    setDeleting(false);
    if (!deleted) {
      setError('delete');
      return;
    }
    setDeleteId(null);
    playSound('gate-unlock');
    void hapticSuccess();
  };

  return (
    <section
      className="parents-readers"
      data-parents-readers
      aria-labelledby="parents-readers-title"
    >
      <h3 className="parents-readers__title" id="parents-readers-title">
        {copy.readers.sectionTitle}
      </h3>
      <p className="parents-readers__body">{copy.readers.sectionBody}</p>

      <ul className="parents-readers__list">
        {profiles.map((reader, index) => {
          const picture = pictures[index];
          const name = readerName(reader, index);
          const isActive = reader.id === activeId;
          const armed = deleteId === reader.id;
          return (
            <li
              key={reader.id}
              className="reader-row"
              data-reader-row={reader.id}
              data-reader-picture={picture}
              data-reader-active={isActive ? 'true' : 'false'}
            >
              <span className="reader-row__main">
                <span
                  className={`reader-row__picture wb-medallion reader-picture--${picture}`}
                  aria-hidden="true"
                >
                  <ReaderPictureMark picture={picture} />
                </span>
                <span className="reader-row__name">{name}</span>
              </span>
              <div className="reader-row__actions">
                <button
                  type="button"
                  className="wb-btn wb-btn--ghost reader-row__button"
                  data-reader-edit={reader.id}
                  aria-label={format(copy.readers.editNamed, { name })}
                  onClick={() => openEdit(reader, index)}
                >
                  {copy.readers.edit}
                </button>
                {isActive ? (
                  // With one reader there is nobody to change to, so say nothing.
                  profiles.length > 1 && (
                    <p
                      className="reader-row__blocked"
                      data-reader-delete-blocked
                    >
                      {copy.readers.deleteBlocked}
                    </p>
                  )
                ) : (
                  <button
                    type="button"
                    className="wb-btn wb-btn--ghost reader-row__button"
                    data-reader-delete={reader.id}
                    aria-label={format(copy.readers.deleteNamed, { name })}
                    aria-expanded={armed}
                    onClick={() => armDelete(reader.id)}
                  >
                    {copy.readers.delete}
                  </button>
                )}
              </div>
              {armed && (
                <div
                  className="reader-delete"
                  data-reader-delete-confirm={reader.id}
                >
                  <p className="reader-delete__title">
                    {format(copy.readers.deletePrompt, { name })}
                  </p>
                  <p className="reader-delete__body">
                    {copy.readers.deleteIntro}
                  </p>
                  <ul className="reader-delete__list">
                    {copy.readers.deleteItems.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  <p className="reader-delete__warning">
                    {copy.readers.deleteWarning}
                  </p>
                  <div className="reader-delete__actions">
                    <div className="reader-delete__buttons">
                      <button
                        type="button"
                        className="wb-btn wb-btn--ghost reader-action-button"
                        data-reader-delete-cancel
                        disabled={deleting}
                        onClick={cancelDelete}
                      >
                        {copy.readers.cancelButton}
                      </button>
                      <button
                        type="button"
                        className="wb-btn wb-btn--gold reader-action-button"
                        data-reader-delete-confirm-button
                        disabled={deleting}
                        onClick={() => void confirmDelete(reader.id)}
                      >
                        {copy.readers.deleteConfirm}
                      </button>
                    </div>
                    {error === 'delete' && (
                      <p
                        ref={errorRef}
                        className="readers__error"
                        role="alert"
                        data-reader-error="delete"
                      >
                        {copy.readers.deleteError}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {form ? (
        <form
          className="reader-form"
          data-reader-form={form.kind}
          onSubmit={handleSave}
        >
          <h4 className="reader-form__title">
            {form.kind === 'add'
              ? copy.readers.addTitle
              : copy.readers.editTitle}
          </h4>
          <label className="reader-form__label" htmlFor="reader-form-name">
            {copy.readers.nameLabel}
          </label>
          <input
            id="reader-form-name"
            className="reader-form__input"
            data-reader-name-input
            type="text"
            value={name}
            maxLength={MAX_NAME_LENGTH}
            placeholder={namePlaceholder}
            autoComplete="off"
            aria-describedby="reader-form-name-hint"
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          <p className="reader-form__hint" id="reader-form-name-hint">
            {copy.readers.nameHint}
          </p>

          <fieldset className="reader-form__group">
            <legend className="setup__legend">{copy.readers.pictureLabel}</legend>
            <div className="reader-form__picture-grid">
              {READER_PICTURES.map((picture) => {
                const taken = takenPictures.has(picture);
                const selected = avatar === picture;
                const label = copy.readers.pictures[picture];
                return (
                  <button
                    key={picture}
                    type="button"
                    className="reader-form__picture"
                    data-reader-picture-option={picture}
                    data-taken={taken ? 'true' : 'false'}
                    data-selected={selected ? 'true' : 'false'}
                    aria-pressed={selected}
                    disabled={taken}
                    onClick={() => {
                      tap();
                      setAvatar(picture);
                      setError(null);
                    }}
                  >
                    <span
                      className={`reader-form__picture-mark wb-medallion reader-picture--${picture}`}
                      aria-hidden="true"
                    >
                      <ReaderPictureMark picture={picture} />
                    </span>
                    <span className="reader-form__picture-name">{label}</span>
                    {taken && (
                      <span className="reader-form__picture-taken">
                        {copy.readers.taken}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {form.kind === 'add' && (
            <fieldset className="setup__levels reader-form__group">
              <legend className="setup__legend">
                {copy.parents.readingLevelLabel}
              </legend>
              <div className="setup__options">
                {READING_LEVELS.map((option) => {
                  const optionCopy = copy.setup.levels[option];
                  const selected = level === option;
                  return (
                    <label
                      key={option}
                      className="setup__level"
                      data-level={option}
                      data-selected={selected}
                    >
                      <input
                        className="setup__radio"
                        type="radio"
                        name="reader-form-level"
                        value={option}
                        checked={selected}
                        onChange={() => {
                          setLevel(option);
                          setError(null);
                        }}
                      />
                      <span className="setup__level-text">
                        <span className="setup__level-head">
                          <span className="setup__level-name">
                            {optionCopy.label}
                          </span>
                          <span className="setup__level-age">
                            {optionCopy.age}
                          </span>
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          <div className="reader-form__actions">
            <div className="reader-form__buttons">
              <button
                type="button"
                className="wb-btn wb-btn--ghost reader-action-button"
                data-reader-form-cancel
                onClick={closeForm}
              >
                {copy.readers.cancelButton}
              </button>
              <button
                type="submit"
                className="wb-btn wb-btn--gold reader-action-button"
                data-reader-form-save
              >
                {copy.readers.saveButton}
              </button>
            </div>
            {error === 'save' && (
              <p
                ref={errorRef}
                className="readers__error"
                role="alert"
                data-reader-error="save"
              >
                {copy.readers.saveError}
              </p>
            )}
          </div>
        </form>
      ) : profiles.length >= MAX_PROFILES ? (
        <p className="parents-readers__max" data-readers-max>
          {copy.readers.maxReached}
        </p>
      ) : (
        <button
          type="button"
          className="wb-btn wb-btn--ghost parents-readers__add"
          data-readers-add
          onClick={openAdd}
        >
          {copy.readers.addButton}
        </button>
      )}
    </section>
  );
}
