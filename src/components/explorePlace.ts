/**
 * T-FIX38b: keeps the kid's place on Explore across a tab switch or a story
 * visit. T-FIX49 also keeps the picked shelf, the My favorites switch and the
 * search words, so coming back lands on the same list. The state lives in
 * memory for the current app session only: a reload starts fresh at the top
 * on All, while switching tabs or closing a story lands back on the card the
 * kid was looking at.
 */
import type { CategoryFilter } from './ExploreSearch';

type StoryAnchor = {
  id: string;
  selector: string | null;
  top: number;
  element: HTMLElement | null;
};

/** T-SCALE7: how many story cards Explore shows before `Show more`. */
export const EXPLORE_PAGE_SIZE = 24;

export type ExploreFilters = {
  category: CategoryFilter;
  favoritesOnly: boolean;
  query: string;
  visibleCount: number;
};

const EMPTY_FILTERS: ExploreFilters = {
  category: 'all',
  favoritesOnly: false,
  query: '',
  visibleCount: EXPLORE_PAGE_SIZE,
};

let savedScrollY: number | null = null;
let storyAnchor: StoryAnchor | null = null;
let savedFilters: ExploreFilters = { ...EMPTY_FILTERS };

function anchorSelector(element: HTMLElement): string | null {
  const open = element.getAttribute('data-article-open');
  if (open) return `[data-article-open="${open}"]`;
  const trail = element.getAttribute('data-trail-open');
  if (trail) return `[data-trail-open="${trail}"]`;
  const tryCard = element.getAttribute('data-shelf-try-card');
  if (tryCard) return `[data-shelf-try-card="${tryCard}"]`;
  return null;
}

function findStoryCard(articleId: string): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>(
      `[data-article-open="${articleId}"]`,
    ) ??
    document.querySelector<HTMLElement>(`[data-trail-open="${articleId}"]`) ??
    document.querySelector<HTMLElement>(
      `[data-shelf-try-card="${articleId}"]`,
    )
  );
}

/** Remember the current shelf scroll before switching to another tab. */
export function rememberExploreScroll(): void {
  savedScrollY = window.scrollY;
}

/** Remember the picked shelf, My favorites switch, search words and count. */
export function rememberExploreFilters(
  filters: Partial<ExploreFilters>,
): void {
  savedFilters = { ...savedFilters, ...filters };
}

/** Start Explore from the last shelf, My favorites switch and search words. */
export function loadExploreFilters(): ExploreFilters {
  return { ...savedFilters };
}

/**
 * Remember the scroll position and which story card the kid tapped, so the
 * return can put that card back where it was even if Picked for you changed
 * height while the story was open.
 */
export function rememberStoryAnchor(
  articleId: string,
  tapped?: HTMLElement | null,
): void {
  savedScrollY = window.scrollY;
  const element = tapped ?? findStoryCard(articleId);
  if (!element) {
    storyAnchor = null;
    return;
  }
  storyAnchor = {
    id: articleId,
    selector: anchorSelector(element),
    top: element.getBoundingClientRect().top,
    element,
  };
}

/**
 * Put Explore back where the kid left it. When a card was recorded, nudge the
 * scroll so that card sits at the same height on screen; otherwise restore the
 * saved scroll position directly.
 */
export function restoreExploreScroll(): void {
  if (savedScrollY === null) return;
  const maxScroll = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
  const base = Math.min(Math.max(0, savedScrollY), maxScroll);
  window.scrollTo(0, base);
  let target = base;
  if (storyAnchor) {
    const card =
      storyAnchor.element && storyAnchor.element.isConnected
        ? storyAnchor.element
        : storyAnchor.selector
          ? document.querySelector<HTMLElement>(storyAnchor.selector)
          : findStoryCard(storyAnchor.id);
    if (card) {
      const shift = card.getBoundingClientRect().top - storyAnchor.top;
      if (Math.abs(shift) >= 0.5) {
        target = Math.min(Math.max(0, base + shift), maxScroll);
        window.scrollTo(0, target);
      }
    }
  }
  savedScrollY = target;
}

/** Drop the story anchor once the return to Explore has settled. */
export function clearStoryAnchor(): void {
  storyAnchor = null;
}

/** Forget everything after a local data reset. */
export function forgetExplorePlace(): void {
  savedScrollY = null;
  storyAnchor = null;
  savedFilters = { ...EMPTY_FILTERS };
}
