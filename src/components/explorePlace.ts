/**
 * T-FIX38b: keeps the kid's place on Explore across a tab switch or a story
 * visit. T-FIX49 also keeps the picked shelf, the My favorites switch and the
 * search words, so coming back lands on the same list. T-NEW7a adds the home
 * part and the shelf page as separate places, so Back returns to the home
 * part exactly where it was. The state lives in memory for the current app
 * session only: a reload starts fresh at the top on the home part, while
 * switching tabs or closing a story lands back on the card or page the kid
 * was looking at.
 */
import type { CategoryFilter } from './ExploreSearch';

type StoryAnchor = {
  id: string;
  selector: string | null;
  top: number;
  element: HTMLElement | null;
};

/** T-SCALE7: how many story cards a list shows before `Show more`. */
export const EXPLORE_PAGE_SIZE = 24;

export type ExploreView = 'home' | 'shelf' | 'search';

export type ExploreFilters = {
  view: ExploreView;
  category: CategoryFilter;
  favoritesOnly: boolean;
  /** T-NEW7c: the shelf page shows only this shelf's saved stories. */
  shelfFavoritesOnly: boolean;
  query: string;
  visibleCount: number;
};

type ExplorePlaceState = {
  scrollY: number | null;
  anchor: StoryAnchor | null;
  visibleCount: number;
};

const EMPTY_FILTERS: ExploreFilters = {
  view: 'home',
  category: 'all',
  favoritesOnly: false,
  shelfFavoritesOnly: false,
  query: '',
  visibleCount: EXPLORE_PAGE_SIZE,
};

function newPlace(): ExplorePlaceState {
  return {
    scrollY: null,
    anchor: null,
    visibleCount: EXPLORE_PAGE_SIZE,
  };
}

let homePlace: ExplorePlaceState = newPlace();
let shelfPlace: ExplorePlaceState = newPlace();
let searchPlace: ExplorePlaceState = newPlace();
let savedFilters: ExploreFilters = { ...EMPTY_FILTERS };
let activeView: ExploreView = 'home';

function placeFor(view: ExploreView): ExplorePlaceState {
  if (view === 'shelf') return shelfPlace;
  if (view === 'search') return searchPlace;
  return homePlace;
}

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

/** Remember the current scroll before switching to another tab or page. */
export function rememberExploreScroll(view: ExploreView = activeView): void {
  placeFor(view).scrollY = window.scrollY;
}

/** Remember the home or shelf page state, search words and card count. */
export function rememberExploreFilters(
  filters: Partial<ExploreFilters>,
): void {
  const nextView = filters.view ?? savedFilters.view;
  savedFilters = { ...savedFilters, ...filters };
  activeView = nextView;
  if (filters.visibleCount !== undefined) {
    placeFor(nextView).visibleCount = filters.visibleCount;
  }
}

/** Start Explore on the same page, shelf, search words and card count. */
export function loadExploreFilters(): ExploreFilters {
  return {
    ...savedFilters,
    visibleCount: placeFor(savedFilters.view).visibleCount,
  };
}

/** The saved Show more count for one view before its list mounts. */
export function loadExploreVisibleCount(view: ExploreView): number {
  return placeFor(view).visibleCount;
}

/**
 * Remember the scroll position and which story card the kid tapped, so the
 * return can put that card back where it was even if Picked for you changed
 * height while the story was open. Each view keeps its own place.
 */
export function rememberStoryAnchor(
  articleId: string,
  view: ExploreView,
  tapped?: HTMLElement | null,
): void {
  const place = placeFor(view);
  place.scrollY = window.scrollY;
  const element = tapped ?? findStoryCard(articleId);
  if (!element) {
    place.anchor = null;
    return;
  }
  place.anchor = {
    id: articleId,
    selector: anchorSelector(element),
    top: element.getBoundingClientRect().top,
    element,
  };
}

/**
 * Put one Explore view back where the kid left it. When a card was recorded,
 * nudge the scroll so that card sits at the same height on screen; otherwise
 * restore the saved scroll position directly.
 */
export function restoreExploreScroll(view: ExploreView = activeView): void {
  const place = placeFor(view);
  if (place.scrollY === null) return;
  const wanted = place.scrollY;
  const maxScroll = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
  const base = Math.min(Math.max(0, wanted), maxScroll);
  window.scrollTo(0, base);
  let target = base;
  if (place.anchor) {
    const storyAnchor = place.anchor;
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
  // If the page was briefly shorter while it mounted, keep the wanted scroll
  // so a later restore can still reach it once the full list has painted.
  if (maxScroll + 0.5 >= wanted || place.anchor) {
    place.scrollY = target;
  }
}

/** Drop the story anchor once the return to a list has settled. */
export function clearStoryAnchor(view: ExploreView = activeView): void {
  placeFor(view).anchor = null;
}

/** A newly opened shelf page starts at the top with 24 cards again. */
export function resetExploreShelfPage(): void {
  shelfPlace = newPlace();
}

/** A newly opened search page starts at the top with 24 cards again. */
export function resetExploreSearchPage(): void {
  searchPlace = newPlace();
}

/** Forget everything after a local data reset. */
export function forgetExplorePlace(): void {
  homePlace = newPlace();
  shelfPlace = newPlace();
  searchPlace = newPlace();
  savedFilters = { ...EMPTY_FILTERS };
  activeView = 'home';
}
