import {
  articlePhotoAlt,
  articlePhotoFile,
  articlePhotoSrc,
  type StoryBody,
  type StoryIndexEntry,
} from '../content/explore';
import { FactCardForm } from './FactCardForm';

type StoryFactCardProps = {
  article: StoryIndexEntry;
  story: StoryBody;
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
  story,
  onClose,
  onSaved,
}: StoryFactCardProps) {
  return (
    <FactCardForm
      variant="story"
      open
      category={article.category}
      initialName={article.title}
      initialHabitat={story.habitat ?? ''}
      initialFact={story.facts[0] ?? ''}
      facts={story.facts}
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
