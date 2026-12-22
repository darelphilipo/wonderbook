/**
 * T-SCALE2b-3c: loads one reading level's prebuilt search index on first use.
 * Search can use the simple fallback match at once, `settled` turns true when
 * the index loaded or failed, and an index from another level is never
 * returned. A failed load leaves the fallback working and the next focus
 * (bumped `attempt`) tries again.
 */
import { useEffect, useState } from 'react';
import type { ReadingLevel } from '../storage/preferences';
import { loadStorySearch, type StorySearch } from '../content/storySearch';

type SearchState = {
  level: ReadingLevel;
  index: StorySearch | null;
  settled: boolean;
};

export function useStorySearch(
  level: ReadingLevel,
  wanted: boolean,
  attempt = 0,
): { index: StorySearch | null; settled: boolean } {
  const [state, setState] = useState<SearchState>(() => ({
    level,
    index: null,
    settled: false,
  }));

  useEffect(() => {
    if (!wanted) return;
    let active = true;
    setState((current) =>
      current.level === level &&
      current.index === null &&
      !current.settled
        ? current
        : { level, index: null, settled: false },
    );
    loadStorySearch(level)
      .then((index) => {
        if (!active) return;
        setState({ level, index, settled: true });
      })
      .catch(() => {
        if (!active) return;
        setState({ level, index: null, settled: true });
      });
    return () => {
      active = false;
    };
  }, [level, wanted, attempt]);

  if (state.level !== level) {
    return { index: null, settled: false };
  }
  return { index: state.index, settled: state.settled };
}
