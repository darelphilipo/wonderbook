/**
 * T-PREP4b: the story Quick facts and Size It Up block, moved out of
 * ArticleReader without changing copy, markup or behavior.
 */
import { factsWithoutSizeRepeats } from '../content/articleText';
import type { StoryBody } from '../content/explore';
import { copy } from '../i18n';

export function StoryFacts({ story }: { story: StoryBody }) {
  const quickFacts = factsWithoutSizeRepeats(story);

  return (
    <div className="reader__facts" data-reader-facts>
      <p className="story__facts-label">{copy.explore.factsLabel}</p>
      <ul className="story__facts">
        {story.size_it_up?.trim() && (
          <li className="story__fact" data-reader-size-it-up>
            {story.size_it_up.trim()}
          </li>
        )}
        {quickFacts.map((fact) => (
          <li key={fact} className="story__fact">
            {fact}
          </li>
        ))}
      </ul>
    </div>
  );
}
