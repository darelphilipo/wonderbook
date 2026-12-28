import { trailReasonText, type TrailPick } from '../content/recommend';
import { useScrollFade } from '../hooks/useScrollFade';
import { copy } from '../i18n';
import { StoryCard } from './StoryCard';

type ExploreTrailProps = {
  isPhone: boolean;
  pickedForYou: TrailPick[];
  favorites: string[];
  readIds: string[];
  onOpen: (
    articleId: string,
    reasonText: string,
    tapped: HTMLElement | null,
  ) => void;
  onToggleFavorite: (articleId: string) => void;
};

/**
 * T-ARCH4: the "Picked for you" trail row, moved out of ExploreShelf so the
 * shelf component stays under 1000 lines. Same markup and behavior.
 */
export function ExploreTrail({
  isPhone,
  pickedForYou,
  favorites,
  readIds,
  onOpen,
  onToggleFavorite,
}: ExploreTrailProps) {
  // T-POLISH20b: same edge fade and hidden scroll bar as the shelf chip row.
  const { wrapRef, rowRef } = useScrollFade<HTMLUListElement>(isPhone, [
    pickedForYou,
    favorites,
    readIds,
  ]);

  return (
    <section
      className="shelf-trail"
      data-picked-for-you
      aria-labelledby="shelf-trail-label"
    >
      <h2
        className="shelf-tiles__title shelf-trail__label"
        id="shelf-trail-label"
      >
        {copy.explore.pickedForYou}
      </h2>
      <div
        className="shelf-scroll-wrap shelf-trail__wrap"
        ref={wrapRef}
        data-fade-left="false"
        data-fade-right="false"
      >
        <ul className="shelf-trail__list" ref={rowRef}>
        {pickedForYou.map((pick) => {
          const article = pick.article;
          const reasonText = trailReasonText(pick.reason);

          return (
            <StoryCard
              key={article.id}
              article={article}
              prefix="shelf-trail-card"
              lineClassName="shelf-trail-card__reason"
              line={reasonText}
              dataNames={{
                card: 'data-trail-card',
                open: 'data-trail-open',
                photo: 'data-trail-photo',
                favorite: 'data-trail-favorite',
                line: { name: 'data-trail-reason', value: true },
              }}
              saved={favorites.includes(article.id)}
              read={readIds.includes(article.id)}
              onOpen={(tapped) => onOpen(article.id, reasonText, tapped)}
              onToggleFavorite={() => onToggleFavorite(article.id)}
            />
          );
        })}
      </ul>
      </div>
    </section>
  );
}
