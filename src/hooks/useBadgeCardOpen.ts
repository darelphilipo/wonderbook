import { useSyncExternalStore } from 'react';

/**
 * Says whether a badge card is on screen, so a note in the same spot can wait
 * for it. `BadgeCelebration` is the only one that sets it.
 */
let cards = 0;
const listeners = new Set<() => void>();

/** Call when a badge card appears; call the result when it is gone. */
export function badgeCardShown(): () => void {
  cards += 1;
  for (const listener of [...listeners]) listener();
  return () => {
    cards -= 1;
    for (const listener of [...listeners]) listener();
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useBadgeCardOpen(): boolean {
  return useSyncExternalStore(subscribe, () => cards > 0);
}
