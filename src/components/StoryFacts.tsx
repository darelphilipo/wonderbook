/**
 * T-PREP4b: the story Quick facts and Size It Up block, moved out of
 * ArticleReader without changing copy, markup or behavior.
 */
import { factsWithoutSizeRepeats } from '../content/articleText';
import type { StoryBody } from '../content/explore';
import { shelfColorStyle } from '../content/shelves';
import { copy } from '../i18n';

export function StoryFacts({
  story,
  category,
}: {
  story: StoryBody;
  category: string;
}) {
  const quickFacts = factsWithoutSizeRepeats(story);
  const sizeText = story.size_it_up?.trim();

  return (
    <div className="reader__facts" data-reader-facts>
      {sizeText && (
        <section
          className="reader__size-up"
          data-reader-size-it-up
          aria-label={copy.explore.sizeItUp}
          style={shelfColorStyle(category)}
        >
          <p className="reader__size-up-label">{copy.explore.sizeItUp}</p>
          <p className="reader__size-up-text">{sizeText}</p>
        </section>
      )}
      <p className="story__facts-label">{copy.explore.factsLabel}</p>
      <ul className="story__facts">
        {quickFacts.map((fact) => (
          <li key={fact} className="story__fact">
            {fact}
          </li>
        ))}
      </ul>
    </div>
  );
}
