import manifest from '../../content/manifest.json' with { type: 'json' };

/** One manifest story's source article, shown in Parents' Corner credits. */
export type StoryTextCredit = {
  id: string;
  title: string;
  source: string;
};

type ManifestArticle = {
  id: string;
  title: string;
  en_wiki?: string | null;
  simple_wiki?: string | null;
};

/**
 * Story text credit rows for every article in `content/manifest.json` (T11d).
 * Uses the Simple English Wikipedia title, falling back to the English
 * Wikipedia title when a story has no Simple English article yet. Plain text
 * only: Kid Mode never sees this list, and it renders no links.
 */
export const STORY_TEXT_CREDITS: StoryTextCredit[] = (
  manifest as { starter_articles: ManifestArticle[] }
).starter_articles.map((article) => ({
  id: article.id,
  title: article.title,
  source: article.simple_wiki ?? article.en_wiki ?? article.title,
}));
