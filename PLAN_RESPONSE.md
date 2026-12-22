# Human / Gemini Approved Plan (Issue #15)

T-SCALE2b-3 (Explore Uses the Index Only): approved plan, split into 4 steps

## How to use this plan
- Replace T-SCALE2b-3 in TASKS.md with T-SCALE2b-3a, 3b, 3c and 3d below, in this order, before T-SCALE2b-4. Do one per run. Start each task line with `(Plan approved in issue #15, skip the Complexity Gate)` and end it with `Full steps: PLAN_RESPONSE.md`.
- The Complexity Gate is already passed for 3a, 3b, 3c, 3d and T-SCALE2b-4, whatever the file count. Do not create another PLAN_REQUEST.md for them. Many of the edits are one-line type changes.
- Keep PLAN_RESPONSE.md until T-SCALE2b-4 is Done, then delete it.
- The app must work and all tests must pass after every step. The switch to `index.json` comes last (3d), when nothing needs the bundled text any more.
- No storage change, no native plugin, no network. Never skip or delete a test.

## Facts checked on main (4a08030)
- Main JS is 249.68 KB gzipped and the limit is 250 KB, so 3b and 3c would fail the build. In 3b set the main JS limit in `.size-limit.json` to 255 KB for now. T-SCALE2b-4 lowers it to 190 KB.
- A trial build with `index.json` in place of `articles.json` gave 180.92 KB gzipped.
- 4 tests in `e2e/explore.spec.ts` add test stories by rewriting `const STARTER_ARTICLES_BASE = [` inside explore.ts. Keep that exact line in explore.ts. Once the reader loads files, those stories also need a story file (see 3a).
- `tsc` covers `e2e/`, so it lists every test that still reads story text from `STARTER_ARTICLES`.

## T-SCALE2b-3a (Tests Stop Reading Bundled Text)
Files: `e2e/helpers.ts`, `e2e/explore.spec.ts`, `e2e/smoke.spec.ts`, `e2e/parents.spec.ts`. No change in `src/`.
1. In helpers.ts export `FULL_STORIES: ExploreArticle[]`: each `STARTER_ARTICLES` entry merged with `mapStoryBody(...)` of the same id from `public/packs/starter/articles.json`.
2. Every test that reads body, scholarBody, facts, quiz, glossary, habitat, mystery, size_it_up, weird_but_true or chunk_headings of a bundled story reads it from `FULL_STORIES`. Tests using `discovery.explorerBody` or `pick.facts` look the story up in `FULL_STORIES` by id.
3. Add `injectStories(page, stories)` to helpers.ts and use it in the 4 tests that rewrite explore.ts. It does the same rewrite as today and also answers `**/packs/starter/stories/<id>.json` for each test story, with `glossary` sent as `word_to_know` (the raw file name of that field).
Tests: the edited specs pass on phone and tablet.

## T-SCALE2b-3b (Reader Loads Its Own Text)
Files: new `src/hooks/useStory.ts`, `src/components/ArticleReader.tsx`, `src/components/StoryFactCard.tsx`, `src/components/PhotoLightbox.tsx` (type only), `src/components/ExploreShelf.tsx`, `src/content/articleText.ts` (types only), `src/content/explore.ts` (types only), `src/styles/reader.css`, `.size-limit.json`, `e2e/explore.spec.ts`. The app still bundles articles.json in this step.
1. `useStory(id)` returns `{ story, error }`. It starts from `peekStory(id)`, so a preloaded story shows with no gap. Store the id next to the result and return it only when it matches the current id, so text from the last story never shows under a new title. Ignore answers that arrive after the id changed or the reader closed.
2. `ArticleReader` takes `article: StoryIndexEntry` and gets the text from `useStory(article.id)`. If there is an `error`, throw it while rendering, so the existing story `ErrorBoundary` shows its screen with Back. The loader already forgets a failed load, so opening the story again retries.
3. Photo, shelf name, title, hook and reason show at once. While `story` is null show one plain parchment block (`data-reader-loading`, `aria-busy="true"`, min-height about 60vh, no spinner, no words) and hide everything below it: text, facts, Weird but true, Word to know, mystery, quiz, `I read it!`, fact card, Scholar offer and Keep exploring. A kid must not be able to mark a story read before its text is there.
4. `readerBody`, `quizForTier` and `factsWithoutSizeRepeats` take a `StoryBody`. Photo helpers, `photoFocusStyle`, `relatedStories` (its first argument) and `PhotoLightbox` take a `StoryIndexEntry`. `StoryFactCard` takes `article: StoryIndexEntry` and `story: StoryBody`.
5. Preload with `preloadStory`: the two Keep exploring stories once the open story is ready, and Today's Discovery (`discoveryId`) when ExploreShelf mounts.
Correction to the last plan: the reader has no saved scroll place (T-FIX38b is about the Explore page), so there is no scroll to restore in the reader.
Tests on phone and tablet:
- With the story file held back by `page.route`, photo and title show, `data-reader-loading` shows and `I read it!` does not. After release, text, facts and quiz show.
- Back while loading closes the reader with no console error.
- With a 404 story file the story error screen shows and Back returns to Explore. With the file working again, the same story opens.
- A Keep exploring hop shows the next story's own text, and Back steps back one story.

## T-SCALE2b-3c (Search Loads Its Index on First Use)
Files: new `src/hooks/useStorySearch.ts`, `src/content/explore.ts`, `src/content/storySearch.ts`, `src/components/ExploreShelf.tsx`, `e2e/explore.spec.ts`.
1. `useStorySearch(level, wanted)` calls `loadStorySearch(level)` when `wanted` is true and returns `{ index, settled }`. `settled` is true when the index loaded or failed. A level change loads the other index and never uses the old level's index. After a failure, the next focus tries again.
2. ExploreShelf sets `wanted` when the search box first gets focus, or when there is already text in it.
3. Add `searchIndex: StorySearch | null` to `ShelfFilter`; `filterArticles` and `emptySearchHelp` both use it. With null, use a simple match: every typed word starts a word in the title, hook, tags or search_words (same `prefixMinLength` from searchOptions.json). Shelf names still work as today.
4. While `settled` is false and the simple match finds nothing, do not show `Nothing found` or its suggestions, so a kid never sees it flash.
5. Remove `SEARCH_INDEXES` from explore.ts, so no index is built when the app starts. Keep `buildStorySearch`, because `scripts/test-build-search-index.mjs` compares against it.
Tests on phone and tablet:
- All existing search tests still pass (typo, Word to know, shelf names, empty help).
- No search file is requested before the search box is tapped.
- With the search file held back, `whale` finds Blue Whale at once, a word found only in story text shows no `Nothing found`, and after release that story appears.
- With a 404 search file, title search still works.

## T-SCALE2b-3d (Switch to index.json)
Files: `src/content/explore.ts`, `src/content/recommend.ts` (types only), `e2e/explore.spec.ts`.
1. explore.ts imports `index.json` instead of `articles.json`. `STARTER_ARTICLES` becomes `StoryIndexEntry[]`. Keep the `related_ids` to `related` and `<id>.webp` mapping, and the `const STARTER_ARTICLES_BASE = [` line.
2. Remove `explorerBody`, `scholarBody` and `facts` from `DiscoveryPick`; App.tsx does not use them. Move that part of the Discovery rotation test to `FULL_STORIES`.
3. In recommend.ts change `ExploreArticle` to `StoryIndexEntry`. Fix anything else `tsc` reports with the same one-word type change, never with `as` casts.
Tests: `npm run build`, `npm run typecheck`, then `e2e/explore.spec.ts` and `e2e/smoke.spec.ts` on phone and tablet.

## T-SCALE2b-4 (Size Check & Tidy, replaces the old text)
The fact card part is done in 3b. What is left:
1. Set the main JS limit in `.size-limit.json` to 190 KB.
2. Add a smoke check that no JS file loaded by the built app holds a known sentence from the blue-whale body. If smoke runs on the dev server, put this check in a small script after `vite build` instead.
3. Check that nothing in `src/` reads `articles.json`. Update CONTEXT.md in place and delete PLAN_RESPONSE.md.

## Out of scope
Story writing, saved data, badges, levels, and paging the card grid (T-SCALE7).
