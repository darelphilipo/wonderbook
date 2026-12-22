/**
 * T-SCALE2b-3b: loads one story's reading text for the open reader. It starts
 * from the cached body so a preloaded story shows with no gap, and pairs the
 * result with its story id so text from the last story never shows under a new
 * title. Answers that arrive after the id changed or the reader closed are
 * ignored. A failed load comes back as `error`; the loader forgets it, so
 * opening the story again retries.
 */
import { useEffect, useState } from 'react';
import type { StoryBody } from '../content/explore';
import { loadStory, peekStory } from '../content/storyLoader';

type StoryState = {
  id: string;
  story: StoryBody | null;
  error: unknown;
};

export function useStory(id: string): {
  story: StoryBody | null;
  error: unknown;
} {
  const [state, setState] = useState<StoryState>(() => ({
    id,
    story: peekStory(id) ?? null,
    error: null,
  }));

  useEffect(() => {
    const cached = peekStory(id);
    if (cached) {
      setState((current) =>
        current.id === id && current.story === cached
          ? current
          : { id, story: cached, error: null },
      );
      return;
    }

    setState((current) =>
      current.id === id && current.story === null && current.error === null
        ? current
        : { id, story: null, error: null },
    );

    let active = true;
    loadStory(id)
      .then((story) => {
        if (!active) return;
        setState({ id, story, error: null });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState({ id, story: null, error });
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (state.id !== id) {
    return { story: peekStory(id) ?? null, error: null };
  }
  return { story: state.story, error: state.error };
}
