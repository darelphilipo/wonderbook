/**
 * T-ARCH3b: plain text helpers shared by Explore cards and the story reader.
 * No React here, so they can be tested alone.
 */
import type { StoryBody, StoryIndexEntry } from './explore';

export function photoFocusStyle(
  article: Pick<StoryIndexEntry, 'photoFocus'>,
): { objectPosition: string } | undefined {
  return article.photoFocus
    ? { objectPosition: article.photoFocus }
    : undefined;
}

/** Digit numbers in plain text, commas ignored, so `2,430` matches `2430`. */
export function numberTokens(text: string): Set<string> {
  const tokens = new Set<string>();
  for (const match of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    tokens.add(Number(match[0].replace(/,/g, '')).toString());
  }
  return tokens;
}

export function normalizedWords(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * T-POLISH16a: Quick facts skips any bullet that repeats a number already
 * shown in the size_it_up row, or repeats the whole size_it_up sentence,
 * so neither block says the same thing twice.
 */
export function factsWithoutSizeRepeats(article: StoryBody): string[] {
  const sizeText = article.size_it_up ?? '';
  const sizeNumbers = numberTokens(sizeText);
  const sizePhrase = normalizedWords(sizeText);
  if (!sizePhrase) return article.facts;
  const kept = article.facts.filter((fact) => {
    const factPhrase = normalizedWords(fact);
    if (factPhrase && sizePhrase.includes(factPhrase)) return false;
    for (const number of numberTokens(fact)) {
      if (sizeNumbers.has(number)) return false;
    }
    return true;
  });
  return kept.length > 0 ? kept : article.facts;
}
