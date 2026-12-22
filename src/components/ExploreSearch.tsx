import type { RefObject } from 'react';
import { useMemo } from 'react';
import { MagnifyingGlass, Shuffle, X } from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import {
  articlePhotoSrc,
  emptySearchHelp,
  type ExploreCategory,
} from '../content/explore';
import {
  TRAIL_PICK_LIMIT,
  tryAgainStories,
  type TrailSignals,
} from '../content/recommend';
import type { StorySearch } from '../content/storySearch';
import type { ReadingLevel } from '../storage/preferences';
import { copy, format } from '../i18n';
import { RexMascot } from './RexMascot';

export type CategoryFilter = ExploreCategory | 'all';

type ExploreSearchProps = {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  onSearchFocus: () => void;
  onClear: () => void;
};

/** T-ARCH7: the Explore search box, moved out of ExploreShelf unchanged. */
export function ExploreSearch({
  inputRef,
  query,
  onQueryChange,
  onSearchFocus,
  onClear,
}: ExploreSearchProps) {
  return (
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
        ref={inputRef}
        id="explore-search"
        className="shelf__search-input"
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        placeholder={copy.explore.searchPlaceholder}
        value={query}
        onFocus={onSearchFocus}
        onChange={(event) => onQueryChange(event.target.value)}
      />
      {query && (
        <button
          type="button"
          className="shelf__search-clear wb-btn wb-btn--ghost"
          aria-label={copy.explore.clearSearch}
          onClick={onClear}
        >
          <X weight="bold" aria-hidden="true" focusable="false" />
        </button>
      )}
    </form>
  );
}

type ExploreEmptySearchProps = {
  query: string;
  category: CategoryFilter;
  favoritesOnly: boolean;
  favorites: string[];
  readingLevel: ReadingLevel;
  searchIndex: StorySearch | null;
  trailSignals: TrailSignals;
  onOpenArticle: (articleId: string, tapped: HTMLElement | null) => void;
  onSearchAll: () => void;
  onSurpriseMe: () => void;
};

/**
 * T-ARCH7: the empty search help, moved out of ExploreShelf with the same
 * copy, markup, data hooks and behavior.
 */
export function ExploreEmptySearch({
  query,
  category,
  favoritesOnly,
  favorites,
  readingLevel,
  searchIndex,
  trailSignals,
  onOpenArticle,
  onSearchAll,
  onSurpriseMe,
}: ExploreEmptySearchProps) {
  // T-FIX33: an empty search on a shelf or in My favorites says why and offers
  // a way back to All, but only when the same words do find stories there.
  const emptyHelp = useMemo(
    () =>
      emptySearchHelp({
        query,
        category,
        favoritesOnly,
        favorites,
        readingLevel,
        searchIndex,
      }),
    [query, category, favoritesOnly, favorites, readingLevel, searchIndex],
  );

  // Empty search suggestions stay available to a new kid too (T-FIX17), and
  // T-FIX33 keeps them on the shelf the kid is looking at.
  const tryPicks = useMemo(
    () => tryAgainStories(trailSignals, category, TRAIL_PICK_LIMIT),
    [trailSignals, category],
  );

  return (
    <div className="shelf__empty" data-shelf-empty>
      <RexMascot pose="magnifying" className="rex--empty" />
      <p data-shelf-empty-note>
        {favoritesOnly && !query && category === 'all'
          ? copy.explore.favoritesEmpty
          : emptyHelp?.kind === 'favorites'
            ? format(copy.explore.noFavoriteMatches, {
                query: query.trim(),
              })
            : emptyHelp?.kind === 'shelf'
              ? format(copy.explore.noShelfMatches, {
                  query: query.trim(),
                  shelf: copy.explore.categories[emptyHelp.category],
                })
              : copy.explore.noResults}
      </p>
      {emptyHelp && (
        <button
          type="button"
          className="wb-btn wb-btn--ghost shelf__empty-search-all"
          data-shelf-search-all
          onClick={onSearchAll}
        >
          <MagnifyingGlass
            weight="bold"
            aria-hidden="true"
            focusable="false"
          />
          <span>{copy.explore.searchAllStories}</span>
        </button>
      )}
      {tryPicks.length > 0 && (
        <div className="shelf__try" data-shelf-try>
          <ul className="shelf__try-list">
            {tryPicks.map(({ article }) => (
              <li key={article.id}>
                <button
                  type="button"
                  className="wb-btn wb-btn--ghost shelf__try-card"
                  data-shelf-try-card={article.id}
                  aria-haspopup="dialog"
                  onClick={(event) =>
                    onOpenArticle(article.id, event.currentTarget)
                  }
                >
                  <span className="shelf__try-media" aria-hidden="true">
                    <img
                      src={articlePhotoSrc(article)}
                      alt=""
                      width="800"
                      height="533"
                      loading="lazy"
                      decoding="async"
                      style={photoFocusStyle(article)}
                    />
                  </span>
                  <span className="shelf__try-body">
                    <span className="shelf__try-badge">
                      {copy.explore.categories[article.category]}
                    </span>
                    <span className="shelf__try-title">{article.title}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        className="wb-btn wb-btn--ghost shelf__empty-surprise"
        data-shelf-empty-surprise
        onClick={onSurpriseMe}
      >
        <Shuffle weight="duotone" aria-hidden="true" focusable="false" />
        <span>{copy.explore.surpriseMe}</span>
      </button>
    </div>
  );
}
