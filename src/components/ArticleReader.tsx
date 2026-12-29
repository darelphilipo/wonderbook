/**
 * T-ARCH3b: the story reader and its per-hop Back steps, moved out of
 * ExploreShelf without changing copy, markup or behavior.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  CheckCircle,
  MagnifyingGlassPlus,
  NotePencil,
  Star,
} from '@phosphor-icons/react';
import {
  READER_FONT_SCALES,
  READER_RELATED_COUNT,
  articlePhotoAlt,
  articlePhotoSrc,
  articleThumbSrc,
  hasEarnedStar,
  loadReaderSettings,
  loadScholarReadIds,
  quizForTier,
  relatedStories,
  saveReaderSettings,
  type StoryIndexEntry,
} from '../content/explore';
import { shelfColorStyle } from '../content/shelves';
import { preloadStory } from '../content/storyLoader';
import { copy, format } from '../i18n';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { usePhoneLayout } from '../hooks/usePhoneLayout';
import { useStory } from '../hooks/useStory';
import { useStorySpeech } from '../hooks/useStorySpeech';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import type { ReadingLevel } from '../storage/preferences';
import { photoFocusStyle } from '../content/articleText';
import { crashIfRequested } from './ErrorBoundary';
import { Modal } from './Modal';
import { OverlayCloseButton } from './OverlayChrome';
import { PhotoLightbox } from './PhotoLightbox';
import { QuickQuiz, type QuizState } from './QuickQuiz';
import { useOfflineVoiceAvailable } from './ReadAloudButton';
import { ReaderBody, storyBodyParts } from './ReaderBody';
import { ReaderExtras, ReaderWeird } from './ReaderExtras';
import { ReaderNextReads } from './ReaderNextReads';
import { StoryBar } from './StoryBar';
import { StoryFactCard } from './StoryFactCard';
import { StoryFacts } from './StoryFacts';
import { StoryTools } from './StoryTools';

/**
 * T-FIX24: one Back step per Keep exploring hop. The reader Modal owns the
 * entry for the first story; each hop mounts one invisible step so Back walks
 * back through the story trail one story at a time.
 */
export function StoryHistoryStep({ onBack }: { onBack: () => void }) {
  useOverlayHistory(true, () => {
    playSound('back');
    onBack();
  });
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
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizState, setQuizState] = useState<QuizState>(() => ({
    questionIndex: 0,
    picked: null,
    orders: [],
    earnedNow: false,
    starSaved: hasEarnedStar(article.id),
  }));
  const voiceAvailable = useOfflineVoiceAvailable();
  const isPhone = usePhoneLayout();
  const readRef = useRef(isRead);
  const readerRef = useRef<HTMLDivElement>(null);
  const readerTier: ReadingLevel = scholarPreview ? 'scholar' : readingLevel;
  const showScholarOffer =
    readingLevel === 'explorer' && storyRead && !scholarPreview;
  const parts = useMemo(
    () => (story ? storyBodyParts(story, readerTier) : null),
    [story, readerTier],
  );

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
    void hapticTap();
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
    setQuizOpen(false);
    setQuizState({
      questionIndex: 0,
      picked: null,
      orders: [],
      earnedNow: false,
      starSaved: hasEarnedStar(article.id),
    });
  }, [article.id]);

  const {
    canReadAloud,
    speechItems,
    speechStatus,
    speechSection,
    activeSentenceIndex,
    wrapping,
    titleActive,
    soundMuted,
    showSoundOffNotice,
    showSpeechFailedNotice,
    showSpeechEnd,
    toggleReadAloud,
    dismissSpeechEnd,
  } = useStorySpeech({
    articleId: article.id,
    title: article.title,
    sections: parts?.sections,
    storyReady: Boolean(story && parts),
    readerTier,
    factCardOpen,
    voiceAvailable,
    readerRef,
  });

  const changeScale = (next: number) => {
    setScaleIndex(next);
    saveReaderSettings({ scaleIndex: next });
  };

  const lastScale = READER_FONT_SCALES.length - 1;
  const clampedScale = Math.min(Math.max(scaleIndex, 0), lastScale);
  const scale = READER_FONT_SCALES[clampedScale];

  const openFactCard = () => {
    playSound('tap');
    void hapticTap();
    setFactCardOpen(true);
  };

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
    // T-FIX63: the longer read gives the same tap feedback as I read it!.
    playSound('tap');
    void hapticTap();
    onMarkScholarRead(article.id);
  }, [article.id, onMarkScholarRead, scholarPreview, scholarRead, story]);

  const goToStoryTop = () => {
    dismissSpeechEnd();
    playSound('tap');
    void hapticTap();
    scrollReaderToTop();
  };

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
  const morePhotos = parts?.morePhotos ?? [];

  return (
    <>
      <Modal
        variant="page"
        labelledBy="article-reader-title"
        onClose={onClose}
        resetKey={article.id}
        panelClassName="reader-page"
        barClassName="reader__bar"
        topBar={
          <StoryTools
            title={article.title}
            isFavorite={isFavorite}
            onToggleFavorite={onToggleFavorite}
            onBack={() => {
              playSound('back');
              onClose();
            }}
          />
      }
    >
      <div
        ref={readerRef}
        className="reader"
        data-reader-scholar={scholarPreview ? 'true' : 'false'}
        style={{ '--reader-scale': scale } as CSSProperties}
      >
        {/* T-NEW12a: on phones the photo runs edge to edge above a shelf-color
            title block, and the story sits on a white sheet that rises 32px
            over it. Wider screens keep the framed 3:2 top until T-NEW16. */}
        <div className="reader__head" style={shelfColorStyle(article.category)}>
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
          <div className="reader__head-copy">
            <p
              className="overlay__eyebrow reader__eyebrow"
              data-reader-eyebrow
              data-category={article.category}
            >
              {copy.explore.categories[article.category]}
            </p>
            <h2
              className="overlay__title reader__title"
              id="article-reader-title"
            >
              {wrapping ? (
                <span
                  className={
                    titleActive
                      ? 'reader__sentence reader__sentence--active'
                      : 'reader__sentence'
                  }
                  data-reader-sentence={0}
                  data-reader-sentence-active={titleActive ? 'true' : undefined}
                >
                  {article.title}
                </span>
              ) : (
                article.title
              )}
            </h2>
            <p className="reader__hook">{article.hook}</p>
            {trailReason && (
              <p className="reader__reason" data-reader-reason>
                {trailReason}
              </p>
            )}
          </div>
        </div>
        <div className="reader__sheet">
          <div className="story-column">
          {!story ? (
            <div
              className="reader__loading"
              data-reader-loading
              aria-busy="true"
            />
          ) : (
            <>
          <div
            className="reader__text"
            data-reader-text
            data-reader-tier={readerTier}
            style={shelfColorStyle(article.category)}
          >
            {scholarPreview && !isPhone && (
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
            {parts && (
              <ReaderBody
                articleId={article.id}
                parts={parts}
                speechItems={speechItems}
                activeSentenceIndex={activeSentenceIndex}
                speechSection={speechSection}
                speechStatus={canReadAloud ? speechStatus : null}
                soundMuted={soundMuted}
                onReadSection={toggleReadAloud}
                onOpenPhoto={setPhotoIndex}
              />
            )}

            {showSoundOffNotice && (
              <p
                className="reader__voice-note"
                role="status"
                data-read-aloud-notice="sound-off"
              >
                {copy.explore.readAloudSoundOff}
              </p>
            )}
            {showSpeechFailedNotice && (
              <p
                className="reader__voice-note"
                role="status"
                data-read-aloud-notice="failed"
              >
                {copy.explore.readAloudFailed}
              </p>
            )}
            {showSpeechEnd && (
              <div
                className="reader__voice-end"
                role="status"
                data-read-aloud-end
              >
                <p className="reader__voice-end-title">
                  {copy.explore.readAloudFinished}
                </p>
                <button
                  type="button"
                  className="wb-btn wb-btn--gold reader__voice-top"
                  data-read-aloud-top
                  onClick={goToStoryTop}
                >
                  {copy.explore.readAloudGoTop}
                </button>
              </div>
            )}

          <ReaderWeird fact={story.weird_but_true} />

          <StoryFacts story={story} category={article.category} />
            {scholarPreview && !isPhone && (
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
          <section
            className="reader__quiz-card"
            data-quiz-card
            aria-labelledby="reader-quiz-card-title"
          >
            <div className="reader__quiz-card-body">
              <h3
                className="reader__quiz-card-title"
                id="reader-quiz-card-title"
              >
                {copy.explore.quizTitle}
              </h3>
              {quizState.starSaved ? (
                <p
                  className="reader__quiz-card-line reader__quiz-card-star"
                  data-quiz-card-saved
                >
                  <Star weight="fill" aria-hidden="true" focusable="false" />
                  <span>{copy.explore.quizSaved}</span>
                </p>
              ) : (
                <p className="reader__quiz-card-line" data-quiz-card-line>
                  {format(copy.explore.quizBoxLine, {
                    count: quizQuestions.length,
                  })}
                </p>
              )}
              <button
                type="button"
                className="wb-btn reader__quiz-start"
                data-quiz-open
                aria-haspopup="dialog"
                onClick={() => {
                  playSound('tap');
                  void hapticTap();
                  setQuizOpen(true);
                }}
              >
                <span>
                  {quizState.starSaved
                    ? copy.explore.quizTryAgain
                    : copy.explore.quizStart}
                </span>
              </button>
            </div>
          </section>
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
              className="wb-btn reader__read-it-btn"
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

        {/* T9c-3a: the story hands a ready-made card to the Field Notebook.
            T-NEW13b: on phones this lives in the story bar instead. */}
        {!isPhone && (
          <section className="reader__fact-card" data-reader-fact-card>
            <button
              type="button"
              className="wb-btn wb-btn--ghost reader__fact-card-btn"
              data-make-fact-card
              aria-haspopup="dialog"
              onClick={openFactCard}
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
        )}

        {showScholarOffer && !isPhone && (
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
      </div>
      <StoryBar
        articleId={article.id}
        canReadAloud={canReadAloud}
        speechStatus={speechStatus}
        soundMuted={soundMuted}
        onToggleReadAloud={toggleReadAloud}
        scaleIndex={scaleIndex}
        onScaleChange={changeScale}
        isPhone={isPhone}
        factCardSaved={factCardSaved}
        onMakeFactCard={openFactCard}
        canShowLonger={showScholarOffer}
        showingShorter={scholarPreview}
        onTryScholar={tryScholarVersion}
        onTryShorter={tryShorterVersion}
      />
      </Modal>

      {quizOpen && quizQuestions.length > 0 && story && (
        <Modal
          variant="fullscreen"
          labelledBy="reader-quiz-title"
          onClose={() => setQuizOpen(false)}
          panelClassName="quiz-page__panel"
          barClassName="quiz-page__bar"
          style={shelfColorStyle(article.category)}
          topBar={
            <div className="quiz-page__top">
              <OverlayCloseButton
                onClose={() => {
                  playSound('back');
                  setQuizOpen(false);
                }}
              />
              <div
                className="quiz-page__bars"
                role="img"
                aria-label={format(copy.explore.quizProgress, {
                  current:
                    Math.min(
                      Math.max(quizState.questionIndex, 0),
                      quizQuestions.length - 1,
                    ) + 1,
                  total: quizQuestions.length,
                })}
              >
                {quizQuestions.map((_, index) => (
                  <span
                    key={index}
                    className="quiz-page__bar-step"
                    data-quiz-bar
                    data-reached={
                      index <= quizState.questionIndex ? 'true' : undefined
                    }
                  />
                ))}
              </div>
              <Star
                className="quiz-page__star"
                weight="fill"
                aria-hidden="true"
                focusable="false"
              />
            </div>
          }
        >
          <div
            className="reader quiz-page"
            data-quiz-page
            style={{ '--reader-scale': scale } as CSSProperties}
          >
            <QuickQuiz
              articleId={article.id}
              article={article}
              questions={quizQuestions}
              readDone={scholarPreview ? scholarRead : storyRead}
              state={quizState}
              setState={setQuizState}
              onReadIt={scholarPreview ? markScholarReadNow : markReadNow}
              onStarEarned={onStarEarned}
              onQuizFinished={onProgressChange}
            />
          </div>
        </Modal>
      )}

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
