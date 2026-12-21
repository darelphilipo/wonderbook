/**
 * T-SEARCH1b: ranked story search built on MiniSearch (MIT, bundled, no
 * network). The index is plain data with no React, so `filterArticles` in
 * `explore.ts` can keep one search entry point for the shelf, the reader and
 * the empty-search help.
 *
 * Fields and boosts follow the task: title 3, search words 2, tags and hook
 * 1.5, facts, glossary words and the reading-level body 1. A word start of 3
 * or more letters matches (`ant` never lands on `elephants`), and a word of 4
 * or more letters also forgives one small typo (fuzzy 0.2), so `pengin` finds
 * Emperor Penguin and `wale` still finds Blue Whale.
 */
import MiniSearch from 'minisearch';
import type { ExploreArticle } from './explore';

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

/** Every field MiniSearch reads, in the order the task ranks them. */
const SEARCH_FIELDS: (keyof StorySearchDoc)[] = [
  'title',
  'search_words',
  'tags',
  'hook',
  'facts',
  'glossary',
  'body',
];

const SEARCH_BOOST: Record<string, number> = {
  title: 3,
  search_words: 2,
  tags: 1.5,
  hook: 1.5,
  facts: 1,
  glossary: 1,
  body: 1,
};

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
 * a word only the Scholar text has. Called once when `explore.ts` loads.
 */
export function buildStorySearch(
  articles: ExploreArticle[],
  bodyFor: (article: ExploreArticle) => string,
): StorySearch {
  const index = new MiniSearch<StorySearchDoc>({
    idField: 'id',
    fields: SEARCH_FIELDS,
    storeFields: ['id'],
  });
  index.addAll(
    articles.map((article) => searchDoc(article, bodyFor(article))),
  );
  return index;
}

/**
 * Ranked story ids for a kid's words, best match first. Word starts count from
 * 3 letters; one-letter typos are forgiven on words of 4 or more letters
 * (fuzzy 0.2), so `pengin` finds Emperor Penguin.
 */
export function searchStoryIds(
  index: StorySearch,
  query: string,
): string[] {
  const needle = query.trim();
  if (!needle) return [];

  const results = index.search(needle, {
    boost: SEARCH_BOOST,
    prefix: (term: string) => term.length >= 3,
    fuzzy: (term: string) => (term.length >= 4 ? 0.2 : false),
    combineWith: 'AND',
  });
  return results.map((result) => String(result.id));
}
