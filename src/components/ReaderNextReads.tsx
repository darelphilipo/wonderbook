/**
 * T-ARCH8: the Keep exploring next-read cards, moved out of ArticleReader
 * without changing copy, markup or behavior.
 */
import { type StoryIndexEntry } from '../content/explore';
import { loadTrailSignals, nextReadReasonText } from '../content/recommend';
import { copy } from '../i18n';
import { StoryCard } from './StoryCard';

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
      <h2
        className="reader__next-label"
        id="reader-next-label"
        data-reader-next-label
      >
        {copy.explore.keepExploring}
      </h2>
      <ul className="reader__next-list">
        {nextPicks.map(({ article: next, reasonText }) => (
          <StoryCard
            key={next.id}
            article={next}
            prefix="shelf-card"
            lineClassName="shelf-card__hook"
            line={reasonText}
            dataNames={{
              card: 'data-reader-next-card',
              open: 'data-reader-next-story',
              photo: 'data-reader-next-photo',
              line: { name: 'data-reader-next-reason', value: true },
            }}
            saved={false}
            read={false}
            hideFavorite
            eager
            onOpen={() => onOpenArticle(next.id)}
          />
        ))}
      </ul>
    </section>
  );
}
