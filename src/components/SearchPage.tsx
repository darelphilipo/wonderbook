import { useLayoutEffect, useRef, type RefObject } from 'react';
import { ArrowLeft } from '@phosphor-icons/react';
import type { TrailSignals } from '../content/recommend';
import { copy, format } from '../i18n';
import { useExploreList } from '../hooks/useExploreList';
import type { ReadingLevel } from '../storage/preferences';
import { ExploreEmptySearch, ExploreSearch } from './ExploreSearch';
import { StoryGrid } from './StoryGrid';
import { SurpriseCard } from './SurpriseCard';
import {
  clearStoryAnchor,
  loadExploreVisibleCount,
  restoreExploreScroll,
} from './explorePlace';

type SearchPageProps = {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  onClear: () => void;
  onBack: () => void;
  focusOnOpen: boolean;
  onFocusHandled: () => void;
  favorites: string[];
  readIds: string[];
  readingLevel: ReadingLevel;
  trailSignals: TrailSignals;
  restoreOnMount: boolean;
  onOpenArticle: (articleId: string, tapped: HTMLElement | null) => void;
  onToggleFavorite: (articleId: string) => void;
  onSurpriseMe: () => void;
  onVisibleCountChange: (count: number) => void;
};

/**
 * T-NEW10a: Search is its own white page inside Explore, with a round Back,
 * the search box and the yellow Cannot pick? card when no words are typed.
 * It scrolls with the window and keeps its words, cards and place across a
 * story or a tab change, like the shelf page.
 */
export function SearchPage({
  inputRef,
  query,
  onQueryChange,
  onClear,
  onBack,
  focusOnOpen,
  onFocusHandled,
  favorites,
  readIds,
  readingLevel,
  trailSignals,
  restoreOnMount,
  onOpenArticle,
  onToggleFavorite,
  onSurpriseMe,
  onVisibleCountChange,
}: SearchPageProps) {
  const keepScrollRef = useRef<number | null>(null);
  const restoredRef = useRef(!restoreOnMount);
  const list = useExploreList({
    query,
    shelf: 'all',
    favoritesOnly: false,
    favorites,
    readingLevel,
    initialVisibleCount: loadExploreVisibleCount('search'),
  });

  useLayoutEffect(() => {
    if (!focusOnOpen) return;
    inputRef.current?.focus();
    onFocusHandled();
  }, [focusOnOpen, inputRef, onFocusHandled]);

  useLayoutEffect(() => {
    onVisibleCountChange(list.visibleCount);
  }, [list.visibleCount, onVisibleCountChange]);

  useLayoutEffect(() => {
    if (keepScrollRef.current === null) return;
    const scrollY = keepScrollRef.current;
    keepScrollRef.current = null;
    window.scrollTo(0, scrollY);
  }, [list.visibleCount]);

  // Coming back from another tab restores the scroll spot once the index and
  // matching sentences are in place, so cards are not taller or shorter.
  useLayoutEffect(() => {
    if (restoredRef.current) return;
    if (!list.searchSettled || list.matchLinesWaiting) return;
    restoredRef.current = true;
    restoreExploreScroll('search');
  }, [list.searchSettled, list.matchLinesWaiting]);

  useLayoutEffect(() => {
    if (!restoredRef.current) return;
    clearStoryAnchor('search');
  }, [list.searchSettled, list.matchLinesWaiting]);

  const queryOn = query.trim().length > 0;
  const showMoreResults = () => {
    keepScrollRef.current = window.scrollY;
    list.showMore();
  };

  return (
    <div className="search-page" data-explore-shelf data-search-page>
      <header className="search-page__top">
        <button
          type="button"
          className="shelf-page__back search-page__back"
          data-search-back
          aria-label={copy.explore.back}
          onClick={onBack}
        >
          <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
        </button>
        <ExploreSearch
          inputRef={inputRef}
          query={query}
          onQueryChange={onQueryChange}
          onSearchFocus={list.onSearchFocus}
          onClear={onClear}
        />
      </header>

      <div className="search-page__body">
        <SurpriseCard hidden={queryOn} onSurprise={onSurpriseMe} />

        {queryOn && (
          <>
            {list.total > 0 && (
              <p className="shelf__results" data-shelf-results aria-live="polite">
                {list.total === 1
                  ? copy.explore.resultOne
                  : format(copy.explore.results, { count: list.total })}
              </p>
            )}

            {list.total === 0 ? (
              list.loading ? null : (
                <ExploreEmptySearch
                  query={query}
                  category="all"
                  favoritesOnly={false}
                  favorites={favorites}
                  readingLevel={readingLevel}
                  searchIndex={list.searchIndex}
                  trailSignals={trailSignals}
                  onOpenArticle={onOpenArticle}
                  onSearchAll={() => inputRef.current?.focus()}
                  onSurpriseMe={onSurpriseMe}
                />
              )
            ) : (
              <StoryGrid
                shownResults={list.shownResults}
                matchLines={list.matchLines}
                favorites={favorites}
                readIds={readIds}
                motionOn={false}
                hasMoreResults={list.total > list.visibleCount}
                onOpen={onOpenArticle}
                onToggleFavorite={onToggleFavorite}
                onShowMore={showMoreResults}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
