/**
 * Pure queue rules for one-time badge and level-up celebration cards
 * (T-PROG3c / T-LEVEL1c). Kept free of React so the ordering and de-duping
 * rules can be tested alone.
 */
import type { BadgeId } from './progress';

export type Celebration =
  | { kind: 'badge'; badgeId: BadgeId }
  | { kind: 'level'; level: number };

export function celebrationKey(celebration: Celebration): string {
  return celebration.kind === 'level'
    ? `level:${celebration.level}`
    : `badge:${celebration.badgeId}`;
}

/** Add newly found badge cards, then one level card for the highest level. */
export function mergeCelebrations(
  current: Celebration[],
  pendingBadges: BadgeId[],
  pendingLevel: number | null,
): Celebration[] {
  let next = current;
  let changed = false;
  const have = new Set(next.map(celebrationKey));
  for (const badgeId of pendingBadges) {
    const key = `badge:${badgeId}`;
    if (have.has(key)) continue;
    have.add(key);
    if (!changed) next = [...next];
    next.push({ kind: 'badge', badgeId });
    changed = true;
  }
  if (pendingLevel) {
    const index = next.findIndex((item) => item.kind === 'level');
    if (index === -1) {
      if (!changed) next = [...next];
      next.push({ kind: 'level', level: pendingLevel });
      changed = true;
    } else {
      const item = next[index];
      if (item.kind === 'level' && item.level !== pendingLevel) {
        if (!changed) next = [...next];
        next[index] = {
          kind: 'level',
          level: Math.max(item.level, pendingLevel),
        };
        changed = true;
      }
    }
  }
  return changed ? next : current;
}

/** First Drawing and First Fact Card are the two cards allowed on the Notebook tab. */
const NOTEBOOK_CELEBRATIONS: ReadonlySet<BadgeId> = new Set([
  'first-drawing',
  'first-card',
]);

/** Which cards may show while the kid is on a given tab (T-FIX59). */
export function celebrationAllowedOnTab(
  celebration: Celebration,
  tab: string,
): boolean {
  if (tab !== 'notebook') return true;
  return (
    celebration.kind === 'badge' &&
    NOTEBOOK_CELEBRATIONS.has(celebration.badgeId)
  );
}

/**
 * Pick the next card that may show on the current tab. On the Notebook tab
 * First Drawing and First Fact Card still get their turn even when another
 * waiting card is first in the queue. No card shows while the kid is drawing.
 */
export function pickCelebration(
  queue: readonly Celebration[],
  context: { tab: string; drawing?: boolean },
): Celebration | undefined {
  if (context.drawing || queue.length === 0) return undefined;
  if (context.tab !== 'notebook') return queue[0];
  return queue.find((item) => celebrationAllowedOnTab(item, context.tab));
}

/** Remove the dismissed card and swap in any waiting card in one update. */
export function removeCelebration(
  current: Celebration[],
  key: string,
  pendingBadges: BadgeId[],
  pendingLevel: number | null,
): Celebration[] {
  const without = current.filter((item) => celebrationKey(item) !== key);
  return mergeCelebrations(without, pendingBadges, pendingLevel);
}
