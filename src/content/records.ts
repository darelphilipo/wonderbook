/**
 * Top 10 data loader (T8a).
 *
 * `records.json` ships 5 to 9 hand-picked lists of 10 records. `scripts/validate-content.mjs`
 * checks the file at build time, and this loader checks it again before use so a
 * broken record or a record whose story no longer exists is skipped instead of
 * crashing the tab. Story text stays in the pack files; only these small rows
 * live in the main bundle.
 */
import recordsData from './records.json' with { type: 'json' };
import starterPack from '../../public/packs/starter/index.json' with { type: 'json' };

/** One record row: rank is its place in `Top10List.records` (rank 1 first). */
export type Top10Record = {
  /** Story id used for the card photo and to open the full story. */
  story: string;
  /** Card title (kid-simple, stays in the data file like story text). */
  what: string;
  /** Big number text under the card title. */
  value: string;
  /** Numeric size used only to check the biggest-to-smallest order. */
  amount: number;
  /** Proof text for the validator, never shown to kids. */
  from: string;
  /** Another photo of the same story that fits this record better. */
  photo?: string;
};

/** One Top 10 list, in rank order with rank 1 first. */
export type Top10List = {
  id: string;
  title: string;
  records: Top10Record[];
};

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const STARTER_STORY_IDS = new Set(
  (starterPack.articles as { id?: unknown }[])
    .map((article) => article?.id)
    .filter((id): id is string => typeof id === 'string'),
);

function isCleanText(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    !value.includes('\u2014')
  );
}

function toTop10Record(
  raw: unknown,
  existingStoryIds: ReadonlySet<string>,
): Top10Record | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const { story, what, value, amount, from, photo } = record;
  if (typeof story !== 'string' || !ID_RE.test(story)) return null;
  if (!existingStoryIds.has(story)) return null;
  if (!isCleanText(what) || !isCleanText(value) || !isCleanText(from)) {
    return null;
  }
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
  return {
    story,
    what: what.trim(),
    value: value.trim(),
    amount,
    from,
    // Only a photo of the same story, so its credit is already listed.
    ...(typeof photo === 'string' &&
    ID_RE.test(photo) &&
    photo.startsWith(`${story}-`)
      ? { photo }
      : {}),
  };
}

function toTop10List(
  raw: unknown,
  existingStoryIds: ReadonlySet<string>,
): Top10List | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const list = raw as Record<string, unknown>;
  const { id, title, records } = list;
  if (typeof id !== 'string' || !ID_RE.test(id)) return null;
  if (!isCleanText(title) || !Array.isArray(records)) return null;

  const seenStories = new Set<string>();
  const cleanRecords: Top10Record[] = [];
  for (const rawRecord of records) {
    const record = toTop10Record(rawRecord, existingStoryIds);
    if (!record || seenStories.has(record.story)) continue;
    seenStories.add(record.story);
    cleanRecords.push(record);
  }
  if (cleanRecords.length === 0) return null;
  return { id, title: title.trim(), records: cleanRecords };
}

/**
 * Checks raw Top 10 data and keeps only good lists and records whose story
 * exists. Broken rows are skipped without throwing.
 */
export function parseTop10Lists(
  raw: unknown,
  existingStoryIds: Iterable<string>,
): Top10List[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const lists = (raw as { lists?: unknown }).lists;
  if (!Array.isArray(lists)) return [];
  const knownIds = new Set(existingStoryIds);
  const seenListIds = new Set<string>();
  const result: Top10List[] = [];
  for (const rawList of lists) {
    const list = toTop10List(rawList, knownIds);
    if (!list || seenListIds.has(list.id)) continue;
    seenListIds.add(list.id);
    result.push(list);
  }
  return result;
}

/** Loads the bundled Top 10 lists, skipping broken records and missing stories. */
export function loadTop10Lists(
  existingStoryIds: Iterable<string> = STARTER_STORY_IDS,
): Top10List[] {
  return parseTop10Lists(recordsData, existingStoryIds);
}
