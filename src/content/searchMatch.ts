/**
 * T-FIX53: plain helpers that turn a search hit into one short line from the
 * story with the matching word in bold. No React here, so the sentence picker
 * and word cutting can be tested alone.
 */
import type { ReadingLevel } from '../storage/preferences';
import type { StoryBody } from './explore';

/** One short sentence cut around the matching word. */
export type SentenceMatch = {
  before: string;
  match: string;
  after: string;
};

/** About 90 letters, cut at whole words. */
export const MATCH_SNIPPET_MAX = 90;

/** Fields that are story text, not a card title, hook, tag or search word. */
const STORY_TEXT_FIELDS = new Set(['facts', 'glossary', 'body']);

const QUERY_WORD_SPLIT = /[^a-z0-9]+/;
const SENTENCE_SPLIT = /(?<=[.!?])\s+/;
const TEXT_WORD = /[a-z0-9]+/gi;

/**
 * True when every matched field is facts, word meanings or story text, so the
 * card has no title, search word, tag or hook match to show already.
 */
export function isStoryTextOnlyMatch(fields: readonly string[]): boolean {
  return (
    fields.length > 0 &&
    fields.every((field) => STORY_TEXT_FIELDS.has(field))
  );
}

function queryWords(query: string): string[] {
  return [...new Set(query.toLowerCase().split(QUERY_WORD_SPLIT).filter(Boolean))];
}

function wordStartsQuery(word: string, token: string): boolean {
  return word === token || (token.length >= 3 && word.startsWith(token));
}

type WordMatch = { start: number; end: number; token: string };

function findWordMatches(sentence: string, tokens: string[]): WordMatch[] {
  const matches: WordMatch[] = [];
  for (const found of sentence.matchAll(TEXT_WORD)) {
    const word = found[0].toLowerCase();
    const token = tokens.find((candidate) =>
      wordStartsQuery(word, candidate),
    );
    if (token) {
      const start = found.index ?? 0;
      matches.push({ start, end: start + found[0].length, token });
    }
  }
  return matches;
}

/** True when a cut starts or ends in the middle of a word. */
function midWord(text: string, index: number): boolean {
  if (index <= 0 || index >= text.length) return false;
  return /\S/.test(text[index - 1]) && /\S/.test(text[index]);
}

/**
 * Finds the sentence with the most typed words (first one on a tie) and cuts
 * it at whole words to about `maxLength` letters, always keeping the matched
 * word whole so it can be shown in bold.
 */
export function sentenceWithMatch(
  text: string,
  query: string,
  maxLength: number = MATCH_SNIPPET_MAX,
): SentenceMatch | null {
  const tokens = queryWords(query);
  if (tokens.length === 0 || !text.trim()) return null;

  const sentences = text
    .replace(/\s+/g, ' ')
    .trim()
    .split(SENTENCE_SPLIT)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  let best: { sentence: string; matches: WordMatch[]; score: number } | null =
    null;
  for (const sentence of sentences) {
    const matches = findWordMatches(sentence, tokens);
    if (matches.length === 0) continue;
    const score = new Set(matches.map((match) => match.token)).size;
    if (!best || score > best.score) {
      best = { sentence, matches, score };
    }
  }
  if (!best) return null;

  const sentence = best.sentence;
  const word = best.matches[0];
  const limit = Math.max(word.end - word.start, maxLength);
  let start = 0;
  let end = sentence.length;

  if (sentence.length > limit) {
    const matchLength = word.end - word.start;
    const room = Math.max(0, limit - matchLength);
    start = Math.max(0, word.start - Math.floor(room / 2));
    end = Math.min(sentence.length, start + limit);
    if (end - start < limit) start = Math.max(0, end - limit);

    if (midWord(sentence, start)) {
      const nextSpace = sentence.indexOf(' ', start);
      if (nextSpace !== -1 && nextSpace < word.start) {
        start = nextSpace + 1;
      } else {
        const prevSpace = sentence.lastIndexOf(' ', start);
        start = prevSpace === -1 ? 0 : prevSpace + 1;
      }
    }
    if (midWord(sentence, end)) {
      const prevSpace = sentence.lastIndexOf(' ', end);
      if (prevSpace > word.end) {
        end = prevSpace;
      } else {
        const nextSpace = sentence.indexOf(' ', end);
        end = nextSpace === -1 ? sentence.length : nextSpace;
      }
    }
    while (start < word.start && /\s/.test(sentence[start])) start += 1;
    while (end > word.end && /\s/.test(sentence[end - 1])) end -= 1;
  }

  return {
    before: sentence.slice(start, word.start),
    match: sentence.slice(word.start, word.end),
    after: sentence.slice(word.end, end),
  };
}

/**
 * Reads the story text for the kid's level and returns one matching sentence.
 * Fields that matched are tried first, then the rest of the story text.
 */
export function matchingStorySentence(
  story: StoryBody,
  query: string,
  readingLevel: ReadingLevel,
  matchedFields: readonly string[] = [],
  maxLength: number = MATCH_SNIPPET_MAX,
): SentenceMatch | null {
  const bodyText =
    readingLevel === 'scholar' ? story.scholarBody : story.body;
  const glossary = story.glossary ?? [];
  const fieldTexts: Array<[string, string[]]> = [
    ['facts', story.facts],
    [
      'glossary',
      [
        ...glossary.map((entry) => entry.meaning),
        // T-FIX63: when the word itself matched, show it with its meaning.
        ...glossary.map((entry) => `${entry.word}: ${entry.meaning}`),
      ],
    ],
    ['body', [bodyText]],
  ];
  const ordered = matchedFields.length
    ? [
        ...fieldTexts.filter(([field]) => matchedFields.includes(field)),
        ...fieldTexts.filter(([field]) => !matchedFields.includes(field)),
      ]
    : fieldTexts;

  for (const [, texts] of ordered) {
    for (const text of texts) {
      const line = sentenceWithMatch(text, query, maxLength);
      if (line) return line;
    }
  }
  return null;
}
