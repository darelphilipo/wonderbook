/**
 * T5b-3a-2: the story body (section headings, paragraphs and extra photos),
 * moved out of ArticleReader without changing its markup on screen.
 *
 * While Read Aloud is playing or paused, each sentence is wrapped in a span so
 * the active one can get a soft highlight. The pieces join back into the exact
 * same text, and when the voice is idle the original text renders unwrapped so
 * nothing shifts.
 */
import { Fragment } from 'react';
import { readerBody, type MorePhoto, type StoryBody } from '../content/explore';
import {
  splitSentences,
  type SpeechItem,
  type SpeechSection,
} from '../content/speechText';
import { copy } from '../i18n';
import type { ReadAloudStatus } from '../platform/readAloud';
import type { ReadingLevel } from '../storage/preferences';
import { ReadAloudButton } from './ReadAloudButton';
import { ReaderMorePhotos } from './ReaderExtras';

export type StoryBodyParts = {
  chunked: boolean;
  sections: SpeechSection[];
  morePhotos: MorePhoto[];
  morePhotosAfter: number;
};

/** The story body split once, in the same order Read Aloud speaks it. */
export function storyBodyParts(
  story: StoryBody,
  readingLevel: ReadingLevel,
): StoryBodyParts {
  const headings = (story.chunk_headings ?? [])
    .map((heading) => heading.trim())
    .filter(Boolean);
  const body = readerBody(story, readingLevel);
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const chunked = headings.length > 0 && paragraphs.length > 0;
  const sections: SpeechSection[] = chunked
    ? paragraphs.map((text, index) => ({
        heading: headings[index] ?? '',
        text,
      }))
    : [{ text: body }];
  return {
    chunked,
    sections,
    morePhotos: story.more_photos ?? [],
    morePhotosAfter: chunked ? Math.min(1, paragraphs.length - 1) : -1,
  };
}

type MappedSection = {
  headingIndex: number;
  pieces: string[];
  pieceIndexes: number[];
};

/**
 * Matches each rendered heading and body sentence to its position in the
 * speech list, so the highlight follows words, headings and the title alike.
 */
function mapSections(
  sections: readonly SpeechSection[],
  speechItems: readonly SpeechItem[],
): MappedSection[] {
  let cursor = speechItems[0]?.kind === 'title' ? 1 : 0;
  return sections.map((section) => {
    let headingIndex = -1;
    if (section.heading) {
      headingIndex = cursor;
      cursor += 1;
    }
    const pieces = splitSentences(section.text);
    const pieceIndexes = pieces.map((piece) => {
      if (piece.trim().length === 0) return -1;
      const index = cursor;
      cursor += 1;
      return index;
    });
    return { headingIndex, pieces, pieceIndexes };
  });
}

function SentenceSpan({
  text,
  index,
  activeIndex,
}: {
  text: string;
  index: number;
  activeIndex: number;
}) {
  const active = index >= 0 && index === activeIndex;
  return (
    <span
      className={
        active ? 'reader__sentence reader__sentence--active' : 'reader__sentence'
      }
      data-reader-sentence={index >= 0 ? index : undefined}
      data-reader-sentence-active={active ? 'true' : undefined}
    >
      {text}
    </span>
  );
}

function ParagraphText({
  text,
  mapped,
  activeIndex,
}: {
  text: string;
  mapped: MappedSection | undefined;
  activeIndex: number | null;
}) {
  if (activeIndex === null || !mapped) return <>{text}</>;
  return (
    <>
      {mapped.pieces.map((piece, index) => (
        <SentenceSpan
          key={index}
          text={piece}
          index={mapped.pieceIndexes[index] ?? -1}
          activeIndex={activeIndex}
        />
      ))}
    </>
  );
}

type ReaderBodyProps = {
  articleId: string;
  parts: StoryBodyParts;
  speechItems: SpeechItem[];
  activeSentenceIndex: number | null;
  /** Section owned by the shared player, or null when nothing is sectioned. */
  speechSection: number | null;
  /** Null when no offline voice is available, so section buttons stay hidden. */
  speechStatus: ReadAloudStatus | null;
  soundMuted: boolean;
  onReadSection: (startAt: number, sectionIndex: number) => void;
  /** Opens an extra photo; the hero photo is index 0 in the lightbox. */
  onOpenPhoto: (photoIndex: number) => void;
};

export function ReaderBody({
  articleId,
  parts,
  speechItems,
  activeSentenceIndex,
  speechSection,
  speechStatus,
  soundMuted,
  onReadSection,
  onOpenPhoto,
}: ReaderBodyProps) {
  const mapped = mapSections(parts.sections, speechItems);
  const openExtraPhoto = (photo: number) => onOpenPhoto(photo + 1);

  if (parts.chunked) {
    return (
      <div
        className="overlay__body reader__body reader__chunks"
        data-reader-body
      >
        {parts.sections.map((section, index) => {
          const sectionMap = mapped[index]!;
          const headingIndex = sectionMap.headingIndex;
          const headingActive = activeSentenceIndex === headingIndex;
          return (
            <Fragment key={`${articleId}-chunk-${index}`}>
              <div className="reader__chunk" data-reader-chunk>
                {section.heading && (
                  <div className="reader__chunk-head">
                    <h3
                      className="reader__chunk-heading"
                      data-reader-chunk-heading
                    >
                      {activeSentenceIndex !== null ? (
                        <span
                          className={
                            headingActive
                              ? 'reader__sentence reader__sentence--active'
                              : 'reader__sentence'
                          }
                          data-reader-sentence={headingIndex}
                          data-reader-sentence-active={
                            headingActive ? 'true' : undefined
                          }
                        >
                          {section.heading}
                        </span>
                      ) : (
                        section.heading
                      )}
                    </h3>
                    {speechStatus && headingIndex >= 0 && (
                      <ReadAloudButton
                        status={speechSection === index ? speechStatus : 'idle'}
                        muted={soundMuted}
                        idleLabel={copy.explore.readPart + ' ' + section.heading}
                        onPress={() => onReadSection(headingIndex, index)}
                      />
                    )}
                  </div>
                )}
                <p className="reader__chunk-text">
                  <ParagraphText
                    text={section.text}
                    mapped={sectionMap}
                    activeIndex={activeSentenceIndex}
                  />
                </p>
              </div>
              {index === parts.morePhotosAfter && (
                <ReaderMorePhotos
                  photos={parts.morePhotos}
                  onOpenPhoto={openExtraPhoto}
                />
              )}
            </Fragment>
          );
        })}
      </div>
    );
  }

  return (
    <div className="reader__chunks">
      <p className="overlay__body reader__body" data-reader-body>
        <ParagraphText
          text={parts.sections[0]?.text ?? ''}
          mapped={mapped?.[0]}
          activeIndex={activeSentenceIndex}
        />
      </p>
      <ReaderMorePhotos
        photos={parts.morePhotos}
        onOpenPhoto={openExtraPhoto}
      />
    </div>
  );
}
