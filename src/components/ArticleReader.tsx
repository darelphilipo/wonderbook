/**
 * T-ARCH3b: the story reader and its per-hop Back steps, moved out of
 * ExploreShelf without changing copy, markup or behavior.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CaretDown,
  CheckCircle,
  Heart,
  MagnifyingGlassPlus,
  NotePencil,
  QuestionMark,
  Ruler,
  Sparkle,
} from '@phosphor-icons/react';
import {
  READER_FONT_SCALES,
  READER_RELATED_COUNT,
  articlePhotoAlt,
  articlePhotoSrc,
  loadReaderSettings,
  loadScholarReadIds,
  quizForTier,
  readerBody,
  relatedStories,
  saveReaderSettings,
  type StoryIndexEntry,
} from '../content/explore';
import { shelfColorStyle } from '../content/shelves';
import { preloadStory } from '../content/storyLoader';
import {
  explainStory,
  loadTrailSignals,
  trailReasonText,
} from '../content/recommend';
import { copy, format } from '../i18n';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { useStory } from '../hooks/useStory';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import type { ReadingLevel } from '../storage/preferences';
import { factsWithoutSizeRepeats, photoFocusStyle } from '../content/articleText';
import { crashIfRequested } from './ErrorBoundary';
import { Modal } from './Modal';
import { PhotoLightbox } from './PhotoLightbox';
import { QuickQuiz } from './QuickQuiz';
import { RexMascot } from './RexMascot';
import { StoryFactCard } from './StoryFactCard';

/**
 * T-FIX24: one Back step per Keep exploring hop. The reader Modal owns the
 * entry for the first story; each hop mounts one invisible step so Back walks
 * back through the story trail one story at a time.
 */
export function StoryHistoryStep({ onBack }: { onBack: () => void }) {
  useOverlayHistory(true, onBack);
  return null;
}

type ArticleReaderProps = {
  article: StoryIndexEntry;
  readingLevel: ReadingLevel;
  isFavorite: boolean;
  isRead: boolean;
  trailReason: string | null;
  previousArticleId: string | null;
  onToggleFavorite: () => void;
  onMarkRead: (id: string) => void;
  onMarkScholarRead: (id: string) => void;
  onOpenArticle: (id: string) => void;
  onStarEarned?: () => void;
  onClose: () => void;
};

export function ArticleReader({
  article,
  readingLevel,
  isFavorite,
  isRead,
  trailReason,
  previousArticleId,
  onToggleFavorite,
  onMarkRead,
  onMarkScholarRead,
  onOpenArticle,
  onStarEarned,
  onClose,
}: ArticleReaderProps) {
  crashIfRequested('story');
  // T-SCALE2b-3b: the story text comes from its own local story file.
  const { story, error } = useStory(article.id);
  const [scaleIndex, setScaleIndex] = useState<number>(
    () => loadReaderSettings().scaleIndex,
  );
  const [sizeOpen, setSizeOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [storyRead, setStoryRead] = useState(isRead);
  const [scholarPreview, setScholarPreview] = useState(false);
  const [scholarRead, setScholarRead] = useState<boolean>(() =>
    loadScholarReadIds().includes(article.id),
  );
  const [factCardOpen, setFactCardOpen] = useState(false);
  const [factCardSaved, setFactCardSaved] = useState(false);
  const [weirdOpen, setWeirdOpen] = useState(false);
  const sizeRef = useRef<HTMLDivElement>(null);
  const sizeToggleRef = useRef<HTMLButtonElement>(null);
  const readRef = useRef(isRead);
  const readerRef = useRef<HTMLDivElement>(null);
  const readerTier: ReadingLevel = scholarPreview ? 'scholar' : readingLevel;
  const showScholarOffer =
    readingLevel === 'explorer' && storyRead && !scholarPreview;

  // T-FIX13: the kid's own tap on "I read it!" marks the story read. The list
  // only grows, so a finished story never goes back to unread.
  const markReadNow = useCallback(() => {
    // A kid can only finish a story once its text is there.
    if (!story || readRef.current) return;
    readRef.current = true;
    setStoryRead(true);
    // T-SCHOLAR1b: a story finished in Scholar mode counts for Deep Diver.
    if (readerTier === 'scholar') {
      setScholarRead(true);
      onMarkScholarRead(article.id);
    }
    playSound('celebration');
    onMarkRead(article.id);
  }, [article.id, onMarkRead, onMarkScholarRead, readerTier, story]);

  // A story swap should not leave the text-size popover or a photo lightbox
  // open over the new one.
  useEffect(() => {
    readRef.current = isRead;
    setStoryRead(isRead);
    setSizeOpen(false);
    setPhotoOpen(false);
    setScholarPreview(false);
    setScholarRead(loadScholarReadIds().includes(article.id));
    setFactCardOpen(false);
    setFactCardSaved(false);
    setWeirdOpen(false);
  }, [article.id]);

  // T-FIX25: Back closes only the text-size panel and returns focus to Aa.
  // Tapping Aa, tapping outside or Escape sets `sizeOpen` false through the
  // same entry, so the hook trims its history step instead of stacking one.
  const closeSizeFromBack = useCallback(() => {
    setSizeOpen(false);
    window.requestAnimationFrame(() => sizeToggleRef.current?.focus());
  }, []);
  useOverlayHistory(sizeOpen, closeSizeFromBack);

  useEffect(() => {
    if (!sizeOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const root = sizeRef.current;
      if (root && event.target instanceof Node && !root.contains(event.target)) {
        setSizeOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [sizeOpen]);

  const applyScale = (next: number) => {
    playSound('tap');
    void hapticTap();
    setScaleIndex(next);
    saveReaderSettings({ scaleIndex: next });
  };

  const lastScale = READER_FONT_SCALES.length - 1;
  const clampedScale = Math.min(Math.max(scaleIndex, 0), lastScale);
  const scale = READER_FONT_SCALES[clampedScale];

  // T-SCHOLAR1a: let an Explorer kid peek at the richer version in the same
  // reader, then jump back to the top without changing the saved level.
  const scrollReaderToTop = () => {
    const body = readerRef.current?.closest<HTMLElement>('[data-modal-body]');
    window.requestAnimationFrame(() => {
      body?.scrollTo({ top: 0 });
    });
  };

  const tryScholarVersion = () => {
    playSound('tap');
    void hapticTap();
    setScholarPreview(true);
    scrollReaderToTop();
  };

  // T-FIX51: the kid can always swap back to the shorter text and start over.
  const tryShorterVersion = () => {
    playSound('tap');
    void hapticTap();
    setScholarPreview(false);
    scrollReaderToTop();
  };

  // T-FIX51: the longer story only counts when the kid taps I read it! there.
  const markScholarReadNow = useCallback(() => {
    if (!story || !scholarPreview || scholarRead) return;
    setScholarRead(true);
    playSound('celebration');
    onMarkScholarRead(article.id);
  }, [article.id, onMarkScholarRead, scholarPreview, scholarRead, story]);

  const favoriteLabel = isFavorite
    ? format(copy.explore.removeFavorite, { title: article.title })
    : format(copy.explore.saveFavorite, { title: article.title });

  const trailSignals = loadTrailSignals();
  // T-FIX24: never offer a hop straight back to the story just left while
  // other stories can fill the two next-read cards.
  const avoidPrevious = previousArticleId ? [previousArticleId] : [];
  let related = relatedStories(article, READER_RELATED_COUNT, avoidPrevious);
  if (related.length === 0 && previousArticleId) {
    related = relatedStories(article);
  }

  // T-SCALE2b-3b: once the open story is ready, warm the two Keep exploring
  // story files so the next hop opens with no wait.
  useEffect(() => {
    if (!story) return;
    for (const next of related) preloadStory(next.id);
  }, [story, article.id, previousArticleId]);

  // A broken story file shows the calm story error screen with Back. The
  // loader forgets failed loads, so opening the story again tries once more.
  if (error) throw error;

  const nextPicks = related.map((next) => ({
    article: next,
    reasonText: trailReasonText(
      explainStory(next, trailSignals).reason,
      article.title,
    ),
  }));
  const quizQuestions = story ? quizForTier(story, readerTier) : [];
  const weirdFact = story?.weird_but_true?.trim();
  const quickFacts = story ? factsWithoutSizeRepeats(story) : [];
  // T-READER3a: a story with chunk_headings shows each short heading right
  // above its paragraph; a story without them keeps the single body paragraph.
  const chunkHeadings = (story?.chunk_headings ?? [])
    .map((heading) => heading.trim())
    .filter(Boolean);
  const chunkParagraphs = (story ? readerBody(story, readerTier) : '')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const chunkedBody =
    chunkHeadings.length > 0 && chunkParagraphs.length > 0
      ? chunkParagraphs.map((text, index) => ({
          heading: chunkHeadings[index] ?? '',
          text,
        }))
      : null;

  return (
    <>
      <Modal
        variant="page"
        labelledBy="article-reader-title"
        onClose={onClose}
        resetKey={article.id}
        barClassName="reader__bar"
        topBar={
        <div className="reader__nav">
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__back"
            data-reader-back
            onClick={() => {
              playSound('tap');
              onClose();
            }}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.readerBack}</span>
          </button>

          <div className="reader__bar-tools">
            <button
              type="button"
              className="reader__tool"
              data-reader-favorite
              aria-pressed={isFavorite}
              aria-label={favoriteLabel}
              onClick={onToggleFavorite}
            >
              <Heart
                weight={isFavorite ? 'fill' : 'duotone'}
                aria-hidden="true"
                focusable="false"
              />
            </button>

            <div
              className="reader__size"
              ref={sizeRef}
              data-reader-size
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !sizeOpen) return;
                event.stopPropagation();
                setSizeOpen(false);
                sizeToggleRef.current?.focus();
              }}
            >
              <button
                type="button"
                ref={sizeToggleRef}
                className="reader__tool reader__size-toggle"
                data-reader-size-toggle
                aria-expanded={sizeOpen}
                aria-controls="reader-size-popover"
                aria-label={copy.explore.readerTextLabel}
                onClick={() => {
                  playSound('tap');
                  setSizeOpen((open) => !open);
                }}
              >
                <span aria-hidden="true">Aa</span>
              </button>

              {sizeOpen && (
                <div
                  id="reader-size-popover"
                  className="reader__size-pop"
                  data-reader-size-pop
                  role="group"
                  aria-label={copy.explore.readerTextLabel}
                >
                  <button
                    type="button"
                    className="reader__font-btn"
                    data-reader-font="smaller"
                    aria-label={copy.explore.readerTextSmaller}
                    disabled={clampedScale === 0}
                    onClick={() => applyScale(clampedScale - 1)}
                  >
                    <span aria-hidden="true">A−</span>
                  </button>
                  <span
                    className="reader__font-value"
                    data-reader-font-value
                    aria-live="polite"
                  >
                    {format(copy.explore.readerTextStep, {
                      step: clampedScale + 1,
                      total: READER_FONT_SCALES.length,
                    })}
                  </span>
                  <button
                    type="button"
                    className="reader__font-btn"
                    data-reader-font="larger"
                    aria-label={copy.explore.readerTextLarger}
                    disabled={clampedScale === lastScale}
                    onClick={() => applyScale(clampedScale + 1)}
                  >
                    <span aria-hidden="true">A+</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      }
    >
      <div
        ref={readerRef}
        className="reader"
        data-reader-scholar={scholarPreview ? 'true' : 'false'}
        style={{ '--reader-scale': scale } as CSSProperties}
      >
        <button
          type="button"
          className="reader__hero reader__hero--zoom"
          data-reader-photo-open
          aria-haspopup="dialog"
          aria-label={format(copy.explore.openPhoto, {
            title: article.title,
          })}
          onClick={() => {
            playSound('tap');
            void hapticTap();
            setPhotoOpen(true);
          }}
        >
          <img
            className="reader__photo"
            src={articlePhotoSrc(article)}
            alt={articlePhotoAlt(article)}
            width="800"
            height="533"
            decoding="async"
            style={photoFocusStyle(article)}
            data-reader-photo={article.id}
          />
          <span className="reader__zoom-hint" aria-hidden="true">
            <MagnifyingGlassPlus weight="bold" focusable="false" />
          </span>
        </button>
        <div className="story-column">
          <p
            className="overlay__eyebrow reader__eyebrow"
            style={shelfColorStyle(article.category)}
            data-reader-eyebrow
            data-category={article.category}
          >
            {copy.explore.categories[article.category]}
          </p>
          <h2
            className="overlay__title reader__title"
            id="article-reader-title"
          >
            {article.title}
          </h2>
          <p className="reader__hook">{article.hook}</p>
          {trailReason && (
            <p className="reader__reason" data-reader-reason>
              {trailReason}
            </p>
          )}

          {!story ? (
            <div
              className="reader__loading"
              data-reader-loading
              aria-busy="true"
            />
          ) : (
            <>
          <div className="reader__text" data-reader-text data-reader-tier={readerTier}>
            {scholarPreview && (
              <div
                className="reader__scholar reader__scholar--top"
                data-reader-shorter-top
              >
                <button
                  type="button"
                  className="wb-btn wb-btn--ghost reader__scholar-btn"
                  data-read-shorter="top"
                  onClick={tryShorterVersion}
                >
                  <span>{copy.explore.readShorter}</span>
                </button>
              </div>
            )}
            {chunkedBody ? (
              <div
                className="overlay__body reader__body reader__chunks"
                data-reader-body
              >
                {chunkedBody.map((section, index) => (
                  <div
                    key={`${article.id}-chunk-${index}`}
                    className="reader__chunk"
                    data-reader-chunk
                  >
                    {section.heading && (
                      <h3
                        className="reader__chunk-heading"
                        data-reader-chunk-heading
                      >
                        {section.heading}
                      </h3>
                    )}
                    <p className="reader__chunk-text">{section.text}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="overlay__body reader__body" data-reader-body>
                {readerBody(story, readerTier)}
              </p>
            )}

          <div className="reader__facts" data-reader-facts>
            <p className="story__facts-label">{copy.explore.factsLabel}</p>
            <ul className="story__facts">
              {story.size_it_up?.trim() && (
                <li
                  className="story__fact reader__size-it-up"
                  data-reader-size-it-up
                >
                  <span
                    className="reader__size-it-up-icon"
                    aria-hidden="true"
                  >
                    <Ruler weight="duotone" focusable="false" />
                  </span>
                  <span>{story.size_it_up.trim()}</span>
                </li>
              )}
              {quickFacts.map((fact) => (
                <li key={fact} className="story__fact">
                  {fact}
                </li>
              ))}
            </ul>
          </div>
            {scholarPreview && (
              <div
                className="reader__scholar reader__scholar--bottom"
                data-reader-shorter-bottom
              >
                <button
                  type="button"
                  className="wb-btn wb-btn--ghost reader__scholar-btn"
                  data-read-shorter="bottom"
                  onClick={tryShorterVersion}
                >
                  <span>{copy.explore.readShorter}</span>
                </button>
              </div>
            )}
        </div>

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
              <span
                className="wb-medallion reader__weird-mark"
                aria-hidden="true"
              >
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
            <span
              className="wb-medallion reader__mystery-mark"
              aria-hidden="true"
            >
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

        {quizQuestions.length > 0 && (
          <QuickQuiz
            key={`${article.id}-${readerTier}`}
            articleId={article.id}
            questions={quizQuestions}
            onStarEarned={onStarEarned}
          />
        )}

        {/* T-FIX13: a kid's own tap finishes the story, right above the next reads. */}
        <section
          className="reader__read-it"
          data-reader-read-it
          data-story-read={storyRead ? 'true' : 'false'}
          data-scholar-read={scholarRead ? 'true' : 'false'}
          aria-label={copy.explore.readItButton}
        >
          {(scholarPreview ? scholarRead : storyRead) ? (
            <p
              className="reader__read-it-done"
              data-read-it-done
              role="status"
              aria-live="polite"
            >
              <CheckCircle
                className="reader__read-it-check"
                weight="fill"
                aria-hidden="true"
                focusable="false"
              />
              <span>{copy.explore.readItDone}</span>
            </p>
          ) : (
            <button
              type="button"
              className="wb-btn wb-btn--gold reader__read-it-btn"
              data-read-it
              onClick={scholarPreview ? markScholarReadNow : markReadNow}
            >
              <CheckCircle
                className="reader__read-it-check"
                weight="bold"
                aria-hidden="true"
                focusable="false"
              />
              <span>{copy.explore.readItButton}</span>
            </button>
          )}
        </section>

        {/* T9c-3a: the story hands a ready-made card to the Field Notebook. */}
        <section className="reader__fact-card" data-reader-fact-card>
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__fact-card-btn"
            data-make-fact-card
            aria-haspopup="dialog"
            onClick={() => {
              playSound('tap');
              void hapticTap();
              setFactCardOpen(true);
            }}
          >
            <NotePencil weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.factCardButton}</span>
          </button>
          {factCardSaved && (
            <p
              className="reader__fact-card-saved"
              role="status"
              data-story-fact-card-saved
            >
              <CheckCircle
                weight="fill"
                aria-hidden="true"
                focusable="false"
              />
              <span>{copy.explore.factCardSaved}</span>
            </p>
          )}
        </section>

        {showScholarOffer && (
          <section className="reader__scholar" data-reader-scholar-offer>
            <button
              type="button"
              className="wb-btn wb-btn--ghost reader__scholar-btn"
              data-try-scholar
              onClick={tryScholarVersion}
            >
              <span>{copy.explore.tryScholar}</span>
            </button>
          </section>
        )}

        {nextPicks.length > 0 && (
          <section
            className="reader__next"
            data-reader-next
            aria-labelledby="reader-next-label"
          >
            <p
              className="reader__next-label"
              id="reader-next-label"
              data-reader-next-label
            >
              {copy.explore.keepExploring}
            </p>
            <ul className="reader__next-list">
              {nextPicks.map(({ article: next, reasonText }) => (
                <li key={next.id}>
                  <button
                    type="button"
                    className="reader__next-card"
                    data-reader-next-story={next.id}
                    onClick={() => onOpenArticle(next.id)}
                  >
                    <span
                      className="reader__next-badge"
                      style={shelfColorStyle(next.category)}
                      data-category={next.category}
                    >
                      {copy.explore.categories[next.category]}
                    </span>
                    <span className="reader__next-title">{next.title}</span>
                    {next.hook.trim().endsWith('?') && (
                      <span
                        className="reader__next-hook"
                        data-reader-next-hook
                      >
                        {next.hook.trim()}
                      </span>
                    )}
                    <span
                      className="reader__next-reason"
                      data-reader-next-reason
                    >
                      {reasonText}
                    </span>
                    <span
                      className="reader__next-more"
                      data-reader-next-more
                    >
                      {copy.explore.openStory}
                      <ArrowRight
                        weight="bold"
                        aria-hidden="true"
                        focusable="false"
                      />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
            </>
          )}
        </div>
      </div>
      </Modal>

      {factCardOpen && story && (
        <StoryFactCard
          article={article}
          story={story}
          onClose={() => setFactCardOpen(false)}
          onSaved={() => setFactCardSaved(true)}
        />
      )}

      {photoOpen && (
        <PhotoLightbox
          article={article}
          onClose={() => setPhotoOpen(false)}
        />
      )}
    </>
  );
}
