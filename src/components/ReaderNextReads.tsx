/**
 * T-ARCH8: the Keep exploring next-read cards, moved out of ArticleReader
 * without changing copy, markup or behavior.
 */
import { ArrowRight } from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import { articlePhotoSrc, articleThumbSrc, type StoryIndexEntry } from '../content/explore';
import {
  loadTrailSignals,
  nextReadReasonText,
} from '../content/recommend';
import { shelfColorStyle } from '../content/shelves';
import { copy } from '../i18n';

type ReaderNextReadsProps = {
  article: StoryIndexEntry;
  related: StoryIndexEntry[];
  onOpenArticle: (id: string) => void;
};

export function ReaderNextReads({
  article,
  related,
  onOpenArticle,
}: ReaderNextReadsProps) {
  const trailSignals = loadTrailSignals();
  const nextPicks = related.map((next) => ({
    article: next,
    reasonText: nextReadReasonText(article, next, trailSignals),
  }));
  if (nextPicks.length === 0) return null;

  return (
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
        {nextPicks.map(({ article: next, reasonText }) => (
          <li key={next.id}>
            <button
              type="button"
              className="reader__next-card"
              data-reader-next-story={next.id}
              onClick={() => onOpenArticle(next.id)}
            >
              {/* T-READER5: small story photo beside the title, like a shelf card. */}
              <span className="reader__next-media">
                <img
                  className="reader__next-photo"
                  src={articleThumbSrc(next)}
                  srcSet={`${articleThumbSrc(next)} 400w, ${articlePhotoSrc(next)} 800w`}
                  sizes="(min-width: 900px) 33vw, 100vw"
                  alt=""
                  width="400"
                  height="267"
                  decoding="async"
                  style={photoFocusStyle(next)}
                  data-reader-next-photo={next.id}
                />
              </span>
              <span className="reader__next-body">
                <span
                  className="reader__next-badge"
                  style={shelfColorStyle(next.category)}
                  data-category={next.category}
                >
                  {copy.explore.categories[next.category]}
                </span>
                <span className="reader__next-title">{next.title}</span>
                {next.hook.trim().endsWith('?') && (
                  <span className="reader__next-hook" data-reader-next-hook>
                    {next.hook.trim()}
                  </span>
                )}
                <span className="reader__next-reason" data-reader-next-reason>
                  {reasonText}
                </span>
                <span className="reader__next-more" data-reader-next-more>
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
        ))}
      </ul>
    </section>
  );
}
