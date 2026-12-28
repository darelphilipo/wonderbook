import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useLayoutEffect } from 'react';
import type { StoryIndexEntry } from '../content/explore';
import type { SentenceMatch } from '../content/searchMatch';
import { copy } from '../i18n';
import { StoryCard } from './StoryCard';

type StoryGridProps = {
  shownResults: StoryIndexEntry[];
  matchLines: Record<string, SentenceMatch> | null;
  favorites: string[];
  readIds: string[];
  /** T-MOTION1: My favorites with no search typed, so un-hearting glides. */
  motionOn: boolean;
  /** T-NEW7d: shelf pages on phones mix full-width and half-width cards. */
  bigSmall?: boolean;
  hasMoreResults: boolean;
  onOpen: (articleId: string, tapped: HTMLElement | null) => void;
  onToggleFavorite: (articleId: string) => void;
  onShowMore: () => void;
};

/**
 * T-PREP3b: the Explore story grid and Show more button, moved out of
 * ExploreShelf unchanged. Grid motion only runs in My favorites with no
 * search typed; the layout effect turns it off before the list swaps.
 */
export function StoryGrid({
  shownResults,
  matchLines,
  favorites,
  readIds,
  motionOn,
  bigSmall = false,
  hasMoreResults,
  onOpen,
  onToggleFavorite,
  onShowMore,
}: StoryGridProps) {
  const [gridRef, setGridMotion] = useAutoAnimate<HTMLUListElement>({
    duration: 220,
    easing: 'ease-out',
  });
  // Disable in a layout effect so a shelf tap turns motion off before the
  // list swaps, then enable after the filter's own render has settled.
  useLayoutEffect(() => {
    if (!motionOn) setGridMotion(false);
  }, [motionOn, setGridMotion]);
  useEffect(() => {
    if (!motionOn) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setGridMotion(true);
  }, [motionOn, setGridMotion]);

  return (
    <>
      <ul
        className={`shelf__grid${bigSmall ? ' shelf__grid--big-small' : ''}`}
        ref={gridRef}
      >
        {shownResults.map((article) => (
          <StoryCard
            key={article.id}
            article={article}
            prefix="shelf-card"
            lineClassName="shelf-card__hook"
            line={
              matchLines?.[article.id] ? (
                <>
                  {matchLines[article.id].before}
                  <strong>{matchLines[article.id].match}</strong>
                  {matchLines[article.id].after}
                </>
              ) : (
                article.hook
              )
            }
            dataNames={{
              card: 'data-article-card',
              open: 'data-article-open',
              photo: 'data-article-photo',
              favorite: 'data-favorite-toggle',
              line: matchLines?.[article.id]
                ? { name: 'data-search-match', value: article.id }
                : undefined,
            }}
            saved={favorites.includes(article.id)}
            read={readIds.includes(article.id)}
            onOpen={(tapped) => onOpen(article.id, tapped)}
            onToggleFavorite={() => onToggleFavorite(article.id)}
          />
        ))}
      </ul>
      {hasMoreResults && (
        <div className="shelf__more-row">
          <button
            type="button"
            className="wb-btn wb-btn--ghost shelf__more"
            data-show-more
            onClick={onShowMore}
          >
            {copy.explore.showMore}
          </button>
        </div>
      )}
    </>
  );
}
