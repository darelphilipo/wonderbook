import type { StoryIndexEntry } from '../content/explore';
import type { ReadingLevel } from '../storage/preferences';
import { ArticleReader, StoryHistoryStep } from './ArticleReader';
import { ErrorBoundary } from './ErrorBoundary';

type StoryReaderOverlayProps = {
  activeArticle: StoryIndexEntry | undefined;
  storyPath: string[];
  readingLevel: ReadingLevel;
  favorites: string[];
  readIds: string[];
  trailReason: string | null;
  previousArticleId: string | null;
  onToggleFavorite: (id: string) => void;
  onMarkRead: (id: string) => void;
  onMarkScholarRead: (id: string) => void;
  onOpenArticle: (id: string) => void;
  onStarEarned?: () => void;
  onProgressChange?: () => void;
  onBack: () => void;
  onGoHome?: () => void;
};

/**
 * T-NEW22a: one place that opens an article trail over Explore, Top 10 or
 * Sound Lab, so every screen gets the same reader, Back steps and error guard.
 */
export function StoryReaderOverlay({
  activeArticle,
  storyPath,
  readingLevel,
  favorites,
  readIds,
  trailReason,
  previousArticleId,
  onToggleFavorite,
  onMarkRead,
  onMarkScholarRead,
  onOpenArticle,
  onStarEarned,
  onProgressChange,
  onBack,
  onGoHome,
}: StoryReaderOverlayProps) {
  if (!activeArticle) return null;
  return (
    <>
      <ErrorBoundary resetKey={activeArticle.id} variant="story" onBack={onBack}>
        <ArticleReader
          article={activeArticle}
          readingLevel={readingLevel}
          isFavorite={favorites.includes(activeArticle.id)}
          isRead={readIds.includes(activeArticle.id)}
          trailReason={trailReason}
          previousArticleId={previousArticleId}
          onToggleFavorite={() => onToggleFavorite(activeArticle.id)}
          onMarkRead={onMarkRead}
          onMarkScholarRead={onMarkScholarRead}
          onOpenArticle={onOpenArticle}
          onStarEarned={onStarEarned}
          onProgressChange={onProgressChange}
          onClose={onBack}
          onGoHome={onGoHome}
        />
      </ErrorBoundary>
      {storyPath.slice(1).map((id, index) => (
        <StoryHistoryStep key={`${index}-${id}`} onBack={onBack} />
      ))}
    </>
  );
}
