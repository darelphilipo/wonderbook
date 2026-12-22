/**
 * T-ARCH8: the Keep exploring next-read cards, moved out of ArticleReader
 * without changing copy, markup or behavior.
 */
import { ArrowRight } from '@phosphor-icons/react';
import type { StoryIndexEntry } from '../content/explore';
import {
  explainStory,
  loadTrailSignals,
  trailReasonText,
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
    reasonText: trailReasonText(
      explainStory(next, trailSignals).reason,
      article.title,
    ),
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
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
