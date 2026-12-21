const ARTICLES_CREDITS_URL = `${import.meta.env.BASE_URL}media/articles/attribution.json`;

let attributionPromise: Promise<unknown> | null = null;

/**
 * Loads the bundled local photo credit list once and shares the cached
 * request between Parents' Corner and the photo lightbox (T-ARCH3c). The raw
 * JSON is returned as-is so each caller can skip bad rows safely.
 */
export function loadAttribution(): Promise<unknown> {
  if (!attributionPromise) {
    attributionPromise = fetch(ARTICLES_CREDITS_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`Credits ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .catch((error: unknown) => {
        attributionPromise = null;
        throw error;
      });
  }
  return attributionPromise;
}
