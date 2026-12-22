# Human / Gemini Approved Plan (Issue #14)

T-SCALE2b (Load Story Text When Opened): approved plan

## What is true today (checked on main 8cfdf32)
- `src/content/explore.ts` line 25 imports the full `public/packs/starter/articles.json` (311 KB, 78.6 KB gzipped) into the main JS. `scripts/build-story-files.mjs` already writes `index.json` (7.4 KB gzipped) and `stories/<id>.json` before `vite build`.
- The heavy fields (body, scholarBody, facts, quiz, at_a_glance, glossary, mystery, size_it_up, weird_but_true, guess, chunk_headings, habitat) are read only by `ArticleReader.tsx`, `QuickQuiz.tsx`, `StoryFactCard.tsx` / `FactCardForm.tsx`, `src/content/articleText.ts`, `readerBody` / `quizForTier` in explore.ts, and the search index in `storySearch.ts`.
- Everything else (cards, Picked for you, Surprise Me, Keep exploring, badges, stamps, credits, Today's Discovery hero) needs only index fields. `DiscoveryPick` carries `explorerBody`, `scholarBody` and `facts`, but App.tsx never reads them.
- Search today ranks on title, search_words, tags, hook, facts, glossary words and the reading-level body. Keep all of these fields so search results do not change.

## Rules for every sub-task
- Replace T-SCALE2b in TASKS.md with the four sub-tasks below, in this order. This plan approves them: do not run the Complexity Gate for them unless one truly needs more than 5 files, then split it instead.
- No storage or schema change, no new native plugin, no network: story files are local files inside the app, loaded with `fetch` from `${import.meta.env.BASE_URL}packs/starter/...` (same base as photos).
- All file reading goes through one cached loader in `src/content/` (AGENTS Where code lives). Never `fetch` inside a component.
- A missing or broken story file never crashes the app: the reader shows the existing story error screen (ErrorBoundary, Back-aware) with Back, and the rest of the app keeps working.
- No spinner a kid notices: the photo, title and hook show at once from the index; the body area keeps its space (a calm parchment block with a fixed min-height) until the text arrives.
- A late answer for an old story is ignored: when a kid hops stories fast, only the story on screen gets its text.
- Keep every existing test passing. Change a test only where it read story text synchronously; never skip or delete a test.

## T-SCALE2b-1 (Story Loader, No Visible Change)
Files: new `src/content/storyLoader.ts`, `src/content/explore.ts` (types only), `e2e/explore.spec.ts` (plain-function tests, as the repo does today).
1. In explore.ts split the type: `StoryIndexEntry` (id, category, tier, title, hook, photo, photoAlt, photoFocus, tags, related, search_words) and `StoryBody` (all other fields). Keep `ExploreArticle = StoryIndexEntry & StoryBody` for the reader.
2. `storyLoader.ts`: `loadStory(id): Promise<StoryBody>` keeps one promise per id in a Map (a second call reuses it), checks the JSON (body and scholarBody are non-empty strings, facts is an array, quiz items have choices and an answer) and rejects with a clear error when the file is missing or bad, removing the failed promise so a later tap can retry. Also `peekStory(id): StoryBody | undefined` (sync, cache only) and `preloadStory(id): void` (starts loading, swallows errors).
3. Map the raw story file the same way `mapStarterPackArticle` does today (word_to_know to glossary, quiz default `[]`), sharing one helper so there is one copy.
4. The app still imports articles.json in this sub-task, so nothing on screen changes.
Tests: loader caches (one fetch for two calls), rejects a bad file and then retries, peek returns the cached story, and the mapped body of `blue-whale` equals today's `STARTER_ARTICLES` entry.

## T-SCALE2b-2 (Search Index File)
Files: new `scripts/build-search-index.mjs`, `package.json` (build line), `src/content/storySearch.ts`, `scripts/validate-content.mjs`, a new `scripts/test-build-search-index.mjs`.
1. Export the MiniSearch options (fields, boosts, prefix and fuzzy rules) from one place and use them in both the app and the build script, so the two can never differ.
2. The build script writes `public/packs/starter/search-explorer.json` and `search-scholar.json` with `MiniSearch.toJSON()` from articles.json, after `build-story-files.mjs` and before `vite build`. Generated files are never edited by hand.
3. `storySearch.ts` gets `loadStorySearch(level): Promise<StorySearch>` (cached per level, `MiniSearch.loadJSON` with the shared options) and keeps `searchStoryIds` as it is.
4. `validate-content.mjs` fails when a search file is missing or its ids differ from index.json.
Tests: the loaded index returns the same ids as today's in-memory index for 6 queries (a title word, a Word to know, a tag, a fact word, a one-typo word, a Scholar-only word on each level).

## T-SCALE2b-3 (Explore Uses the Index Only)
Files: `src/content/explore.ts`, `src/components/ExploreShelf.tsx`, `src/components/ArticleReader.tsx`, `src/App.tsx`, `e2e/explore.spec.ts`.
1. explore.ts imports `index.json` instead of articles.json. `STARTER_ARTICLES` becomes `StoryIndexEntry[]`. Drop the unused body and facts fields from `DiscoveryPick`. `readerBody` and `quizForTier` take a `StoryBody`.
2. Search: `filterArticles` uses the loaded index for the current level. ExploreShelf calls `loadStorySearch(level)` when the search box gets focus (and when a query is already set on mount). Until it is ready, results match title, hook, tags and search_words with the same word-start rule, then re-rank when the index arrives. Typing never waits.
3. Opening a story: ExploreShelf calls `loadStory(id)` on the card tap and opens the reader at once with the index entry. ArticleReader takes `story: StoryBody | null`: photo, title, hook and shelf badge show now; body, chunk headings, Weird but true, mystery, Size it up, Word to know, quiz and the fact card button appear when the story is ready. Restore saved scroll (T-FIX38b) after the body renders, not before.
4. Preload: when a reader opens, `preloadStory` its two Keep exploring stories; when Explore shows, preload Today's Discovery.
5. Reading level switch uses the same loaded story (both bodies live in one file).
Tests on phone and tablet: open 3 stories from different shelves and see body, quiz and facts; Keep exploring hop shows the next story's text and Back steps back one level; search finds a story by a Word to know and by a fact word on both levels; with `page.route` delaying `stories/*.json` by 400 ms the photo and title show first, the body shows after, and Back during the delay closes the reader without errors; with a story file answering 404 the reader shows the error screen and Back returns to Explore.

## T-SCALE2b-4 (Fact Card, Size Check & Tidy)
Files: `src/components/StoryFactCard.tsx` (FactCardForm.tsx already takes facts as a prop and needs no change), `src/content/articleText.ts`, `.size-limit.json`, `e2e/smoke.spec.ts`, `CONTEXT.md`.
1. The story fact card reads facts, at_a_glance and habitat from the loaded `StoryBody` passed down from the reader, never from the index.
2. Lower the JS size-limit budget by 60 KB gzipped (the story text leaves the main bundle; the measured drop should be about 70 KB). Add a smoke check that the main JS does not contain a known body sentence from `blue-whale`.
3. Remove any leftover code that reads articles.json in `src/`. Update CONTEXT.md (story files, loader, search index files) in place.
Tests: make a fact card from an open story on phone and tablet; `npm run build` passes with the lower budget; smoke passes.

## Out of scope
- No change to how stories are written, validated or grounded (articles.json stays the one file agents edit).
- No change to saved data, badges, levels or the reading log.
- No virtual scrolling or paging of the card grid (that is T-SCALE7).
