import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import '../styles/top10.css';
import { photoFocusStyle } from '../content/articleText';
import {
  STARTER_ARTICLES,
  articlePhotoSrc,
  articleThumbSrc,
  storyPhotoSrc,
} from '../content/explore';
import { loadTop10Lists, type Top10List } from '../content/records';
import { usePhoneLayout } from '../hooks/usePhoneLayout';
import { useStoryReader } from '../hooks/useStoryReader';
import {
  scrollRowItemIntoView,
  useScrollFade,
} from '../hooks/useScrollFade';
import { copy } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';
import { refreshStatusBar } from '../platform/systemBars';
import type { ReadingLevel } from '../storage/preferences';
import { StoryReaderOverlay } from './StoryReaderOverlay';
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
  /** Home in a chain of stories goes to the top of Explore. */
  onGoHome?: () => void;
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
  onGoHome,
  onReady,
}: Top10Props) {
  const [lists, setLists] = useState<Top10List[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [selectedListId, setSelectedListId] = useState<string | null>(() =>
    loadTop10ListId(),
  );
  const {
    activeArticle,
    storyPath,
    favorites,
    readIds,
    openArticleId,
    previousArticleId,
    showArticle,
    openNextArticle,
    stepBackArticle,
    markRead,
    recordScholarRead,
    toggleFavorite,
  } = useStoryReader({
    readingBlocked,
    onReadingChange,
    onReadingBlocked,
    onProgressChange,
    storyCloseRequest,
  });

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

  // T-NEW23a: phones lead with a full-bleed rank 1 photo and a white sheet for
  // ranks 2 to 10. T-NEW23b: tablets keep rank 1 as a tall sticky photo on the
  // left, with the list buttons and ranks 2 to 10 scrolling on the right.
  const isPhone = usePhoneLayout();
  const sideRef = useRef<HTMLDivElement>(null);
  // T-NEW23a: the phone clock icons sit on the rank 1 photo, which loads late.
  useEffect(() => {
    refreshStatusBar();
  }, [activeList?.id]);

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

  // Turning the tablet between the two layouts keeps the place. Ignore scroll
  // events while the browser clamps the old pane before React puts it back.
  const turningRef = useRef(false);
  useEffect(() => {
    let timer = 0;
    const onResize = () => {
      turningRef.current = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        turningRef.current = false;
      }, 150);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.clearTimeout(timer);
    };
  }, []);

  // Keep the scroll place in memory while the list is open, on the page
  // (phones) or in the right side (tablets).
  useEffect(() => {
    const onScroll = () => {
      if (turningRef.current) return;
      if (openArticleId === null) rememberTop10Scroll();
    };
    const side = sideRef.current;
    window.addEventListener('scroll', onScroll, { passive: true });
    side?.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      side?.removeEventListener('scroll', onScroll);
    };
  }, [openArticleId, isPhone, activeList?.id]);

  // Returning to the tab puts the kid back where they were.
  const restoredPlaceRef = useRef(false);
  useLayoutEffect(() => {
    if (!activeList || restoredPlaceRef.current) return;
    restoredPlaceRef.current = true;
    restoreTop10Place();
  }, [activeList]);

  // Turning across the 900px breakpoint moves the place to the new scroller.
  const wasPhoneRef = useRef(isPhone);
  useLayoutEffect(() => {
    if (wasPhoneRef.current === isPhone) return;
    wasPhoneRef.current = isPhone;
    restoreTop10Place();
  }, [isPhone]);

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

  const openFromList = (
    id: string,
    asHop = false,
    tapped: HTMLElement | null = null,
  ) => {
    showArticle(id, asHop, () => {
      if (!asHop) rememberTop10Anchor(id, tapped);
    });
  };

  const pickList = (id: string) => {
    if (id === selectedListId) return;
    playSound('tap');
    void hapticTap();
    setSelectedListId(id);
    rememberTop10List(id);
  };

  const renderCard = (
    record: Top10List['records'][number],
    index: number,
    mode: 'phone-hero' | 'phone-row' | 'tablet-hero' | 'tablet-row',
  ) => {
    const article = STORY_BY_ID.get(record.story);
    if (!article) return null;
    const rank = index + 1;
    const thumb = record.photo
      ? storyPhotoSrc(`${record.photo}-thumb.webp`)
      : articleThumbSrc(article);
    const photo = record.photo
      ? storyPhotoSrc(`${record.photo}.webp`)
      : articlePhotoSrc(article);
    const isHero = mode === 'phone-hero' || mode === 'tablet-hero';
    const key = `${activeList?.id ?? ''}-${record.story}`;
    const content = (
      <button
        type="button"
        className="top10-card__open"
        data-top10-open={record.story}
        aria-haspopup="dialog"
        onClick={(event) =>
          openFromList(record.story, false, event.currentTarget)
        }
      >
        <span className="top10-card__media">
          <img
            className="top10-card__photo"
            src={thumb}
            srcSet={`${thumb} 400w, ${photo} 800w`}
            sizes={
              mode === 'phone-hero'
                ? '100vw'
                : mode === 'tablet-hero'
                  ? '(min-width: 900px) and (orientation: landscape) 392px, 100vw'
                  : '(min-width: 1400px) 120px, 84px'
            }
            alt=""
            width="400"
            height="267"
            loading="eager"
            decoding="async"
            style={record.photo ? undefined : photoFocusStyle(article)}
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
    );
    if (isHero) {
      return (
        <div
          key={key}
          className={`top10-card top10-card--hero${
            mode === 'phone-hero'
              ? ' top10-card--phone'
              : ' top10-card--tablet-hero'
          }`}
          data-top10-card={record.story}
          data-top10-rank={rank}
        >
          {content}
        </div>
      );
    }
    return (
      <li
        key={key}
        className={
          mode === 'phone-row'
            ? 'top10-card top10-card--phone'
            : 'top10-card top10-card--tablet-row'
        }
        data-top10-card={record.story}
        data-top10-rank={rank}
      >
        {content}
      </li>
    );
  };

  const renderListPicker = (
    loadedLists: Top10List[],
    picked: Top10List,
  ) => (
    <div
      className="shelf-scroll-wrap top10__lists-wrap"
      ref={listsWrapRef}
      data-top10-lists-wrap
    >
      <div
        className="top10__lists"
        ref={listsRowRef}
        role="group"
        aria-label={copy.top10.listsLabel}
      >
        {loadedLists.map((list) => {
          const selected = list.id === picked.id;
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
  );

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

      {lists && lists.length > 0 && activeList && isPhone && (
        <>
          {renderListPicker(lists, activeList)}
          <div
            className="shelf-scroll-wrap top10__row-wrap"
            data-top10-row-wrap
            data-fade-left="false"
            data-fade-right="false"
          >
            <div
              className="top10__phone"
              data-top10-grid
              aria-label={activeList.title}
            >
              {renderCard(activeList.records[0], 0, 'phone-hero')}
              <div className="top10__sheet">
                <h2 className="top10__list-title">{activeList.title}</h2>
                <ol className="top10__rows" start={2}>
                  {activeList.records
                    .slice(1)
                    .map((record, index) =>
                      renderCard(record, index + 1, 'phone-row'),
                    )}
                </ol>
              </div>
            </div>
          </div>
        </>
      )}

      {lists && lists.length > 0 && activeList && !isPhone && (
        <>
          {renderCard(activeList.records[0], 0, 'tablet-hero')}
          <div className="top10__side" ref={sideRef} data-top10-side>
            {renderListPicker(lists, activeList)}
            <h2 className="top10__list-title">{activeList.title}</h2>
            <ol
              className="top10__rows top10__rows--tablet"
              start={2}
              data-top10-grid
              aria-label={activeList.title}
            >
              {activeList.records
                .slice(1)
                .map((record, index) =>
                  renderCard(record, index + 1, 'tablet-row'),
                )}
            </ol>
          </div>
        </>
      )}

      <StoryReaderOverlay
        activeArticle={activeArticle}
        storyPath={storyPath}
        readingLevel={readingLevel}
        favorites={favorites}
        readIds={readIds}
        trailReason={null}
        previousArticleId={previousArticleId}
        onToggleFavorite={toggleFavorite}
        onMarkRead={markRead}
        onMarkScholarRead={recordScholarRead}
        onOpenArticle={openNextArticle}
        onStarEarned={onStarEarned}
        onProgressChange={onProgressChange}
        onBack={stepBackArticle}
        onGoHome={onGoHome}
      />
    </div>
  );
}
