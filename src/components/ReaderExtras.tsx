/**
 * T-ARCH8: the story extras (weird fact, glossary and mystery), moved out of
 * ArticleReader without changing copy, markup or behavior.
 */
import { useState } from 'react';
import { CaretDown, QuestionMark, Sparkle } from '@phosphor-icons/react';
import {
  storyPhotoSrc,
  type MorePhoto,
  type StoryBody,
} from '../content/explore';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { RexMascot } from './RexMascot';

/**
 * T-PHOTO1b: up to two extra photos shown inside the story text as a small
 * strip. Each 3:2 thumbnail is a real 56px+ button with its caption below.
 * Returns nothing when a story has no extra photos.
 */
export function ReaderMorePhotos({
  photos,
  onOpenPhoto,
}: {
  photos: MorePhoto[];
  onOpenPhoto: (index: number) => void;
}) {
  if (photos.length === 0) return null;

  return (
    <section
      className="reader__more"
      data-reader-more-photos
      aria-label={copy.explore.morePhotos}
    >
      <p className="reader__more-label" data-reader-more-label>
        {copy.explore.morePhotos}
      </p>
      <ul className="reader__more-list">
        {photos.map((photo, index) => (
          <li key={photo.file} className="reader__more-item">
            <button
              type="button"
              className="reader__more-btn"
              data-more-photo={photo.file}
              aria-haspopup="dialog"
              aria-label={format(copy.explore.openPhoto, {
                title: photo.caption,
              })}
              onClick={() => {
                playSound('tap');
                void hapticTap();
                onOpenPhoto(index);
              }}
            >
              <img
                className="reader__more-img"
                src={storyPhotoSrc(
                  photo.file.replace(/\.webp$/i, '-thumb.webp'),
                )}
                alt={photo.alt}
                width="400"
                height="267"
                decoding="async"
              />
            </button>
            <p className="reader__more-caption" data-more-photo-caption>
              {photo.caption}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

type ReaderExtrasProps = {
  story: StoryBody;
};

export function ReaderExtras({ story }: ReaderExtrasProps) {
  const [weirdOpen, setWeirdOpen] = useState(false);
  const weirdFact = story.weird_but_true?.trim();

  return (
    <>
      {weirdFact && (
        <section className="reader__weird" data-reader-weird>
          <button
            type="button"
            className="reader__weird-toggle"
            data-reader-weird-toggle
            aria-expanded={weirdOpen}
            aria-controls="reader-weird-fact"
            onClick={() => {
              playSound('tap');
              void hapticTap();
              setWeirdOpen((open) => !open);
            }}
          >
            <span className="wb-medallion reader__weird-mark" aria-hidden="true">
              <Sparkle weight="duotone" focusable="false" />
            </span>
            <span className="reader__weird-label" data-reader-weird-label>
              {copy.explore.weirdLabel}
            </span>
            <CaretDown
              className="reader__weird-caret"
              weight="bold"
              aria-hidden="true"
              focusable="false"
              data-reader-weird-caret
            />
          </button>
          {weirdOpen && (
            <p
              className="reader__weird-text"
              id="reader-weird-fact"
              data-reader-weird-text
            >
              {weirdFact}
            </p>
          )}
        </section>
      )}

      {story.glossary && story.glossary.length > 0 && (
        <section
          className="reader__glossary"
          data-reader-glossary
          aria-label={copy.explore.wordToKnow}
        >
          <div className="reader__glossary-body">
            <p className="reader__glossary-label" data-reader-glossary-label>
              {copy.explore.wordToKnow}
            </p>
            <dl className="reader__glossary-list">
              {story.glossary.map((entry) => (
                <div
                  key={entry.word}
                  className="reader__glossary-item"
                  data-glossary-word={entry.word}
                >
                  <dt className="reader__glossary-word">{entry.word}</dt>
                  <dd className="reader__glossary-meaning">{entry.meaning}</dd>
                </div>
              ))}
            </dl>
          </div>
          <RexMascot pose="peeking" className="rex--glossary" />
        </section>
      )}

      {story.mystery?.trim() && (
        <section
          className="reader__mystery"
          data-reader-mystery
          aria-label={copy.explore.mysteryLabel}
        >
          <span className="wb-medallion reader__mystery-mark" aria-hidden="true">
            <QuestionMark weight="duotone" focusable="false" />
          </span>
          <div className="reader__mystery-body">
            <p className="reader__mystery-label" data-reader-mystery-label>
              {copy.explore.mysteryLabel}
            </p>
            <p className="reader__mystery-text" data-reader-mystery-text>
              {story.mystery.trim()}
            </p>
          </div>
        </section>
      )}
    </>
  );
}
