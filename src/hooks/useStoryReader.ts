import { useEffect, useRef, useState } from 'react';
import {
  STARTER_ARTICLES,
  loadFavorites,
  loadReadIds,
  loadScholarReadIds,
  markScholarRead,
  markStoryRead,
  saveFavorites,
  saveReadIds,
  saveScholarReadIds,
  type StoryIndexEntry,
} from '../content/explore';
import { hapticTap } from '../platform/haptics';
import { playSound } from '../platform/sound';

const STORY_BY_ID = new Map(
  STARTER_ARTICLES.map((article) => [article.id, article]),
);

type UseStoryReaderOptions = {
  readingBlocked: boolean;
  onReadingChange: (open: boolean) => void;
  onReadingBlocked: () => boolean;
  onProgressChange?: () => void;
  storyCloseRequest?: number;
};

/**
 * T-NEW22a: the one story trail shared by Sound Lab and Top 10. It keeps the
 * opened story path, favorites, read and scholar marks, and reports reading
 * time or the grown-up's time limit in the same way everywhere.
 */
export function useStoryReader({
  readingBlocked,
  onReadingChange,
  onReadingBlocked,
  onProgressChange,
  storyCloseRequest = 0,
}: UseStoryReaderOptions) {
  const [storyPath, setStoryPath] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [readIds, setReadIds] = useState<string[]>(loadReadIds);
  const openArticleId =
    storyPath.length > 0 ? storyPath[storyPath.length - 1] : null;
  const previousArticleId =
    storyPath.length > 1 ? storyPath[storyPath.length - 2] : null;

  useEffect(() => {
    const reading = openArticleId !== null;
    onReadingChange(reading);
    return () => {
      if (reading) onReadingChange(false);
    };
  }, [openArticleId, onReadingChange]);

  useEffect(() => {
    if (readingBlocked) {
      setStoryPath((current) => (current.length === 0 ? current : []));
    }
  }, [readingBlocked]);

  const showArticle = (
    id: string,
    asHop = false,
    beforeOpen?: () => void,
  ) => {
    if (readingBlocked && onReadingBlocked()) return;
    beforeOpen?.();
    playSound('story-open');
    void hapticTap();
    setStoryPath((current) => {
      if (!asHop || current.length === 0) return [id];
      if (current[current.length - 1] === id) return current;
      return [...current, id];
    });
  };

  const openNextArticle = (id: string) => showArticle(id, true);

  const stepBackArticle = () => {
    setStoryPath((current) =>
      current.length <= 1 ? [] : current.slice(0, -1),
    );
  };

  const handledCloseRequestRef = useRef(storyCloseRequest);
  useEffect(() => {
    if (storyCloseRequest === handledCloseRequestRef.current) return;
    handledCloseRequestRef.current = storyCloseRequest;
    setStoryPath((current) => (current.length === 0 ? current : []));
  }, [storyCloseRequest]);

  const markRead = (id: string) => {
    const current = loadReadIds();
    const next = markStoryRead(current, id);
    if (next.length === current.length) return;
    saveReadIds(next);
    setReadIds(next);
    onProgressChange?.();
  };

  const recordScholarRead = (id: string) => {
    const current = loadScholarReadIds();
    const next = markScholarRead(current, id);
    if (next.length === current.length) return;
    saveScholarReadIds(next);
    onProgressChange?.();
  };

  const toggleFavorite = (id: string) => {
    const wasSaved = favorites.includes(id);
    const next = wasSaved
      ? favorites.filter((savedId) => savedId !== id)
      : [...favorites, id];
    saveFavorites(next);
    setFavorites(next);
    playSound(wasSaved ? 'favorite-off' : 'favorite-on');
    void hapticTap();
  };

  const activeArticle: StoryIndexEntry | undefined = openArticleId
    ? STORY_BY_ID.get(openArticleId)
    : undefined;

  return {
    activeArticle,
    storyPath,
    favorites,
    readIds,
    openArticleId,
    previousArticleId,
    showArticle,
    openNextArticle,
    stepBackArticle,
    markRead,
    recordScholarRead,
    toggleFavorite,
  };
}
