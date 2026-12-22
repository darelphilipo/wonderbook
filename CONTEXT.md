# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo (`#FFFDF7`).
- **Store:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + `Parents' Corner` lock; Kid Mode shows live tabs.
- **Monetization:** Free Starter + bundled Packs + Pass (Play Billing `>= 8.0`); buys/restores/reviews gated.
- **Copy & Media:** US kid English, zero em dashes in Kid Mode; media CC0/PD/CC BY/CC BY-SA; no NC/ND/AI.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); local Atkinson Hyperlegible + `@phosphor-icons/react`.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), sqlite `8.1.1` (lazy; 16 KB aligned), haptics `8.0.2`, app `8.1.2`.
- **Audio & Mascot:** `sound.ts` preloads 9 MP3 earcons (60ms throttle); 56px `.sound-toggle`; `RexMascot.tsx` `rex-pop`.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, backup off; `verify:android` checks.
- **Testing:** Playwright phone/tablet/wide; `reloadSettled`; saved-data fixture; smoke push; full+APK 5th; WCAG AA; `design-rules` taps/X, 360, labels.
- **Gates:** `verify:artifacts` `.so` 16 KB + APK/AAB; `audit:lighthouse` Perf/A11y ≥90, CLS <0.1; `madge` + `jscpd` <1%.
- **Budget:** `size-limit`: JS gzip <= 190 KB, CSS <= 21 KB; build rejects story body in JS.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** per-feature; `--text-*`; 56px; 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete }`; sets `data-text-size`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays still load.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1`: finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }`, 30s rest persists.
  - `notebook.v1`: migration flag; drawings in IndexedDB (600px, max 200); `cards.v1`: Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: 30-day log, explored days, screen limit/used, last Explore, today's.
- **Kid progress I/O (`src/storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON helpers.
- **Storage boundary (`src/storage/`):** `notebookDraft.ts`; `reset.ts` clears keys + awaits drawings; smoke guards APIs, sizes, no fetch.
- **Overlays & Back (`useOverlayHistory.ts`, `appExit.ts`, `Modal.tsx`):** one Back/layer; trap/Escape/inert; badge waits on `hasBlockingOverlay()`.
- **Bar Repaint (`useBarRepaint.ts`):** flips `data-repaint` on both bars after tab switch + visibility; 1% tint CSS; no remount.
- **Error screens:** `ErrorBoundary` wraps `App` and reader (`resetKey`, Back-aware).
- **Photo Lightbox:** Hero tap zooms + credit; one pointer path.
- **Explore (`shelves.ts`):** `App`, `DiscoveryHero`, `ExploreShelf`, `ExploreControls`, `ExploreSearch`, `WelcomeCard`, `ExploreTrail`.
- **Small phones (<360px):** hides app name, 56px icon-only Surprise me (aria-label); 6px header gap from 360px.
- **Reader (`ArticleReader` 543):** 3:2 hero ≤45vh; chunks; size_it_up skips; weird flip; swap; read counts; `ReaderSizeControl`/`Extras`/`NextReads`.
- **Read Stamp:** `Read` check keeps card color; sr-only `, read`.
- **Search:** index on first focus, 3+; 1-typo 4+ `fuzzyFields`; shelf starts; bold hits (first 10); restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; plain reasons; Surprise skips Discovery last; next reason: Goes well for open story.
- **Surprise Me:** shelf/favorites pool; unread unseen first; every 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears tab bar; retry; star on 3 + Rex; keeps step/picks on swap.
- **Notebook:** autosave, 200/300 max; colors 6/390, 3/360+tablet; Saved centered, note 6s; stamps by shelf (first eager, rest lazy).
- **Notebook parts:** `notebookCanvas.ts` (draw/fill/thumb), `NotebookTools.tsx` (rail), `NotebookSavedNotice.tsx`; `FieldNotebook` state.
- **My saves:** dated cards, top-aligned, eager stamps, paper view; keeps canvas/card pages; full stop; linked delete warns.
- **Fill & Redraw:** `fillRegion` marks visited; one stroke draws on top, full replay only on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` -> *Hand to Kid*; math gate (30s) opens prefs/log/timer/credits/privacy/reset (drawings first).
- **Parents' panels:** `ReadingLogPanel`, `ScreenTimePanel`, `CreditsPanel`; credits cached.
- **Reading Log & Timer:** `forceTimeUp` only when over limit (first tap opens next day); `useReadingTime` re-reads day; Back-aware `TimeUp`.
- **Keep exploring:** 2 Back-aware cards; each hop adds a Back step (skips last); needs 1 cross-shelf link.
- **Days Old (`DaysOld.tsx`):** calendar math, 56px steppers (hold repeats, stops at edges/leave), birthday fact, Back-aware.
- **Progress & Trophies:** goal 10/all; 1-count; unearned opens its place; earned static; confetti 48, ≤1.6s, reduced motion off.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100, 10 titles; `level.v1` v2 floor+card; header level; `LevelCard` tops Trophies (bar anim, reduced off).
- **Content:** 60 texts; rule >=15/shelf; script/e2e counts read pack data; shipped-ids append only; build: content+grounding, US spelling, syllable.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; cards/Picked/search/stamps use `articleThumbSrc`; reader/zoom full.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; e2e `FULL_STORIES`; no `articles.json` in `src/`.
- **More photos:** optional `more_photos` 0-2 `{file,alt,caption}` in story files (`<id>-2/3.webp`); validator checks names, files, credit, alt/caption; CONTENT_RULES section 8.
