/**
 * T-PREP3a: the Explore list rules, moved out of ExploreShelf unchanged.
 * Loads the search index on first use, filters stories for the query, shelf
 * and favorites, finds one matching sentence for the first 10 text matches,
 * and tracks how many cards show before Show more.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  filterArticleMatches,
  type ExploreCategory,
} from '../content/explore';
import {
  isStoryTextOnlyMatch,
  matchingStorySentence,
  type SentenceMatch,
} from '../content/searchMatch';
import { loadStory } from '../content/storyLoader';
import { EXPLORE_PAGE_SIZE } from '../components/explorePlace';
import type { ReadingLevel } from '../storage/preferences';
import { useStorySearch } from './useStorySearch';

type UseExploreListOptions = {
  query: string;
  shelf: ExploreCategory | 'all';
  favoritesOnly: boolean;
  favorites: string[];
  readingLevel: ReadingLevel;
  /** Session count restored before the first render. */
  initialVisibleCount?: number;
};

export function useExploreList({
  query,
  shelf,
  favoritesOnly,
  favorites,
  readingLevel,
  initialVisibleCount = EXPLORE_PAGE_SIZE,
}: UseExploreListOptions) {
  const [searchWanted, setSearchWanted] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const filterKey = `${shelf}|${favoritesOnly}|${query.trim()}`;
  const [pageState, setPageState] = useState(() => ({
    key: `${shelf}|${favoritesOnly}|${query.trim()}`,
    count: Math.max(EXPLORE_PAGE_SIZE, initialVisibleCount),
  }));
  const visibleCount =
    pageState.key === filterKey ? pageState.count : EXPLORE_PAGE_SIZE;

  // A shelf picked earlier starts at 24 again when the kid comes back to it.
  useEffect(() => {
    setPageState((current) =>
      current.key === filterKey
        ? current
        : { key: filterKey, count: EXPLORE_PAGE_SIZE },
    );
  }, [filterKey]);

  // T-SCALE2b-3c: load the reading level's search index only once the kid
  // taps the search box or there is already text in it.
  const searchQueryOn = query.trim().length > 0;
  const { index: searchIndex, settled: searchSettled } = useStorySearch(
    readingLevel,
    searchWanted || searchQueryOn,
    searchAttempt,
  );

  const matchedResults = useMemo(
    () =>
      filterArticleMatches({
        query,
        category: shelf,
        favoritesOnly,
        favorites,
        readingLevel,
        searchIndex,
      }),
    [query, shelf, favoritesOnly, favorites, readingLevel, searchIndex],
  );
  const results = useMemo(
    () => matchedResults.map((item) => item.article),
    [matchedResults],
  );
  const shownResults = results.slice(0, visibleCount);
  const total = results.length;

  // T-FIX53: for the first 10 results that matched only in facts, word
  // meanings or story text, load the cached story file and show one matching
  // sentence on the card in place of the hook. Until it loads (or if no
  // sentence is found) the hook stays, so the card keeps its size.
  const matchCandidates = useMemo(
    () =>
      searchQueryOn
        ? matchedResults
            .filter((item) => isStoryTextOnlyMatch(item.matchedFields))
            .slice(0, 10)
            .map((item) => ({
              id: item.article.id,
              fields: item.matchedFields,
            }))
        : [],
    [matchedResults, searchQueryOn],
  );
  const matchKey = `${readingLevel}|${query.trim().toLowerCase()}|${matchCandidates
    .map((candidate) => candidate.id)
    .join(',')}`;
  const [matchState, setMatchState] = useState<{
    key: string;
    lines: Record<string, SentenceMatch>;
  }>({ key: '', lines: {} });

  useEffect(() => {
    if (matchCandidates.length === 0) {
      setMatchState((current) =>
        current.key === '' && Object.keys(current.lines).length === 0
          ? current
          : { key: '', lines: {} },
      );
      return;
    }
    let cancelled = false;
    const key = matchKey;
    Promise.all(
      matchCandidates.map(async ({ id, fields }) => {
        try {
          const story = await loadStory(id);
          return [
            id,
            matchingStorySentence(
              story,
              query,
              readingLevel,
              fields,
            ),
          ] as const;
        } catch {
          return [id, null] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      const lines: Record<string, SentenceMatch> = {};
      for (const [id, line] of entries) {
        if (line) lines[id] = line;
      }
      setMatchState({ key, lines });
    });
    return () => {
      cancelled = true;
    };
  }, [matchKey, matchCandidates, query, readingLevel]);

  const matchLines =
    matchState.key === matchKey ? matchState.lines : null;
  // T-FIX53: matching sentences are still loading for a search with text-only
  // matches, so the shelf waits before restoring a scroll spot.
  const matchLinesWaiting =
    searchQueryOn && matchCandidates.length > 0 && matchLines === null;
  // T-SCALE2b-3c: wait for the index instead of flashing "Nothing found" when
  // the quick match has no hits yet.
  const searchPending = searchQueryOn && !searchSettled && total === 0;

  const showMore = useCallback(() => {
    setPageState({
      key: filterKey,
      count: visibleCount + EXPLORE_PAGE_SIZE,
    });
  }, [filterKey, visibleCount]);

  const onSearchFocus = () => {
    setSearchWanted(true);
    if (searchSettled && !searchIndex) {
      setSearchAttempt((count) => count + 1);
    }
  };

  return {
    shownResults,
    total,
    matchLines,
    loading: searchPending,
    searchIndex,
    searchSettled,
    matchLinesWaiting,
    visibleCount,
    showMore,
    onSearchFocus,
  };
}
