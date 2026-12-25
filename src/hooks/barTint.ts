import { useSyncExternalStore } from 'react';

export type BarRepaint = 'a' | 'b';

/**
 * The invisible tint every fixed bar wears. It lives outside React state so a
 * redraw touches only the bars, never the whole app while a kid scrolls.
 */
let tint: BarRepaint = 'a';
const listeners = new Set<() => void>();

export function flipBarTint(): void {
  tint = tint === 'a' ? 'b' : 'a';
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Put the result on a bar as `data-repaint`. */
export function useBarTint(): BarRepaint {
  return useSyncExternalStore(subscribe, () => tint, () => tint);
}
