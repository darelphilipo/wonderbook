export const TAB_IDS = ['explore', 'sounds', 'top10', 'notebook'] as const;

export type TabId = (typeof TAB_IDS)[number];

/**
 * No Empty Rooms gate (T-LEARN2).
 *
 * A tab only shows in Kid Mode once it has real content. Flip a flag to `true`
 * in the same change that ships that tab's real UI (Sound Lab T7, Top 10 T8,
 * Field Notebook T9a) so kids never tap into a room that only says "on the way".
 */
export const TAB_READY: Record<TabId, boolean> = {
  explore: true,
  sounds: false,
  top10: false,
  notebook: true,
};

export function isTabReady(tabId: TabId): boolean {
  return TAB_READY[tabId];
}

/** Tabs the kid can actually open today, in shelf order. */
export const VISIBLE_TAB_IDS: TabId[] = TAB_IDS.filter(isTabReady);
