import type { ReactNode } from 'react';
import { ArrowRight, CheckCircle } from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import { articleThumbSrc, type StoryIndexEntry } from '../content/explore';
import { shelfColorStyle } from '../content/shelves';
import { copy } from '../i18n';
import { FavoriteButton } from './FavoriteButton';

export type StoryCardDataNames = {
  card: string;
  open: string;
  photo: string;
  favorite: string;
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
  saved: boolean;
  read: boolean;
  onOpen: (tapped: HTMLElement | null) => void;
  onToggleFavorite: () => void;
};

/**
 * T-PREP2: one story card shared by ExploreShelf and ExploreTrail. Every
 * class, data attribute, label and tab order matches the two old copies.
 */
export function StoryCard({
  article,
  prefix,
  lineClassName,
  line,
  dataNames,
  saved,
  read,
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
            alt=""
            width="400"
            height="267"
            loading="lazy"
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
              <CheckCircle weight="fill" focusable="false" />
              <span>{copy.explore.readStamp}</span>
            </span>
          )}
        </span>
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
        <span className={`${prefix}__more`} aria-hidden="true">
          {copy.explore.openStory}
          <ArrowRight weight="bold" focusable="false" />
        </span>
        {read && (
          <span className="sr-only">{copy.explore.readStampSpoken}</span>
        )}
      </button>

      <FavoriteButton
        articleId={article.id}
        title={article.title}
        saved={saved}
        dataName={dataNames.favorite}
        onToggle={onToggleFavorite}
      />
    </li>
  );
}
