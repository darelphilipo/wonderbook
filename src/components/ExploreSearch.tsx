import type { RefObject } from 'react';
import { useMemo } from 'react';
import { MagnifyingGlass, X } from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import { articleThumbSrc, type ExploreCategory } from '../content/explore';
import {
  TRAIL_PICK_LIMIT,
  tryAgainStories,
  type TrailSignals,
} from '../content/recommend';
import { copy } from '../i18n';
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
  category: CategoryFilter;
  favoritesOnly: boolean;
  trailSignals: TrailSignals;
  onOpenArticle: (articleId: string, tapped: HTMLElement | null) => void;
};

/**
 * T-NEW10b: the calm empty state for a search or empty My favorites page.
 * Search no longer runs inside a shelf or My favorites, so there is no shelf
 * message or search-all escape. The search page shows its yellow Cannot pick?
 * card after these three picks.
 */
export function ExploreEmptySearch({
  category,
  favoritesOnly,
  trailSignals,
  onOpenArticle,
}: ExploreEmptySearchProps) {
  // Empty search suggestions stay available to a new kid too (T-FIX17).
  const tryPicks = useMemo(
    () => tryAgainStories(trailSignals, category, TRAIL_PICK_LIMIT),
    [trailSignals, category],
  );

  return (
    <div className="shelf__empty" data-shelf-empty>
      <RexMascot pose="magnifying" className="rex--empty" />
      <p data-shelf-empty-note>
        {favoritesOnly ? copy.explore.favoritesEmpty : copy.explore.noResults}
      </p>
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
                      src={articleThumbSrc(article)}
                      alt=""
                      width="400"
                      height="267"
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
    </div>
  );
}
