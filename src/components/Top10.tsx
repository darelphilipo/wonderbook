import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import '../styles/top10.css';
import { photoFocusStyle } from '../content/articleText';
import {
  STARTER_ARTICLES,
  articleThumbSrc,
  loadFavorites,
  loadReadIds,
  loadScholarReadIds,
  markScholarRead,
  markStoryRead,
  saveFavorites,
  saveReadIds,
  saveScholarReadIds,
} from '../content/explore';
import { loadTop10Lists, type Top10List } from '../content/records';
import { usePhoneLayout } from '../hooks/usePhoneLayout';
import {
  scrollRowItemIntoView,
  useScrollFade,
} from '../hooks/useScrollFade';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import type { ReadingLevel } from '../storage/preferences';
import { ArticleReader, StoryHistoryStep } from './ArticleReader';
import { ErrorBoundary } from './ErrorBoundary';
import {
  clearTop10Anchor,
  loadTop10ListId,
  rememberTop10Anchor,
  rememberTop10List,
  rememberTop10Scroll,
  restoreTop10Place,
} from './top10Place';

const STORY_BY_ID = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article]),
);

type Top10Props = {
  readingLevel: ReadingLevel;
  readingBlocked: boolean;
  onReadingChange: (open: boolean) => void;
  onReadingBlocked: () => boolean;
  onStarEarned?: () => void;
  onProgressChange?: () => void;
  storyCloseRequest?: number;
  onReady?: () => void;
};

/**
 * T8b: the Top 10 tab, loaded in its own JS and CSS chunk. Bundled lists sit
 * in one scrollable row of buttons; picking one shows its 10 ranked story cards.
 * Tapping a card opens the full story reader and closing returns to the same
 * list and scroll place.
 */
export function Top10({
  readingLevel,
  readingBlocked,
  onReadingChange,
  onReadingBlocked,
  onStarEarned,
  onProgressChange,
  storyCloseRequest = 0,
  onReady,
}: Top10Props) {
  const [lists, setLists] = useState<Top10List[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [selectedListId, setSelectedListId] = useState<string | null>(() =>
    loadTop10ListId(),
  );
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [readIds, setReadIds] = useState<string[]>(loadReadIds);
  const [storyPath, setStoryPath] = useState<string[]>([]);
  const openArticleId =
    storyPath.length > 0 ? storyPath[storyPath.length - 1] : null;
  const previousArticleId =
    storyPath.length > 1 ? storyPath[storyPath.length - 2] : null;

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    setLists(null);
    try {
      const next = loadTop10Lists();
      if (!cancelled) setLists(next);
    } catch {
      if (!cancelled) setLoadError(true);
    }
    return () => {
      cancelled = true;
    };
  }, [retryKey]);

  const activeList =
    lists && lists.length > 0
      ? lists.find((list) => list.id === selectedListId) ?? lists[0]
      : null;

  // T8c: on tablets the picked list is one sideways row of large cards with
  // the shared edge fade. Phones keep their vertical stack.
  const isPhone = usePhoneLayout();
  const { wrapRef: rowWrapRef, rowRef: rowRef } =
    useScrollFade<HTMLUListElement>(!isPhone, [activeList?.id]);

  // The row of list buttons fades at an edge that still has more, and the
  // picked button is always in view, also after coming back to the tab.
  const { wrapRef: listsWrapRef, rowRef: listsRowRef } =
    useScrollFade<HTMLDivElement>(true, [lists]);

  useLayoutEffect(() => {
    const row = listsRowRef.current;
    const picked = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && picked) scrollRowItemIntoView(row, picked, 32);
  }, [activeList?.id, listsRowRef]);

  useEffect(() => {
    if (!activeList) return;
    if (activeList.id !== selectedListId) setSelectedListId(activeList.id);
    rememberTop10List(activeList.id);
  }, [activeList, selectedListId]);

  // A newly picked list starts at rank 1 instead of keeping the last row place.
  useLayoutEffect(() => {
    if (isPhone) return;
    const row = rowRef.current;
    if (row) row.scrollLeft = 0;
  }, [activeList?.id, isPhone, rowRef]);

  // Keep the scroll place in memory while the list is open.
  useEffect(() => {
    const onScroll = () => {
      if (openArticleId === null) rememberTop10Scroll();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [openArticleId]);

  // Returning to the tab puts the kid back where they were.
  const restoredPlaceRef = useRef(false);
  useLayoutEffect(() => {
    if (!activeList || restoredPlaceRef.current) return;
    restoredPlaceRef.current = true;
    restoreTop10Place();
  }, [activeList]);

  // Closing a story brings the same list and scroll place back.
  const wasOpenRef = useRef(openArticleId !== null);
  const restoreAfterCloseRef = useRef(false);
  useLayoutEffect(() => {
    const isOpen = openArticleId !== null;
    if (wasOpenRef.current && !isOpen) {
      restoreTop10Place();
      restoreAfterCloseRef.current = true;
    }
    wasOpenRef.current = isOpen;
  }, [openArticleId]);

  useEffect(() => {
    if (!restoreAfterCloseRef.current) return;
    restoreAfterCloseRef.current = false;
    restoreTop10Place();
    const frame = window.requestAnimationFrame(() => {
      restoreTop10Place();
      clearTop10Anchor();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openArticleId]);

  // Let App count reading minutes and enforce the grown-up's daily limit.
  useEffect(() => {
    const reading = openArticleId !== null;
    onReadingChange(reading);
    return () => {
      if (reading) onReadingChange(false);
    };
  }, [openArticleId, onReadingChange]);

  useEffect(() => {
    if (readingBlocked) {
      setStoryPath((current) => (current.length === 0 ? current : []));
    }
  }, [readingBlocked]);

  const showArticle = (
    id: string,
    asHop = false,
    tapped: HTMLElement | null = null,
  ) => {
    if (readingBlocked && onReadingBlocked()) return;
    if (!asHop) rememberTop10Anchor(id, tapped);
    playSound('story-open');
    void hapticTap();
    setStoryPath((current) => {
      if (!asHop || current.length === 0) return [id];
      if (current[current.length - 1] === id) return current;
      return [...current, id];
    });
  };

  const openNextArticle = (id: string) => showArticle(id, true);

  const stepBackArticle = () => {
    setStoryPath((current) =>
      current.length <= 1 ? [] : current.slice(0, -1),
    );
  };

  // Tab taps close the whole story trail at once.
  const handledCloseRequestRef = useRef(storyCloseRequest);
  useEffect(() => {
    if (storyCloseRequest === handledCloseRequestRef.current) return;
    handledCloseRequestRef.current = storyCloseRequest;
    setStoryPath((current) => (current.length === 0 ? current : []));
  }, [storyCloseRequest]);

  // Save the read list before checking progress, so a new badge or level card
  // can show right over the open story.
  const markRead = (id: string) => {
    const current = loadReadIds();
    const next = markStoryRead(current, id);
    if (next.length === current.length) return;
    saveReadIds(next);
    setReadIds(next);
    onProgressChange?.();
  };

  // Scholar-version reads count toward the Deep Diver badge.
  const recordScholarRead = (id: string) => {
    const current = loadScholarReadIds();
    const next = markScholarRead(current, id);
    if (next.length === current.length) return;
    saveScholarReadIds(next);
    onProgressChange?.();
  };

  const toggleFavorite = (id: string) => {
    const wasSaved = favorites.includes(id);
    const next = wasSaved
      ? favorites.filter((savedId) => savedId !== id)
      : [...favorites, id];
    saveFavorites(next);
    setFavorites(next);
    playSound(wasSaved ? 'favorite-off' : 'favorite-on');
    void hapticTap();
  };

  const pickList = (id: string) => {
    if (id === selectedListId) return;
    playSound('tap');
    void hapticTap();
    setSelectedListId(id);
    rememberTop10List(id);
  };

  const activeArticle = openArticleId
    ? STORY_BY_ID.get(openArticleId)
    : undefined;

  return (
    <div className="top10" data-top10 data-top10-active-list={activeList?.id ?? ''}>
      {!lists && !loadError && (
        <p className="top10__hint" role="status">
          {copy.top10.loading}
        </p>
      )}

      {loadError && (
        <div className="top10__error" data-top10-error role="alert">
          <p className="top10__error-text">{copy.top10.error}</p>
          <button
            type="button"
            className="wb-btn wb-btn--gold top10__retry"
            data-top10-retry
            onClick={() => setRetryKey((key) => key + 1)}
          >
            {copy.top10.retry}
          </button>
        </div>
      )}

      {lists && lists.length === 0 && (
        <p className="top10__hint" role="status" data-top10-empty>
          {copy.top10.empty}
        </p>
      )}

      {lists && lists.length > 0 && activeList && (
        <>
          <div className="shelf-scroll-wrap" ref={listsWrapRef} data-top10-lists-wrap>
            <div
              className="top10__lists"
              ref={listsRowRef}
              role="group"
              aria-label={copy.top10.listsLabel}
            >
              {lists.map((list) => {
                const selected = list.id === activeList.id;
                return (
                  <button
                    key={list.id}
                    type="button"
                    className="top10__list-btn"
                    data-top10-pick={list.id}
                    data-list-id={list.id}
                    aria-pressed={selected}
                    onClick={() => pickList(list.id)}
                  >
                    {list.title}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="shelf-scroll-wrap top10__row-wrap"
            ref={rowWrapRef}
            data-top10-row-wrap
            data-fade-left="false"
            data-fade-right="false"
          >
            <ul
              className="top10__grid"
              ref={rowRef}
              data-top10-grid
              aria-label={activeList.title}
            >
              {activeList.records.map((record, index) => {
                const article = STORY_BY_ID.get(record.story);
                if (!article) return null;
                const rank = index + 1;
                return (
                  <li
                    key={`${activeList.id}-${record.story}`}
                    className="top10-card"
                    data-top10-card={record.story}
                    data-top10-rank={rank}
                  >
                    <button
                      type="button"
                      className="top10-card__open"
                      data-top10-open={record.story}
                      aria-haspopup="dialog"
                      onClick={(event) =>
                        showArticle(record.story, false, event.currentTarget)
                      }
                      onFocus={(event) => {
                        if (isPhone || !rowRef.current) return;
                        const card = event.currentTarget.closest<HTMLElement>(
                          '[data-top10-card]',
                        );
                        if (!card) return;
                        scrollRowItemIntoView(rowRef.current, card, 12);
                      }}
                    >
                      <span className="top10-card__media">
                        <img
                          className="top10-card__photo"
                          src={articleThumbSrc(article)}
                          alt=""
                          width="400"
                          height="267"
                          loading="eager"
                          decoding="async"
                          style={photoFocusStyle(article)}
                          data-top10-photo={record.story}
                        />
                        <span
                          className="top10-card__rank"
                          data-top10-rank-number={rank}
                        >
                          {rank}
                        </span>
                      </span>
                      <span className="top10-card__body">
                        <span className="top10-card__what" data-top10-what>
                          {record.what}
                        </span>
                        <span className="top10-card__value" data-top10-value>
                          {record.value}
                        </span>
                        <span className="top10-card__more" aria-hidden="true">
                          {copy.explore.openStory}
                          <ArrowRight
                            weight="bold"
                            aria-hidden="true"
                            focusable="false"
                          />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      {activeArticle && (
        <ErrorBoundary
          resetKey={activeArticle.id}
          variant="story"
          onBack={stepBackArticle}
        >
          <ArticleReader
            article={activeArticle}
            readingLevel={readingLevel}
            isFavorite={favorites.includes(activeArticle.id)}
            isRead={readIds.includes(activeArticle.id)}
            trailReason={null}
            previousArticleId={previousArticleId}
            onToggleFavorite={() => toggleFavorite(activeArticle.id)}
            onMarkRead={markRead}
            onMarkScholarRead={recordScholarRead}
            onOpenArticle={openNextArticle}
            onStarEarned={onStarEarned}
            onProgressChange={onProgressChange}
            onClose={stepBackArticle}
          />
        </ErrorBoundary>
      )}

      {activeArticle &&
        storyPath.slice(1).map((id, index) => (
          <StoryHistoryStep key={`${index}-${id}`} onBack={stepBackArticle} />
        ))}
    </div>
  );
}
