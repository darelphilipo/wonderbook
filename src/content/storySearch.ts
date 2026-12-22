/**
 * T-SEARCH1b / T-SCALE2b-2: ranked story search built on MiniSearch (MIT,
 * bundled, no network). The index is plain data with no React, so
 * `filterArticles` in `explore.ts` can keep one search entry point for the
 * shelf, the reader and the empty-search help.
 *
 * Fields, boosts and match rules live in `searchOptions.json`, shared with
 * `scripts/build-search-index.mjs` so the prebuilt pack indexes and the
 * in-memory index always agree. Title 3, search words 2, tags and hook 1.5,
 * facts, glossary words and the reading-level body 1. A word start of 3 or
 * more letters matches (`ant` never lands on `elephants`). T-FIX46: one-letter
 * typos (fuzzy 0.2 on words of 4 or more letters) only look at `fuzzyFields`
 * (title, search words, tags), so `pengin` finds Emperor Penguin and `wale`
 * finds Blue Whale, while `whale` never lands on stories that only say
 * `whole` or `while` in the body.
 */
import MiniSearch from 'minisearch';
import type { Query, QueryCombination } from 'minisearch';
import type { ReadingLevel } from '../storage/preferences';
import type { ExploreArticle, StoryIndexEntry } from './explore';
import searchOptions from './searchOptions.json' with { type: 'json' };

/** One story as MiniSearch sees it. Long lists are joined into plain text. */
type StorySearchDoc = {
  id: string;
  title: string;
  search_words: string;
  tags: string;
  hook: string;
  facts: string;
  glossary: string;
  body: string;
};

export type StorySearch = MiniSearch<StorySearchDoc>;

/** MiniSearch constructor options shared with the index builder. */
const SEARCH_OPTIONS = {
  idField: searchOptions.idField,
  fields: [...searchOptions.fields],
  storeFields: [...searchOptions.storeFields],
};

const SEARCH_BOOST: Record<string, number> = searchOptions.boost;

const SEARCH_COMBINE_WITH = searchOptions.combineWith as
  | 'AND'
  | 'OR'
  | 'AND_NOT';

const FUZZY_FIELDS: readonly string[] = searchOptions.fuzzyFields;
const EXACT_FIELDS = searchOptions.fields.filter(
  (field) => !FUZZY_FIELDS.includes(field),
);

/** Same split MiniSearch uses for typed words, minus the lowercasing. */
const WORD_SPLIT = /[\n\r\p{Z}\p{P}]+/u;

const PREFIX_TERM = (term: string) =>
  term.length >= searchOptions.prefixMinLength;

const FUZZY_TERM = (term: string) =>
  term.length >= searchOptions.fuzzyMinLength
    ? searchOptions.fuzzyRatio
    : false;

function searchDoc(
  article: ExploreArticle,
  body: string,
): StorySearchDoc {
  const glossary = (article.glossary ?? [])
    .map((entry) => `${entry.word} ${entry.meaning}`)
    .join(' ');
  return {
    id: article.id,
    title: article.title,
    search_words: (article.search_words ?? []).join(' '),
    tags: (article.tags ?? []).join(' '),
    hook: article.hook,
    facts: article.facts.join(' '),
    glossary,
    body,
  };
}

/**
 * Builds one index for one reading level, so an Explorer search never reaches
 * a word only the Scholar text has. Kept for the build parity test; the app
 * loads the prebuilt index with `loadStorySearch`.
 */
export function buildStorySearch(
  articles: ExploreArticle[],
  bodyFor: (article: ExploreArticle) => string,
): StorySearch {
  const index = new MiniSearch<StorySearchDoc>(SEARCH_OPTIONS);
  index.addAll(
    articles.map((article) => searchDoc(article, bodyFor(article))),
  );
  return index;
}

/** Local search index file path for one reading level. */
function storySearchUrl(level: ReadingLevel): string {
  const base = import.meta.env?.BASE_URL ?? '/';
  return `${base}packs/starter/search-${level}.json`;
}

async function fetchStorySearch(level: ReadingLevel): Promise<StorySearch> {
  const response = await fetch(storySearchUrl(level));
  if (!response.ok) {
    throw new Error(
      `Search index "${level}" was not found (HTTP ${response.status}).`,
    );
  }
  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Search index "${level}" is not valid JSON.`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Search index "${level}" is not a JSON object.`);
  }
  const documentIds = (parsed as { documentIds?: unknown }).documentIds;
  if (
    !documentIds ||
    typeof documentIds !== 'object' ||
    Array.isArray(documentIds)
  ) {
    throw new Error(`Search index "${level}" has no document ids.`);
  }
  return MiniSearch.loadJSON<StorySearchDoc>(text, SEARCH_OPTIONS);
}

/** One pending or resolved search index per reading level. */
const SEARCH_PROMISES = new Map<ReadingLevel, Promise<StorySearch>>();

/**
 * T-SCALE2b-2: loads one reading level's prebuilt search index once and
 * caches the same promise per level. A failed load is removed so a later focus
 * or query can retry.
 */
export function loadStorySearch(level: ReadingLevel): Promise<StorySearch> {
  const pending = SEARCH_PROMISES.get(level);
  if (pending) return pending;
  const request = fetchStorySearch(level).catch((error: unknown) => {
    SEARCH_PROMISES.delete(level);
    throw error;
  });
  SEARCH_PROMISES.set(level, request);
  return request;
}

/** Splits text into lowercase word tokens for the quick fallback match. */
function wordTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * T-SCALE2b-3c: quick match used before the search index is ready or when it
 * could not load. Every typed word must match a word (or word start from
 * `prefixMinLength`) in the title, hook, tags or search words, so `whale`
 * finds Blue Whale at once and body-only words wait for the index.
 */
export function simpleStorySearchIds(
  articles: StoryIndexEntry[],
  query: string,
): string[] {
  const words = wordTokens(query);
  if (words.length === 0) return [];
  const prefixMinLength = searchOptions.prefixMinLength;
  return articles
    .filter((article) => {
      const tokens = wordTokens(
        [
          article.title,
          article.hook,
          ...(article.tags ?? []),
          ...(article.search_words ?? []),
        ].join(' '),
      );
      return words.every((word) =>
        tokens.some(
          (token) =>
            token === word ||
            (word.length >= prefixMinLength && token.startsWith(word)),
        ),
      );
    })
    .map((article) => article.id);
}

/**
 * T-FIX46: one typed word is an OR of an exact/prefix search on every field
 * and a search that also forgives one typo on `fuzzyFields` only. Words are
 * joined with AND so every typed word must match.
 */
function storySearchQuery(needle: string): Query | null {
  const words = needle.split(WORD_SPLIT).filter(Boolean);
  if (words.length === 0) return null;
  const wordQueries = words.map(
    (word): QueryCombination => ({
      combineWith: 'OR',
      queries: [
        {
          fields: [...FUZZY_FIELDS],
          queries: [word],
          prefix: PREFIX_TERM,
          fuzzy: FUZZY_TERM,
        },
        {
          fields: [...EXACT_FIELDS],
          queries: [word],
          prefix: PREFIX_TERM,
          fuzzy: false,
        },
      ],
    }),
  );
  return { combineWith: SEARCH_COMBINE_WITH, queries: wordQueries };
}

/**
 * Ranked story ids for a kid's words, best match first. Word starts count from
 * 3 letters on every field; one-letter typos are forgiven on words of 4 or
 * more letters (fuzzy 0.2) in title, search words and tags only, so `pengin`
 * finds Emperor Penguin and `whale` never matches `whole` or `while`.
 */
export function searchStoryIds(
  index: StorySearch,
  query: string,
): string[] {
  const needle = query.trim();
  if (!needle) return [];
  const searchQuery = storySearchQuery(needle);
  if (!searchQuery) return [];

  const results = index.search(searchQuery, { boost: SEARCH_BOOST });
  return results.map((result) => String(result.id));
}
