import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ArrowClockwise,
  ArrowLeft,
  ArrowRight,
  Bank,
  Cake,
  CheckCircle,
  Heart,
  MagnifyingGlass,
  MagnifyingGlassPlus,
  PawPrint,
  Planet,
  Shuffle,
  SquaresFour,
  Star,
  X,
} from '@phosphor-icons/react';
import {
  EXPLORE_CATEGORIES,
  READER_FONT_SCALES,
  STARTER_ARTICLES,
  STORY_READ_DWELL_MS,
  articlePhotoAlt,
  articlePhotoSrc,
  countByCategory,
  countReadByCategory,
  earnStar,
  filterArticles,
  hasEarnedStar,
  loadFavorites,
  loadReadIds,
  loadReaderSettings,
  loadSurpriseIds,
  markStoryRead,
  pickSurpriseStory,
  readerBody,
  relatedStories,
  saveFavorites,
  saveReadIds,
  saveReaderSettings,
  saveSurpriseIds,
  type ExploreArticle,
  type ExploreCategory,
  type QuizQuestion,
} from '../content/explore';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { DaysOld } from './DaysOld';
import { Modal } from './Modal';
import { PhotoLightbox } from './PhotoLightbox';
import { RexMascot } from './RexMascot';
import type { ReadingLevel } from '../storage/preferences';

const CATEGORY_ICONS = {
  animals: PawPrint,
  space: Planet,
  history: Bank,
} as const;

type CategoryFilter = ExploreCategory | 'all';

/**
 * Explore shelf: search, jewel category grid, story cards and a local Favorites
 * shelf. Nothing is fetched at runtime: stories ship in the bundle, so this
 * works with the radio off. The compact reader is Back-aware, keeps one Back
 * button on the left plus a favorite heart and a small `Aa` size popover on the
 * right; the reading level comes from the grown-up's setup, so no Explorer /
 * Scholar row eats the top of the phone screen. Tapping the hero photo opens
 * the T5b-2 photo zoom lightbox; the Days Old mini-activity opens from the
 * shelf bar; Read Aloud arrives in T5b-3.
 */
type ExploreShelfProps = {
  readingLevel: ReadingLevel;
  readingBlocked: boolean;
  onReadingChange: (open: boolean) => void;
  onReadingBlocked: () => void;
};

export function ExploreShelf({
  readingLevel,
  readingBlocked,
  onReadingChange,
  onReadingBlocked,
}: ExploreShelfProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [readIds, setReadIds] = useState<string[]>(loadReadIds);
  const [surpriseIds, setSurpriseIds] =
    useState<string[]>(loadSurpriseIds);
  const [openArticleId, setOpenArticleId] = useState<string | null>(null);
  const [daysOldOpen, setDaysOldOpen] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

  const results = useMemo(
    () =>
      filterArticles({
        query,
        category,
        favoritesOnly,
        favorites,
        readingLevel,
      }),
    [query, category, favoritesOnly, favorites, readingLevel],
  );

  const activeArticle = STARTER_ARTICLES.find(
    (article) => article.id === openArticleId,
  );

  // Let App count reading minutes and enforce the grown-up's daily limit.
  useEffect(() => {
    const reading = openArticleId !== null;
    onReadingChange(reading);
    return () => {
      if (reading) onReadingChange(false);
    };
  }, [openArticleId, onReadingChange]);

  useEffect(() => {
    if (readingBlocked) setOpenArticleId(null);
  }, [readingBlocked]);

  const showArticle = (id: string) => {
    if (readingBlocked) {
      onReadingBlocked();
      return;
    }
    playSound('story-open');
    void hapticTap();
    setOpenArticleId(id);
  };

  const markRead = useCallback((id: string) => {
    setReadIds((current) => {
      const next = markStoryRead(current, id);
      if (next === current) return current;
      saveReadIds(next);
      return next;
    });
  }, []);

  const surpriseMe = () => {
    const { article, nextSurpriseIds } = pickSurpriseStory(
      readIds,
      surpriseIds,
    );
    saveSurpriseIds(nextSurpriseIds);
    setSurpriseIds(nextSurpriseIds);
    showArticle(article.id);
  };

  const closeArticle = useCallback(() => setOpenArticleId(null), []);
  const closeDaysOld = useCallback(() => setDaysOldOpen(false), []);

  const toggleFavorite = (id: string) => {
    const wasSaved = favorites.includes(id);
    const next = wasSaved
      ? favorites.filter((saved) => saved !== id)
      : [...favorites, id];
    saveFavorites(next);
    setFavorites(next);
    playSound(wasSaved ? 'favorite-off' : 'favorite-on');
    void hapticTap();
  };

  const clearSearch = () => {
    playSound('tap');
    setQuery('');
    searchRef.current?.focus();
  };

  const tryWord = (word: string) => {
    playSound('tap');
    void hapticTap();
    // A chip always lands on real stories, even from the favorites shelf.
    setFavoritesOnly(false);
    setCategory('all');
    setQuery(word);
    searchRef.current?.focus();
  };

  return (
    <div className="shelf" data-explore-shelf>
      <form
        className="shelf__search"
        role="search"
        onSubmit={(event) => event.preventDefault()}
      >
        <label className="sr-only" htmlFor="explore-search">
          {copy.explore.searchLabel}
        </label>
        <MagnifyingGlass
          className="shelf__search-icon"
          weight="bold"
          aria-hidden="true"
          focusable="false"
        />
        <input
          ref={searchRef}
          id="explore-search"
          className="shelf__search-input"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder={copy.explore.searchPlaceholder}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query && (
          <button
            type="button"
            className="shelf__search-clear wb-btn wb-btn--ghost"
            aria-label={copy.explore.clearSearch}
            onClick={clearSearch}
          >
            <X weight="bold" aria-hidden="true" focusable="false" />
          </button>
        )}
      </form>

      <div className="shelf__cats" role="group" aria-label={copy.explore.categoriesLabel}>
        <button
          type="button"
          className="shelf-cat"
          data-category="all"
          data-active={category === 'all'}
          aria-pressed={category === 'all'}
          onClick={() => {
            playSound('tap');
            void hapticTap();
            setCategory('all');
          }}
        >
          <span className="shelf-cat__mark wb-medallion" aria-hidden="true">
            <SquaresFour weight="duotone" focusable="false" />
          </span>
          <span className="shelf-cat__body">
            <span className="shelf-cat__label">
              {copy.explore.allSubjects}
            </span>
            <span className="shelf-cat__count" data-shelf-read-progress="all">
              {format(copy.explore.shelfReadProgress, {
                current: readIds.length,
                total: STARTER_ARTICLES.length,
              })}
            </span>
          </span>
        </button>

        {EXPLORE_CATEGORIES.map((id) => {
          const Icon = CATEGORY_ICONS[id];

          return (
            <button
              key={id}
              type="button"
              className="shelf-cat"
              data-category={id}
              data-active={category === id}
              aria-pressed={category === id}
              onClick={() => {
                playSound('tap');
                void hapticTap();
                setCategory(id);
              }}
            >
              <span className="shelf-cat__mark wb-medallion" aria-hidden="true">
                <Icon weight="duotone" focusable="false" />
              </span>
              <span className="shelf-cat__body">
                <span className="shelf-cat__label">
                  {copy.explore.categories[id]}
                </span>
                <span
                  className="shelf-cat__count"
                  data-shelf-read-progress={id}
                >
                  {format(copy.explore.shelfReadProgress, {
                    current: countReadByCategory(readIds, id),
                    total: countByCategory(id),
                  })}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="shelf__bar">
        <button
          type="button"
          className="wb-btn wb-btn--ghost shelf__fav-filter"
          data-active={favoritesOnly}
          aria-pressed={favoritesOnly}
          onClick={() => {
            playSound('tap');
            void hapticTap();
            setFavoritesOnly((current) => !current);
          }}
        >
          <Heart
            weight={favoritesOnly ? 'fill' : 'duotone'}
            aria-hidden="true"
            focusable="false"
          />
          <span>{copy.explore.favorites}</span>
          {favorites.length > 0 && (
            <span className="shelf__fav-count">{favorites.length}</span>
          )}
        </button>

        <button
          type="button"
          className="wb-btn wb-btn--ghost shelf__surprise"
          data-surprise-me
          onClick={surpriseMe}
        >
          <Shuffle
            weight="duotone"
            aria-hidden="true"
            focusable="false"
          />
          <span>{copy.explore.surpriseMe}</span>
        </button>
      </div>

      <section
        className="shelf-try"
        data-shelf-try-card
        aria-labelledby="shelf-try-label"
      >
        <p className="shelf-try__label" id="shelf-try-label">
          {copy.explore.tryThis}
        </p>
        <button
          type="button"
          className="wb-btn wb-btn--ghost shelf-try__open"
          data-days-old-open
          aria-haspopup="dialog"
          onClick={() => {
            playSound('tap');
            void hapticTap();
            setDaysOldOpen(true);
          }}
        >
          <Cake weight="duotone" aria-hidden="true" focusable="false" />
          <span>{copy.daysOld.open}</span>
        </button>
      </section>

      {results.length > 0 && (
        <p className="shelf__results" data-shelf-results aria-live="polite">
          {results.length === 1
            ? copy.explore.resultOne
            : format(copy.explore.results, { count: results.length })}
        </p>
      )}

      {results.length === 0 ? (
        <div className="shelf__empty" data-shelf-empty>
          <RexMascot pose="magnifying" className="rex--empty" />
          <p>
            {favoritesOnly && !query && category === 'all'
              ? copy.explore.favoritesEmpty
              : copy.explore.noResults}
          </p>
          <div className="shelf__try" data-shelf-try>
            <p className="shelf__try-label">{copy.explore.tryThese}</p>
            <ul className="shelf__try-list">
              {copy.explore.tryWords.map((word) => (
                <li key={word}>
                  <button
                    type="button"
                    className="wb-btn wb-btn--ghost shelf__try-chip"
                    data-shelf-try={word}
                    onClick={() => tryWord(word)}
                  >
                    {word}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <ul className="shelf__grid">
          {results.map((article) => (
            <li
              key={article.id}
              className="shelf-card"
              data-article-card={article.id}
              data-category={article.category}
            >
              <button
                type="button"
                className="shelf-card__open"
                data-article-open={article.id}
                aria-haspopup="dialog"
                onClick={() => showArticle(article.id)}
              >
                <span className="shelf-card__media">
                  <img
                    className="shelf-card__photo"
                    src={articlePhotoSrc(article)}
                    alt=""
                    width="800"
                    height="533"
                    loading="lazy"
                    decoding="async"
                    style={photoFocusStyle(article)}
                    data-article-photo={article.id}
                  />
                </span>
                <span className="shelf-card__badge">
                  {copy.explore.categories[article.category]}
                </span>
                <span className="shelf-card__title">{article.title}</span>
                <span className="shelf-card__hook">{article.hook}</span>
                <span className="shelf-card__more" aria-hidden="true">
                  {copy.explore.openStory}
                  <ArrowRight weight="bold" focusable="false" />
                </span>
              </button>

              <button
                type="button"
                className="wb-btn wb-btn--ghost shelf-card__fav"
                data-favorite-toggle={article.id}
                aria-pressed={favorites.includes(article.id)}
                aria-label={
                  favorites.includes(article.id)
                    ? format(copy.explore.removeFavorite, {
                        title: article.title,
                      })
                    : format(copy.explore.saveFavorite, {
                        title: article.title,
                      })
                }
                onClick={() => toggleFavorite(article.id)}
              >
                <Heart
                  weight={
                    favorites.includes(article.id) ? 'fill' : 'duotone'
                  }
                  aria-hidden="true"
                  focusable="false"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      {activeArticle && (
        <ArticleReader
          article={activeArticle}
          readingLevel={readingLevel}
          isFavorite={favorites.includes(activeArticle.id)}
          isRead={readIds.includes(activeArticle.id)}
          onToggleFavorite={() => toggleFavorite(activeArticle.id)}
          onMarkRead={markRead}
          onOpenArticle={showArticle}
          onClose={closeArticle}
        />
      )}

      {daysOldOpen && <DaysOld onClose={closeDaysOld} />}
    </div>
  );
}

function photoFocusStyle(article: ExploreArticle): CSSProperties | undefined {
  return article.photoFocus
    ? { objectPosition: article.photoFocus }
    : undefined;
}

type ArticleReaderProps = {
  article: ExploreArticle;
  readingLevel: ReadingLevel;
  isFavorite: boolean;
  isRead: boolean;
  onToggleFavorite: () => void;
  onMarkRead: (id: string) => void;
  onOpenArticle: (id: string) => void;
  onClose: () => void;
};

function ArticleReader({
  article,
  readingLevel,
  isFavorite,
  isRead,
  onToggleFavorite,
  onMarkRead,
  onOpenArticle,
  onClose,
}: ArticleReaderProps) {
  const [scaleIndex, setScaleIndex] = useState<number>(
    () => loadReaderSettings().scaleIndex,
  );
  const [sizeOpen, setSizeOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [storyRead, setStoryRead] = useState(isRead);
  const sizeRef = useRef<HTMLDivElement>(null);
  const sizeToggleRef = useRef<HTMLButtonElement>(null);
  const stampRef = useRef<HTMLParagraphElement>(null);
  const readRef = useRef(isRead);
  const dwellDoneRef = useRef(false);
  const stampVisibleRef = useRef(false);

  const markReadNow = useCallback(() => {
    if (readRef.current) return;
    readRef.current = true;
    dwellDoneRef.current = true;
    setStoryRead(true);
    // T-FIX11: the soft stamp chime plays only at the moment it is earned.
    playSound('discovery-twinkle');
    onMarkRead(article.id);
  }, [article.id, onMarkRead]);

  // A story swap should not leave the text-size popover or a photo lightbox
  // open over the new one, and each story counts fresh read time.
  useEffect(() => {
    readRef.current = isRead;
    setStoryRead(isRead);
    dwellDoneRef.current = false;
    stampVisibleRef.current = false;
    setSizeOpen(false);
    setPhotoOpen(false);
  }, [article.id]);

  // A story counts as read only after it has stayed open for 20 seconds.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      dwellDoneRef.current = true;
      if (stampVisibleRef.current) markReadNow();
    }, STORY_READ_DWELL_MS);
    return () => window.clearTimeout(timer);
  }, [article.id, markReadNow]);

  // Reaching the Story read stamp (at least half visible) completes the read.
  useEffect(() => {
    if (storyRead) return;
    const stamp = stampRef.current;
    if (!stamp || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        stampVisibleRef.current =
          entry.isIntersecting && entry.intersectionRatio >= 0.5;
        if (stampVisibleRef.current && dwellDoneRef.current) markReadNow();
      },
      { threshold: [0, 0.5, 1] },
    );
    observer.observe(stamp);
    return () => observer.disconnect();
  }, [article.id, markReadNow, storyRead]);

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

  const favoriteLabel = isFavorite
    ? format(copy.explore.removeFavorite, { title: article.title })
    : format(copy.explore.saveFavorite, { title: article.title });

  const nextStories = relatedStories(article);

  return (
    <>
      <Modal
        variant="fullscreen"
        labelledBy="article-reader-title"
        onClose={onClose}
        resetKey={article.id}
        barClassName="reader__bar"
        panelClassName="overlay__panel--reader"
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
        className="reader"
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

          <div className="reader__text" data-reader-text data-reader-tier={readingLevel}>
          <p className="overlay__body reader__body" data-reader-body>
            {readerBody(article, readingLevel)}
          </p>

          <div className="reader__facts" data-reader-facts>
            <p className="story__facts-label">{copy.explore.factsLabel}</p>
            <ul className="story__facts">
              {article.facts.map((fact) => (
                <li key={fact} className="story__fact">
                  {fact}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {article.glossary && article.glossary.length > 0 && (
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
                {article.glossary.map((entry) => (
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

        <p
          ref={stampRef}
          className="reader__stamp"
          data-story-read-stamp
          data-story-read={storyRead ? 'true' : 'false'}
          aria-live="polite"
        >
          <span className="reader__stamp-mark" aria-hidden="true">
            {storyRead && (
              <CheckCircle weight="fill" focusable="false" />
            )}
          </span>
          <span className="reader__stamp-text">
            {copy.explore.storyReadStamp}
          </span>
        </p>

        {article.quiz && article.quiz.length > 0 && (
          <QuickQuiz
            key={article.id}
            articleId={article.id}
            questions={article.quiz}
            onAnswerFirst={markReadNow}
          />
        )}

        {nextStories.length > 0 && (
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
              {nextStories.map((next) => (
                <li key={next.id}>
                  <button
                    type="button"
                    className="reader__next-card"
                    data-reader-next-story={next.id}
                    onClick={() => onOpenArticle(next.id)}
                  >
                    <span
                      className="reader__next-badge"
                      data-category={next.category}
                    >
                      {copy.explore.categories[next.category]}
                    </span>
                    <span className="reader__next-title">{next.title}</span>
                    <span className="reader__next-hook">{next.hook}</span>
                    <span className="reader__next-more">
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
        </div>
      </div>
      </Modal>

      {photoOpen && (
        <PhotoLightbox
          article={article}
          onClose={() => setPhotoOpen(false)}
        />
      )}
    </>
  );
}

/** One retry always changes the order so a kid never just replays positions. */
function shuffleChoices(previous: number[]): number[] {
  const next = [...previous];
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [next[index], next[swap]] = [next[swap], next[index]];
  }
  if (
    next.length > 1 &&
    next.every((value, index) => value === previous[index])
  ) {
    return [...next.slice(1), next[0]];
  }
  return next;
}

/**
 * Quick Quiz at the end of a story (T6a). Three calm questions, no timer and
 * no lost stars: a wrong pick shows the right answer plus a line from the
 * story, and the story star is saved the moment the last answer is picked.
 */
function QuickQuiz({
  articleId,
  questions,
  onAnswerFirst,
}: {
  articleId: string;
  questions: QuizQuestion[];
  onAnswerFirst?: () => void;
}) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [orders, setOrders] = useState<number[][]>(() =>
    questions.map((question) => question.choices.map((_, index) => index)),
  );
  const [earnedNow, setEarnedNow] = useState(false);
  const [starSaved, setStarSaved] = useState(() => hasEarnedStar(articleId));

  const total = questions.length;
  const question = questions[questionIndex];
  const isLast = questionIndex === total - 1;
  const order =
    orders[questionIndex] ?? question.choices.map((_, index) => index);
  const answered = picked !== null;
  const correctOriginal = question.answer;
  const correctText = question.choices[correctOriginal];
  const pickedCorrect = answered && picked === correctOriginal;

  const choose = (originalIndex: number) => {
    if (answered) return;
    // T-FIX11: answering the first quiz question counts the story as read.
    if (questionIndex === 0) onAnswerFirst?.();
    // Save on the third pick before any state change or animation can freeze.
    if (isLast) {
      earnStar(articleId);
      // T-SOUND1b: the star unlock is the one big win in a story, so play
      // the celebration earcon instead of a plain tap.
      playSound('celebration');
    } else {
      playSound(originalIndex === correctOriginal ? 'tap' : 'gentle-try-again');
    }
    void hapticTap();
    setPicked(originalIndex);
    if (isLast) {
      setStarSaved(true);
      setEarnedNow(true);
    }
  };

  const nextQuestion = () => {
    playSound('tap');
    void hapticTap();
    setQuestionIndex((index) => Math.min(index + 1, total - 1));
    setPicked(null);
  };

  const tryAgain = () => {
    playSound('tap');
    void hapticTap();
    setOrders((current) =>
      questions.map((item, index) => {
        const previous =
          current[index] ?? item.choices.map((_, choiceIndex) => choiceIndex);
        return shuffleChoices(previous);
      }),
    );
    setQuestionIndex(0);
    setPicked(null);
    setEarnedNow(false);
  };

  return (
    <section
      className="reader__quiz"
      data-reader-quiz
      aria-labelledby="reader-quiz-title"
    >
      <div className="reader__quiz-head">
        <h3 className="reader__quiz-title" id="reader-quiz-title">
          {copy.explore.quizTitle}
        </h3>
        <p className="reader__quiz-progress" data-quiz-progress>
          {format(copy.explore.quizProgress, {
            current: questionIndex + 1,
            total,
          })}
        </p>
      </div>

      {starSaved && !earnedNow && (
        <p className="reader__quiz-saved" data-quiz-saved>
          <Star weight="fill" aria-hidden="true" focusable="false" />
          <span>{copy.explore.quizSaved}</span>
        </p>
      )}

      <p
        className="reader__quiz-question"
        id="reader-quiz-question"
        data-quiz-question
      >
        {question.prompt}
      </p>

      <div
        className="reader__quiz-choices"
        role="group"
        aria-labelledby="reader-quiz-question"
      >
        {order.map((originalIndex) => {
          const isCorrect = originalIndex === correctOriginal;
          const state = !answered
            ? 'idle'
            : isCorrect
              ? 'correct'
              : originalIndex === picked
                ? 'wrong'
                : 'idle';
          return (
            <button
              key={question.choices[originalIndex]}
              type="button"
              className="reader__quiz-choice"
              data-quiz-choice
              data-choice-state={state}
              disabled={answered}
              onClick={() => choose(originalIndex)}
            >
              <span>{question.choices[originalIndex]}</span>
              {answered && isCorrect && (
                <CheckCircle weight="fill" aria-hidden="true" focusable="false" />
              )}
            </button>
          );
        })}
      </div>

      {answered && (
        <div
          className="reader__quiz-feedback"
          data-quiz-feedback
          role="status"
          aria-live="polite"
        >
          <p
            className="reader__quiz-result"
            data-quiz-result={pickedCorrect ? 'correct' : 'wrong'}
          >
            {pickedCorrect
              ? copy.explore.quizCorrect
              : format(copy.explore.quizWrong, { answer: correctText })}
          </p>
          <p className="reader__quiz-why">
            <strong>{copy.explore.quizWhy}</strong> {question.because}
          </p>
        </div>
      )}

      {answered && !isLast && (
        <button
          type="button"
          className="wb-btn wb-btn--gold reader__quiz-next"
          data-quiz-next
          onClick={nextQuestion}
        >
          <span>{copy.explore.quizNext}</span>
          <ArrowRight weight="bold" aria-hidden="true" focusable="false" />
        </button>
      )}

      {answered && isLast && (
        <div className="reader__quiz-done" data-quiz-done>
          <div className="reader__quiz-celebrate" data-quiz-celebrate>
            <div className="reader__quiz-celebrate-body">
              <p className="reader__quiz-earned" data-quiz-earned>
                <Star weight="fill" aria-hidden="true" focusable="false" />
                <span>{copy.explore.quizEarned}</span>
              </p>
            </div>
            {/* T-MASCOT1c: Rex celebrates only when the star just unlocked. */}
            {earnedNow && (
              <RexMascot pose="celebrating" className="rex--quiz" />
            )}
          </div>
          <button
            type="button"
            className="wb-btn wb-btn--ghost reader__quiz-retry"
            data-quiz-retry
            onClick={tryAgain}
          >
            <ArrowClockwise weight="bold" aria-hidden="true" focusable="false" />
            <span>{copy.explore.quizTryAgain}</span>
          </button>
        </div>
      )}
    </section>
  );
}
