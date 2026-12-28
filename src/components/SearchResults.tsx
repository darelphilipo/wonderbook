import { Check } from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import { articleThumbSrc, type StoryIndexEntry } from '../content/explore';
import type { SentenceMatch } from '../content/searchMatch';
import { shelfColorStyle } from '../content/shelves';
import { copy } from '../i18n';

type SearchResultsProps = {
  shownResults: StoryIndexEntry[];
  matchLines: Record<string, SentenceMatch> | null;
  readIds: string[];
  hasMoreResults: boolean;
  onOpen: (articleId: string, tapped: HTMLElement | null) => void;
  onShowMore: () => void;
};

/**
 * T-NEW10b: search results as tall rows. The photo sits on the left, the
 * title and shelf name on the right, and a matching sentence adds a third
 * line when the words were found inside the story. The whole row is one
 * button with no heart, and a read story keeps its Read mark.
 */
export function SearchResults({
  shownResults,
  matchLines,
  readIds,
  hasMoreResults,
  onOpen,
  onShowMore,
}: SearchResultsProps) {
  return (
    <>
      <ul className="search-results">
        {shownResults.map((article) => {
          const match = matchLines?.[article.id];
          const read = readIds.includes(article.id);
          return (
            <li
              key={article.id}
              className="search-row"
              style={shelfColorStyle(article.category)}
              data-article-card={article.id}
              data-category={article.category}
            >
              <button
                type="button"
                className="search-row__open"
                data-article-open={article.id}
                aria-haspopup="dialog"
                onClick={(event) => onOpen(article.id, event.currentTarget)}
              >
                <span className="search-row__media">
                  <img
                    className="search-row__photo"
                    data-article-photo={article.id}
                    src={articleThumbSrc(article)}
                    alt=""
                    width="400"
                    height="267"
                    loading="lazy"
                    decoding="async"
                    style={photoFocusStyle(article)}
                  />
                  {read && (
                    <span
                      className="shelf-read-stamp"
                      data-read-stamp={article.id}
                      aria-hidden="true"
                    >
                      <Check weight="bold" focusable="false" />
                      <span>{copy.explore.readStamp}</span>
                    </span>
                  )}
                </span>
                <span className="search-row__text">
                  <span className="search-row__title">{article.title}</span>
                  <span className="search-row__shelf">
                    {copy.explore.categories[article.category]}
                  </span>
                  {match && (
                    <span
                      className="search-row__match"
                      data-search-match={article.id}
                    >
                      {match.before}
                      <strong>{match.match}</strong>
                      {match.after}
                    </span>
                  )}
                </span>
                {read && (
                  <span className="sr-only">{copy.explore.readStampSpoken}</span>
                )}
              </button>
            </li>
          );
        })}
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
