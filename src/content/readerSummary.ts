import { calculateProgress, loadProgressSnapshot } from './progress';

/** What the reader in use has done, for the cards that talk to a grown-up. */
export type ReaderSummary = {
  stories: number;
  drawings: number;
};

/** Null when the saved data cannot be read, so no card shows wrong numbers. */
export async function loadReaderSummary(): Promise<ReaderSummary | null> {
  try {
    const stats = calculateProgress(await loadProgressSnapshot());
    return { stories: stats.stories.total, drawings: stats.drawings };
  } catch {
    return null;
  }
}
