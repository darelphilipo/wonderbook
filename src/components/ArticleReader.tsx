/**
 * T-ARCH3b: the story reader and its per-hop Back steps, moved out of
 * ExploreShelf without changing copy, markup or behavior.
 */
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ArrowLeft,
  CheckCircle,
  Heart,
  MagnifyingGlassPlus,
  NotePencil,
  Ruler,
} from '@phosphor-icons/react';
import {
  READER_FONT_SCALES,
  READER_RELATED_COUNT,
  articlePhotoAlt,
  articlePhotoSrc,
  articleThumbSrc,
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
import { ReaderExtras, ReaderMorePhotos } from './ReaderExtras';
import { ReaderNextReads } from './ReaderNextReads';
import { ReaderSizeControl } from './ReaderSizeControl';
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
  /** T-FIX54a: check for earned badges right after a quiz or fact card. */
  onProgressChange?: () => void;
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
  onProgressChange,
  onClose,
}: ArticleReaderProps) {
  crashIfRequested('story');
  // T-SCALE2b-3b: the story text comes from its own local story file.
  const { story, error } = useStory(article.id);
  const [scaleIndex, setScaleIndex] = useState<number>(
    () => loadReaderSettings().scaleIndex,
  );
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const [storyRead, setStoryRead] = useState(isRead);
  // T-STAMP2: only the tap that first earns the stamp animates it. A story
  // opened again later keeps the stamp still and quiet.
  const [justRead, setJustRead] = useState(false);
  const [scholarPreview, setScholarPreview] = useState(false);
  const [scholarRead, setScholarRead] = useState<boolean>(() =>
    loadScholarReadIds().includes(article.id),
  );
  const [factCardOpen, setFactCardOpen] = useState(false);
  const [factCardSaved, setFactCardSaved] = useState(false);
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
    setJustRead(true);
    // T-SCHOLAR1b: a story finished in Scholar mode counts for Deep Diver.
    if (readerTier === 'scholar') {
      setScholarRead(true);
      onMarkScholarRead(article.id);
    }
    // T-STAMP2: one soft tap as the story stamp lands.
    playSound('tap');
    onMarkRead(article.id);
  }, [article.id, onMarkRead, onMarkScholarRead, readerTier, story]);

  // A story swap should not leave a photo lightbox open over the new one.
  useEffect(() => {
    readRef.current = isRead;
    setStoryRead(isRead);
    setJustRead(false);
    setPhotoIndex(null);
    setScholarPreview(false);
    setScholarRead(loadScholarReadIds().includes(article.id));
    setFactCardOpen(false);
    setFactCardSaved(false);
  }, [article.id]);

  const changeScale = (next: number) => {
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
    // T-STAMP2: the story and its stamp were earned on the shorter read, so
    // the longer read shows the same stamp quietly.
    setJustRead(false);
    onMarkScholarRead(article.id);
  }, [article.id, onMarkScholarRead, scholarPreview, scholarRead, story]);

  const favoriteLabel = isFavorite
    ? format(copy.explore.removeFavorite, { title: article.title })
    : format(copy.explore.saveFavorite, { title: article.title });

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

  const quizQuestions = story ? quizForTier(story, readerTier) : [];
  // T-POLISH20c: switching between the shorter and longer story keeps the
  // quiz question and answers, unless the longer version has other questions.
  const quizKey = `${article.id}-${quizQuestions
    .map((question) =>
      JSON.stringify([question.prompt, question.choices, question.answer]),
    )
    .join('|')}`;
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
  const morePhotos = story?.more_photos ?? [];
  const morePhotosAfter = chunkedBody
    ? Math.min(1, chunkedBody.length - 1)
    : -1;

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

            <ReaderSizeControl
              key={article.id}
              scaleIndex={scaleIndex}
              onScaleChange={changeScale}
            />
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
            setPhotoIndex(0);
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
        {/* T-READER5: one quiet line under the photo; screen readers already
            hear the same words from the photo's alt text. */}
        <p
          className="reader__photo-caption"
          data-reader-photo-caption
          aria-hidden="true"
        >
          {articlePhotoAlt(article)}
        </p>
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
                  <Fragment key={`${article.id}-chunk-${index}`}>
                    <div className="reader__chunk" data-reader-chunk>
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
                    {index === morePhotosAfter && (
                      <ReaderMorePhotos
                        photos={morePhotos}
                        onOpenPhoto={(photo) => setPhotoIndex(photo + 1)}
                      />
                    )}
                  </Fragment>
                ))}
              </div>
            ) : (
              <div className="reader__chunks">
                <p className="overlay__body reader__body" data-reader-body>
                  {readerBody(story, readerTier)}
                </p>
                <ReaderMorePhotos
                  photos={morePhotos}
                  onOpenPhoto={(photo) => setPhotoIndex(photo + 1)}
                />
              </div>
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

        <ReaderExtras key={article.id} story={story} />

        {quizQuestions.length > 0 && (
          <QuickQuiz
            key={quizKey}
            articleId={article.id}
            questions={quizQuestions}
            onStarEarned={onStarEarned}
            onQuizFinished={onProgressChange}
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
              <span
                className="stamps__ring reader__read-stamp"
                data-read-it-stamp={article.id}
                data-stamp-animate={justRead ? 'true' : 'false'}
                aria-hidden="true"
              >
                <img
                  className="stamps__photo"
                  src={articleThumbSrc(article)}
                  alt=""
                  width={64}
                  height={64}
                  decoding="async"
                />
              </span>
              <span className="reader__read-it-copy">
                <span className="reader__read-it-label">
                  <CheckCircle
                    className="reader__read-it-check"
                    weight="fill"
                    aria-hidden="true"
                    focusable="false"
                  />
                  <span>{copy.explore.readItDone}</span>
                </span>
                <span className="reader__read-it-got" data-read-it-stamp-name>
                  {format(copy.explore.readItStamp, {
                    title: article.title,
                  })}
                </span>
              </span>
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

        <ReaderNextReads
          article={article}
          related={related}
          onOpenArticle={onOpenArticle}
        />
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
          onSaved={() => {
            setFactCardSaved(true);
            onProgressChange?.();
          }}
        />
      )}

      {photoIndex !== null && (
        <PhotoLightbox
          article={article}
          morePhotos={morePhotos}
          initialIndex={photoIndex}
          onClose={() => setPhotoIndex(null)}
        />
      )}
    </>
  );
}
