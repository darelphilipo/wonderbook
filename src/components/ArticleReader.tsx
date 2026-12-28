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
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import {
  ArrowLeft,
  CheckCircle,
  Heart,
  MagnifyingGlassPlus,
  NotePencil,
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
  relatedStories,
  saveReaderSettings,
  type StoryIndexEntry,
} from '../content/explore';
import { shelfColorStyle } from '../content/shelves';
import { preloadStory } from '../content/storyLoader';
import { buildSpeech } from '../content/speechText';
import { copy, format } from '../i18n';
import { useOverlayHistory } from '../hooks/useOverlayHistory';
import { useStory } from '../hooks/useStory';
import { hapticTap } from '../platform/haptics';
import {
  getReadAloudState,
  pause,
  play,
  resume,
  stop,
  subscribe,
} from '../platform/readAloud';
import { playSound } from '../platform/sound';
import { onSavedChange } from '../storage/localStore';
import { loadPreferences, type ReadingLevel } from '../storage/preferences';
import { loadSoundMuted } from '../storage/sound';
import { factsWithoutSizeRepeats, photoFocusStyle } from '../content/articleText';
import { crashIfRequested } from './ErrorBoundary';
import { Modal } from './Modal';
import { PhotoLightbox } from './PhotoLightbox';
import { QuickQuiz } from './QuickQuiz';
import { ReadAloudButton, useOfflineVoiceAvailable } from './ReadAloudButton';
import { ReaderBody, storyBodyParts } from './ReaderBody';
import { ReaderExtras, ReaderWeird } from './ReaderExtras';
import { ReaderNextReads } from './ReaderNextReads';
import { ReaderSizeControl } from './ReaderSizeControl';
import { StoryFactCard } from './StoryFactCard';

const SOUND_STORAGE_KEY = 'wonderbook.sound.v1';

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
  const readAloudState = useSyncExternalStore(subscribe, getReadAloudState);
  const voiceAvailable = useOfflineVoiceAvailable();
  const [soundMuted, setSoundMuted] = useState<boolean>(() =>
    loadSoundMuted(),
  );
  // T11: the grown-up can hide Read Aloud for this reader.
  const [readMyselfOnly, setReadMyselfOnly] = useState<boolean>(
    () => loadPreferences().readMyselfOnly,
  );
  const [soundNotice, setSoundNotice] = useState(false);
  const [endDismissed, setEndDismissed] = useState(false);
  const readRef = useRef(isRead);
  const readerRef = useRef<HTMLDivElement>(null);
  const lastSpeechSectionRef = useRef<number | null>(null);
  const manualSpeechSectionRef = useRef<number | null>(null);
  const programmaticScrollUntilRef = useRef(0);
  const readerTier: ReadingLevel = scholarPreview ? 'scholar' : readingLevel;
  const showScholarOffer =
    readingLevel === 'explorer' && storyRead && !scholarPreview;
  const parts = useMemo(
    () => (story ? storyBodyParts(story, readerTier) : null),
    [story, readerTier],
  );
  const speechSections = useMemo(
    () => parts?.sections ?? [],
    [parts],
  );
  const speechItems = useMemo(
    () => buildSpeech(article.title, speechSections),
    [article.title, speechSections],
  );
  const speechActive = readAloudState.storyId === article.id;
  const speechStatus = speechActive ? readAloudState.status : 'idle';
  const wrapping =
    speechActive &&
    (readAloudState.status === 'playing' || readAloudState.status === 'paused');
  const activeSentenceIndex = wrapping ? readAloudState.itemIndex : null;
  const activeSpeechItem = wrapping
    ? speechItems[readAloudState.itemIndex]
    : undefined;
  const titleActive = wrapping && activeSpeechItem?.kind === 'title';
  const speechFailed = speechActive && readAloudState.failed;
  const showSpeechEnd =
    !readMyselfOnly &&
    speechActive &&
    readAloudState.finished &&
    !endDismissed &&
    Boolean(story && parts);
  const playingSpeechIndex =
    speechActive && readAloudState.status === 'playing'
      ? readAloudState.itemIndex
      : null;
  const playingSpeechSection =
    playingSpeechIndex === null
      ? null
      : (speechItems[playingSpeechIndex]?.section ?? null);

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
  }, [article.id]);

  // T5b-3a-2: a new story or reading level stops the voice and clears notes.
  useEffect(() => {
    stop();
    lastSpeechSectionRef.current = null;
    manualSpeechSectionRef.current = null;
    setEndDismissed(false);
    setSoundNotice(false);
  }, [article.id, readerTier]);

  // Leaving the reader (Back, tab tap, Time's Up) stops the voice.
  useEffect(
    () => () => {
      stop();
    },
    [],
  );

  // Opening Make a fact card stops the voice; photos and quiz leave it alone.
  useEffect(() => {
    if (!factCardOpen) return;
    if (getReadAloudState().status !== 'idle') stop();
  }, [factCardOpen]);

  // T11: Read Myself Only hides the voice controls and stops any voice.
  useEffect(() => {
    return onSavedChange((key) => {
      if (!key.endsWith('.preferences.v1')) return;
      setReadMyselfOnly(loadPreferences().readMyselfOnly);
    });
  }, []);

  useEffect(() => {
    if (!readMyselfOnly) return;
    if (getReadAloudState().status !== 'idle') stop();
  }, [readMyselfOnly]);

  // Turning sound off stops the voice right away, matching the header switch.
  useEffect(() => {
    const syncSound = () => {
      const muted = loadSoundMuted();
      setSoundMuted(muted);
      if (muted) {
        if (getReadAloudState().status !== 'idle') stop();
      } else {
        setSoundNotice(false);
      }
    };
    return onSavedChange((key) => {
      if (key === SOUND_STORAGE_KEY) syncSound();
    });
  }, []);

  // Follow the sentence being read only when it leaves the visible area.
  useEffect(() => {
    if (playingSpeechIndex === null || playingSpeechSection === null) return;
    if (lastSpeechSectionRef.current !== playingSpeechSection) {
      lastSpeechSectionRef.current = playingSpeechSection;
      manualSpeechSectionRef.current = null;
    }
    if (manualSpeechSectionRef.current === playingSpeechSection) return;
    const reader = readerRef.current;
    const body = reader?.closest<HTMLElement>('[data-modal-body]');
    if (!reader || !body) return;
    const sentence = reader.querySelector<HTMLElement>(
      '[data-reader-sentence-active="true"]',
    );
    if (!sentence) return;
    const bodyRect = body.getBoundingClientRect();
    const rect = sentence.getBoundingClientRect();
    const edge = 16;
    if (
      rect.top >= bodyRect.top + edge &&
      rect.bottom <= bodyRect.bottom - edge
    ) {
      return;
    }
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const target =
      body.scrollTop +
      (rect.top - bodyRect.top) -
      Math.max(edge, (body.clientHeight - rect.height) / 2);
    programmaticScrollUntilRef.current =
      performance.now() + (reduced ? 100 : 900);
    body.scrollTo({
      top: Math.max(0, target),
      behavior: reduced ? 'auto' : 'smooth',
    });
  }, [
    playingSpeechIndex,
    playingSpeechSection,
    speechItems,
    article.id,
    readerTier,
  ]);

  // A kid scrolling away by hand is not pulled back until the next section.
  useEffect(() => {
    const body = readerRef.current?.closest<HTMLElement>('[data-modal-body]');
    if (!body) return;
    const markManual = () => {
      if (getReadAloudState().status === 'idle') return;
      manualSpeechSectionRef.current = lastSpeechSectionRef.current;
    };
    const onScroll = () => {
      if (performance.now() < programmaticScrollUntilRef.current) return;
      markManual();
    };
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'PageUp' ||
        event.key === 'PageDown' ||
        event.key === 'Home' ||
        event.key === 'End' ||
        event.key === ' '
      ) {
        markManual();
      }
    };
    body.addEventListener('scroll', onScroll, { passive: true });
    body.addEventListener('wheel', markManual, { passive: true });
    body.addEventListener('touchmove', markManual, { passive: true });
    body.addEventListener('keydown', onKey);
    return () => {
      body.removeEventListener('scroll', onScroll);
      body.removeEventListener('wheel', markManual);
      body.removeEventListener('touchmove', markManual);
      body.removeEventListener('keydown', onKey);
    };
  }, [article.id]);

  // Reset follow bookkeeping when playback goes idle or finishes.
  useEffect(() => {
    if (readAloudState.status === 'idle') {
      lastSpeechSectionRef.current = null;
      manualSpeechSectionRef.current = null;
    }
  }, [readAloudState.status, article.id, readerTier]);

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
    // T-FIX63: the longer read gives the same tap feedback as I read it!.
    playSound('tap');
    void hapticTap();
    onMarkScholarRead(article.id);
  }, [article.id, onMarkScholarRead, scholarPreview, scholarRead, story]);

  // T5b-3a-2 / T5b-3b: one tap plays, pauses or keeps going from the same
  // sentence. The bar button pauses any playback; a section button toggles
  // only its own part and stops anything else that was playing.
  const canReadAloud = voiceAvailable && !readMyselfOnly;
  const toggleReadAloud = (
    startAt = 0,
    sectionIndex: number | null = null,
  ) => {
    if (readMyselfOnly || !story || !parts || !speechItems.length) return;
    if (loadSoundMuted()) {
      setSoundMuted(true);
      setSoundNotice(true);
      return;
    }
    setSoundNotice(false);
    const current = getReadAloudState();
    const active =
      current.storyId === article.id &&
      (sectionIndex == null || current.section === sectionIndex);
    if (active && current.status !== 'idle') {
      if (current.status === 'playing') pause();
      else resume();
    } else {
      setEndDismissed(false);
      play(speechItems, startAt, {
        storyId: article.id,
        section: sectionIndex,
      });
    }
    playSound('tap');
    void hapticTap();
  };

  const goToStoryTop = () => {
    setEndDismissed(true);
    playSound('tap');
    void hapticTap();
    scrollReaderToTop();
  };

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
  const morePhotos = parts?.morePhotos ?? [];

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
              playSound('back');
              onClose();
            }}
          >
            <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.readerBack}</span>
          </button>

          <div className="reader__bar-tools">
            {canReadAloud && (
              <ReadAloudButton
                status={speechStatus}
                muted={soundMuted}
                onPress={toggleReadAloud}
              />
            )}
            <button
              type="button"
              className="reader__tool"
              data-reader-favorite
              aria-pressed={isFavorite}
              aria-label={favoriteLabel}
              onClick={onToggleFavorite}
            >
              <Heart
                weight={isFavorite ? 'fill' : 'bold'}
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
            {parts && (
              <ReaderBody
                articleId={article.id}
                parts={parts}
                speechItems={speechItems}
                activeSentenceIndex={activeSentenceIndex}
                speechSection={readAloudState.section}
                speechStatus={canReadAloud ? speechStatus : null}
                soundMuted={soundMuted}
                onReadSection={toggleReadAloud}
                onOpenPhoto={setPhotoIndex}
              />
            )}

            {!readMyselfOnly && soundNotice && (
              <p
                className="reader__voice-note"
                role="status"
                data-read-aloud-notice="sound-off"
              >
                {copy.explore.readAloudSoundOff}
              </p>
            )}
            {!readMyselfOnly && speechFailed && !soundNotice && (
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

          <div className="reader__facts" data-reader-facts>
            <p className="story__facts-label">{copy.explore.factsLabel}</p>
            <ul className="story__facts">
              {story.size_it_up?.trim() && (
                <li className="story__fact" data-reader-size-it-up>
                  {story.size_it_up.trim()}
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
            readDone={scholarPreview ? scholarRead : storyRead}
            onReadIt={scholarPreview ? markScholarReadNow : markReadNow}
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
