import {
  articlePhotoAlt,
  articlePhotoFile,
  articlePhotoSrc,
  type ExploreArticle,
} from '../content/explore';
import { FactCardForm } from './FactCardForm';

type StoryFactCardProps = {
  article: ExploreArticle;
  onClose: () => void;
  onSaved: () => void;
};

/**
 * T9c-3a: `Make a fact card` at the end of a story opens the shared Fact Card
 * sheet already filled in from the story. Back closes this dialog one level
 * and returns to the story.
 */
export function StoryFactCard({
  article,
  onClose,
  onSaved,
}: StoryFactCardProps) {
  return (
    <FactCardForm
      variant="story"
      open
      category={article.category}
      initialName={article.title}
      initialHabitat={article.habitat ?? ''}
      initialFact={article.facts[0] ?? ''}
      facts={article.facts}
      photo={{
        src: articlePhotoSrc(article),
        alt: articlePhotoAlt(article),
        file: articlePhotoFile(article),
      }}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
