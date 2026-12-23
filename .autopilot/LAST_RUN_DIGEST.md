# WonderBook Last Run Digest — Run #321
- **Timestamp (UTC):** 2026-12-23T06:13:21.931Z
- **Outcome:** `checkpoint` | **Duration:** 1320s | **Exit:** 137
- **Timeout:** yes | **Rate Limited:** no | **Tokens:** 83 tokens
- **Review:** OFF | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M e2e/explore.spec.ts
 M e2e/levels.spec.ts
 M src/components/ExploreShelf.tsx
?? src/hooks/usePhoneLayout.ts
```

## OpenCode Signal / Error Tail
```
    Error: expect(locator).toBeHidden() failed
    Error: expect(locator).toBeVisible() failed
    Error: element(s) not found
[303/344] [tablet] › e2e/explore.spec.ts:10429:3 › My Trophies (T-PROG2) › header level refreshes when reading progress changes
[313/344] [tablet] › e2e/explore.spec.ts:11022:3 › Story loader › preloadStory starts the load and ignores failures
[317/344] [tablet] › e2e/explore.spec.ts:11243:3 › Story reader loads its own text › Back while the story file is loading closes the reader with no console error
[318/344] [tablet] › e2e/explore.spec.ts:11291:3 › Story reader loads its own text › a 404 story file shows the story error screen with Back, then the same story opens once the file works
 import { ErrorBoundary } from './ErrorBoundary';
- **Error screens:** `ErrorBoundary` wraps `App` and reader (`resetKey`, Back).
- **Reader (`ArticleReader` 574):** 3:2 hero ≤45vh; chunks; extras after part 2; size_it_up skips; flip/swap; reads; SizeControl/Extras/NextReads.
- **Read Stamp:** `Read` check keeps card color; sr-only `, read`.
- **Search:** index on first focus, 3+; 1-typo 4+ `fuzzyFields`; shelf starts; bold hits (first 10); restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; plain reasons; Surprise skips Discovery last; next reason open story.
- **Surprise Me:** shelf/favorites pool; unread unseen first; every 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears tab bar; retry; star on 3 + Rex; keeps step/picks.
- **Notebook:** autosave, 200/300 max; colors 6/390, 3/360+tablet; Saved note 6s; stamps by shelf (first eager, rest lazy).
- **Notebook parts:** `notebookCanvas.ts` (draw/fill/thumb), `NotebookTools.tsx` (rail), `NotebookSavedNotice.tsx`; state.
- **My saves:** dated cards, top-aligned, eager stamps, paper view; keeps canvas/card pages; full stop; linked delete warns.
- **Fill & Redraw:** `fillRegion` marks visited; one stroke draws on top, full replay only on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` -> *Hand to Kid*; math gate (30s) opens prefs/log/timer/credits/privacy/reset (drawings first).
- **Parents' panels:** `ReadingLogPanel`, `ScreenTimePanel`, `CreditsPanel`; credits cached by file.
- **Reading Log & Timer:** `forceTimeUp` only when over limit (first tap opens next day); `useReadingTime` re-reads day; Back-aware `TimeUp`.
- **Keep exploring:** 2 Back-aware cards; each hop adds a Back step (skips last); needs 1 cross-shelf link.
- **Days Old (`DaysOld.tsx`):** calendar math, 56px steppers (hold repeats, stops at edges/leave), birthday fact, Back-aware.
- **Progress & Trophies:** goal 10/all; 1-count; unearned opens place; earned static; confetti 48, ≤1.6s, reduced off.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100, 10 titles; `level.v1` v2 floor+card; `level:N` keys, sound once each; header; `LevelCard` first.
- **Content:** 69 texts; >=15/shelf; script/e2e counts read pack; shipped-ids append only; build: content+grounding, US spelling, syllable.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; cards/Picked/search/stamps use `articleThumbSrc`; reader/zoom full.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; e2e `FULL_STORIES`; no `articles.json` in `src/`.
- **More photos:** 0-2 `{file,alt,caption}`; bad items skipped; `--extra` picks views; strip after part 2; blue-whale/platypus 2; T. rex 1 old skeleton.
- **Dino models (`--model`):** 9 models, 3 skeletons kept; old `<id>-2.webp`; alt/focus set; open-jaw/glass out.
60 CONTEXT.md
6142 CONTEXT.md
> build · deepseek-v4.1-flash-free
```
