import { useSyncExternalStore } from 'react';

/** Same 900px breakpoint as the CSS tablet layout. */
const PHONE_LAYOUT_QUERY = '(max-width: 899px)';

function subscribePhoneLayout(onChange: () => void): () => void {
  const query = window.matchMedia(PHONE_LAYOUT_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function phoneLayoutSnapshot(): boolean {
  return window.matchMedia(PHONE_LAYOUT_QUERY).matches;
}

export function usePhoneLayout(): boolean {
  return useSyncExternalStore(
    subscribePhoneLayout,
    phoneLayoutSnapshot,
    () => true,
  );
}
