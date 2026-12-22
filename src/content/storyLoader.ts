/**
 * T-SCALE2b-1: local story text loader. The app keeps only the lightweight
 * index in the main bundle and reads each story file from
 * `public/packs/starter/stories/<id>.json` once. These are local files bundled
 * in the app, so everything stays offline. A missing or bad file rejects with
 * a clear error and leaves the pending map so a later tap can retry.
 */
import type {
  AtAGlanceEntry,
  GlossaryEntry,
  MorePhoto,
  QuizQuestion,
  StoryBody,
  StoryGuess,
} from './explore';

/** Raw story fields stored in `stories/<id>.json` (everything but the index). */
export type StoryBodySource = {
  habitat?: string;
  body: string;
  scholarBody: string;
  chunk_headings?: string[];
  size_it_up?: string;
  weird_but_true?: string;
  guess?: StoryGuess;
  at_a_glance?: AtAGlanceEntry[];
  more_photos?: MorePhoto[];
  facts: string[];
  word_to_know?: GlossaryEntry | GlossaryEntry[];
  mystery?: string;
  quiz?: QuizQuestion[];
};

/** One pending or resolved load per story id. Failed loads are removed. */
const STORY_PROMISES = new Map<string, Promise<StoryBody>>();

/** Stories whose text is ready, for the synchronous `peekStory` read. */
const STORY_CACHE = new Map<string, StoryBody>();

/**
 * Maps a raw story body to the app's `StoryBody` shape. Shared with
 * `explore.ts` so the synchronous seed and loaded story files stay in step.
 */
export function mapStoryBody(article: StoryBodySource): StoryBody {
  const word = article.word_to_know;
  const glossary = Array.isArray(word) ? word : word ? [word] : undefined;
  return {
    ...(article.habitat ? { habitat: article.habitat } : {}),
    body: article.body,
    scholarBody: article.scholarBody,
    ...(article.chunk_headings?.length
      ? { chunk_headings: article.chunk_headings }
      : {}),
    ...(article.size_it_up ? { size_it_up: article.size_it_up } : {}),
    ...(article.weird_but_true
      ? { weird_but_true: article.weird_but_true }
      : {}),
    ...(article.guess ? { guess: article.guess } : {}),
    ...(article.at_a_glance ? { at_a_glance: article.at_a_glance } : {}),
    ...(article.more_photos?.length
      ? { more_photos: article.more_photos }
      : {}),
    facts: article.facts,
    ...(glossary?.length ? { glossary } : {}),
    ...(article.mystery ? { mystery: article.mystery } : {}),
    quiz: article.quiz ?? [],
  };
}

/** Local story file path, using the same asset base as story photos. */
function storyUrl(id: string): string {
  const base = import.meta.env?.BASE_URL ?? '/';
  return `${base}packs/starter/stories/${encodeURIComponent(id)}.json`;
}

function validateStory(id: string, value: unknown): StoryBodySource {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Story "${id}" is not a JSON object.`);
  }
  const raw = value as Record<string, unknown>;
  if (typeof raw.body !== 'string' || !raw.body.trim()) {
    throw new Error(`Story "${id}" is missing its Explorer text.`);
  }
  if (typeof raw.scholarBody !== 'string' || !raw.scholarBody.trim()) {
    throw new Error(`Story "${id}" is missing its Scholar text.`);
  }
  if (!Array.isArray(raw.facts)) {
    throw new Error(`Story "${id}" is missing its facts list.`);
  }
  if (raw.more_photos !== undefined) {
    if (!Array.isArray(raw.more_photos)) {
      throw new Error(`Story "${id}" has a bad more_photos list.`);
    }
    for (const item of raw.more_photos) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error(`Story "${id}" has a bad more_photos item.`);
      }
      const photo = item as Partial<MorePhoto>;
      if (
        typeof photo.file !== 'string' ||
        typeof photo.alt !== 'string' ||
        typeof photo.caption !== 'string'
      ) {
        throw new Error(
          `Story "${id}" has a more_photos item missing file, alt or caption.`,
        );
      }
    }
  }
  if (raw.quiz !== undefined) {
    if (!Array.isArray(raw.quiz)) {
      throw new Error(`Story "${id}" has a bad quiz list.`);
    }
    for (const item of raw.quiz) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error(`Story "${id}" has a bad quiz question.`);
      }
      const quiz = item as Partial<QuizQuestion>;
      if (
        !Array.isArray(quiz.choices) ||
        quiz.choices.length === 0 ||
        typeof quiz.answer !== 'number' ||
        !Number.isInteger(quiz.answer) ||
        quiz.answer < 0 ||
        quiz.answer >= quiz.choices.length
      ) {
        throw new Error(
          `Story "${id}" has a quiz question without valid choices and an answer.`,
        );
      }
    }
  }
  return raw as unknown as StoryBodySource;
}

async function fetchStory(id: string): Promise<StoryBody> {
  const response = await fetch(storyUrl(id));
  if (!response.ok) {
    throw new Error(`Story "${id}" was not found (HTTP ${response.status}).`);
  }
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    throw new Error(`Story "${id}" is not valid JSON.`);
  }
  return mapStoryBody(validateStory(id, value));
}

/** Loads one story body once and reuses the same promise per id. */
export function loadStory(id: string): Promise<StoryBody> {
  const pending = STORY_PROMISES.get(id);
  if (pending) return pending;
  const request = fetchStory(id)
    .then((body) => {
      STORY_CACHE.set(id, body);
      return body;
    })
    .catch((error: unknown) => {
      STORY_PROMISES.delete(id);
      throw error;
    });
  STORY_PROMISES.set(id, request);
  return request;
}

/** Returns a story body that is already loaded, without starting a fetch. */
export function peekStory(id: string): StoryBody | undefined {
  return STORY_CACHE.get(id);
}

/** Starts loading a story ahead of time; errors are swallowed. */
export function preloadStory(id: string): void {
  void loadStory(id).catch(() => undefined);
}
