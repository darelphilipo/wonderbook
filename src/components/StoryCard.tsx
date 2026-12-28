import type { ReactNode } from 'react';
import { Check } from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import { articlePhotoSrc, articleThumbSrc, type StoryIndexEntry } from '../content/explore';
import { shelfColorStyle } from '../content/shelves';
import { copy } from '../i18n';
import { FavoriteButton } from './FavoriteButton';

export type StoryCardDataNames = {
  card: string;
  open: string;
  photo: string;
  favorite?: string;
  /** Optional data attribute on the line under the title. */
  line?: { name: string; value: string | boolean };
};

type StoryCardProps = {
  article: StoryIndexEntry;
  /** Class prefix, e.g. `shelf-card` or `shelf-trail-card`. */
  prefix: string;
  /** Class of the line under the title (`__hook` or `__reason`). */
  lineClassName: string;
  line: ReactNode;
  dataNames: StoryCardDataNames;
  saved?: boolean;
  read?: boolean;
  /** T-NEW14c: some cards only open a story and leave the heart out. */
  hideFavorite?: boolean;
  /** Load the photo right away in small galleries such as Keep exploring. */
  eager?: boolean;
  onOpen: (tapped: HTMLElement | null) => void;
  onToggleFavorite?: () => void;
};

/**
 * T-NEW5: one photo story card shared by ExploreShelf and ExploreTrail.
 * The real photo fills the card, the title and line sit in white on a dark
 * fade, the heart is a 56px white circle top right and a read story shows a
 * yellow Read mark top left. Every old class and data attribute stays.
 */
export function StoryCard({
  article,
  prefix,
  lineClassName,
  line,
  dataNames,
  saved = false,
  read = false,
  hideFavorite = false,
  eager = false,
  onOpen,
  onToggleFavorite,
}: StoryCardProps) {
  return (
    <li
      className={prefix}
      style={shelfColorStyle(article.category)}
      {...{ [dataNames.card]: article.id }}
      data-category={article.category}
    >
      <button
        type="button"
        className={`${prefix}__open`}
        {...{ [dataNames.open]: article.id }}
        aria-haspopup="dialog"
        onClick={(event) => onOpen(event.currentTarget)}
      >
        <span className={`${prefix}__media`}>
          <img
            className={`${prefix}__photo`}
            src={articleThumbSrc(article)}
            srcSet={`${articleThumbSrc(article)} 400w, ${articlePhotoSrc(article)} 800w`}
            sizes="(min-width: 900px) 33vw, 100vw"
            alt=""
            width="400"
            height="267"
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            style={photoFocusStyle(article)}
            {...{ [dataNames.photo]: article.id }}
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
        <span className={`${prefix}__text`}>
          <span className={`${prefix}__badge`}>
            {copy.explore.categories[article.category]}
          </span>
          <span className={`${prefix}__title`}>{article.title}</span>
          <span
            className={lineClassName}
            {...(dataNames.line
              ? { [dataNames.line.name]: dataNames.line.value }
              : {})}
          >
            {line}
          </span>
        </span>
        {read && (
          <span className="sr-only">{copy.explore.readStampSpoken}</span>
        )}
      </button>

      {!hideFavorite && dataNames.favorite && onToggleFavorite && (
        <FavoriteButton
          articleId={article.id}
          title={article.title}
          saved={saved}
          dataName={dataNames.favorite}
          onToggle={onToggleFavorite}
        />
      )}
    </li>
  );
}
