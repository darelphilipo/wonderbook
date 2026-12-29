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

/**
 * Add newly found badge cards first, then one level page for the highest
 * level last, even when a badge arrives while a level is still waiting.
 */
export function mergeCelebrations(
  current: Celebration[],
  pendingBadges: BadgeId[],
  pendingLevel: number | null,
): Celebration[] {
  const badges: Celebration[] = [];
  const have = new Set<string>();
  let level: number | null = null;
  for (const item of current) {
    if (item.kind === 'level') {
      level = level === null ? item.level : Math.max(level, item.level);
      continue;
    }
    const key = celebrationKey(item);
    if (have.has(key)) continue;
    have.add(key);
    badges.push(item);
  }
  for (const badgeId of pendingBadges) {
    const key = `badge:${badgeId}`;
    if (have.has(key)) continue;
    have.add(key);
    badges.push({ kind: 'badge', badgeId });
  }
  if (pendingLevel !== null) {
    level = level === null ? pendingLevel : Math.max(level, pendingLevel);
  }
  const next: Celebration[] =
    level === null ? badges : [...badges, { kind: 'level', level }];
  const unchanged =
    next.length === current.length &&
    next.every(
      (item, index) =>
        celebrationKey(item) === celebrationKey(current[index]) &&
        (item.kind !== 'level' ||
          (current[index].kind === 'level' &&
            item.level === current[index].level)),
    );
  return unchanged ? current : next;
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
