import { ArrowRight, CheckCircle, Heart } from '@phosphor-icons/react';
import { photoFocusStyle } from '../content/articleText';
import { articleThumbSrc } from '../content/explore';
import { trailReasonText, type TrailPick } from '../content/recommend';
import { shelfColorStyle } from '../content/shelves';
import { useScrollFade } from '../hooks/useScrollFade';
import { copy, format } from '../i18n';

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
      <p className="shelf-trail__label" id="shelf-trail-label">
        {copy.explore.pickedForYou}
      </p>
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
          const saved = favorites.includes(article.id);

          return (
            <li
              key={article.id}
              className="shelf-trail-card"
              style={shelfColorStyle(article.category)}
              data-trail-card={article.id}
              data-category={article.category}
            >
              <button
                type="button"
                className="shelf-trail-card__open"
                data-trail-open={article.id}
                aria-haspopup="dialog"
                onClick={(event) =>
                  onOpen(article.id, reasonText, event.currentTarget)
                }
              >
                <span className="shelf-trail-card__media">
                  <img
                    className="shelf-trail-card__photo"
                    src={articleThumbSrc(article)}
                    alt=""
                    width="400"
                    height="267"
                    loading="lazy"
                    decoding="async"
                    style={photoFocusStyle(article)}
                    data-trail-photo={article.id}
                  />
                  {readIds.includes(article.id) && (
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
                <span className="shelf-trail-card__badge">
                  {copy.explore.categories[article.category]}
                </span>
                <span className="shelf-trail-card__title">
                  {article.title}
                </span>
                <span className="shelf-trail-card__reason" data-trail-reason>
                  {reasonText}
                </span>
                <span className="shelf-trail-card__more" aria-hidden="true">
                  {copy.explore.openStory}
                  <ArrowRight weight="bold" focusable="false" />
                </span>
                {readIds.includes(article.id) && (
                  <span className="sr-only">
                    {copy.explore.readStampSpoken}
                  </span>
                )}
              </button>

              <button
                type="button"
                className="wb-btn wb-btn--ghost shelf-card__fav"
                data-trail-favorite={article.id}
                aria-pressed={saved}
                aria-label={
                  saved
                    ? format(copy.explore.removeFavorite, {
                        title: article.title,
                      })
                    : format(copy.explore.saveFavorite, {
                        title: article.title,
                      })
                }
                onClick={() => onToggleFavorite(article.id)}
              >
                <Heart
                  weight={saved ? 'fill' : 'duotone'}
                  aria-hidden="true"
                  focusable="false"
                />
              </button>
            </li>
          );
        })}
      </ul>
      </div>
    </section>
  );
}
