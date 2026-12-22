# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo look (`#FFFDF7`).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + `Parents' Corner` lock; Kid Mode shows shipped tabs.
- **Monetization:** Free Starter + bundled Packs + Lifetime Pass (Play Billing `>= 8.0`); buys/restores/reviews gated.
- **Copy & Media:** US kid English, zero em dashes in Kid Mode; media CC0/PD/CC BY/CC BY-SA only; no NC/ND/AI.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); local Atkinson Hyperlegible + `@phosphor-icons/react`.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy; 16 KB aligned), haptics `8.0.2`, app `8.1.2`.
- **Audio & Mascot:** `sound.ts` preloads 9 MP3 earcons (60ms throttle); 56px `.sound-toggle`; `RexMascot.tsx` plays `rex-pop`.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, allowBackup=false; checked by `npm run verify:android`.
- **Testing:** Playwright phone/tablet/tablet-wide; `reloadSettled`; smoke each push; full+APK 5th; WCAG AA; `design-rules` X/taps.
- **Gates:** `verify:artifacts` `.so` 16 KB + APK/AAB; `audit:lighthouse` Perf/A11y ≥90, CLS <0.1; build runs `madge` + `jscpd` <1%.
- **Budget (T-PERF1):** `size-limit`: JS gzip <= 190 KB, CSS <= 21 KB; build rejects story body in JS.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** tokens/theme/shell/setup/explore/reader/notebook/trophies/parents; `--text-*`; 56px; 0s reduced motion; token check.
- **Storage Keys (guarded `localStorage`, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete }`; sets `data-text-size`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays still load.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1`: finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }`, 30s rest persists.
  - `wonderbook.notebook.v1`: migration flag; drawings in IndexedDB (600px, max 200); `wonderbook.cards.v1`: Fact Cards (max 300); full refuses, never trims.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: 30-day log, explored days, screen limit/used, last Explore, today's reads.
- **Kid progress I/O (`src/storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON helpers for explore, Trail, welcome, badges.
- **Storage boundary (`src/storage/`):** `notebookDraft.ts` drafts; `reset.ts` clears keys + awaits drawings; smoke guards APIs, sizes, no fetch.
- **Overlays & Back (`useOverlayHistory.ts`, `appExit.ts`, `Modal.tsx`):** one Back/layer; trap/Escape/inert; badge uses `hasBlockingOverlay()`.
- **Error screens:** `ErrorBoundary` wraps `App` and reader (`resetKey`, Back-aware).
- **Photo Lightbox:** Hero tap opens zoom + credit; one pointer path for double-tap/click.
- **Explore (`shelves.ts`):** `ExploreShelf` (661), `ExploreControls`, `ExploreSearch`, `WelcomeCard`, `ExploreTrail`, `ArticleReader`, `QuickQuiz`; phone first-screen card layout, edge fade.
- **Reader extras:** 3:2 hero ≤45vh; chunk headings; size_it_up skips repeats; weird flip; equal next cards; longer/shorter swap; longer read counts on I read it!.
- **Read Stamp:** green `Read` check keeps card color; sr-only `, read`.
- **Search:** Index loads on first focus; starts 3+ on all fields; 1-typo 4+ only on `fuzzyFields` (title/search_words/tags); fallback; shelf starts; shelf picks/Surprise.
- **Wonder Trail (`recommend.ts`):** Picked needs read/heart, skips Discovery; plain reasons; Explore keeps scroll/card, shelf, favorites, words.
- **Surprise Me:** shelf/favorites pool; unread unseen first; every 4th least-explored; full cycle; keeps other-shelf ids, resets only full shelf.
- **Quick Quiz:** 3 questions; `Your pick` tag; fade 4.5:1; Next clears phone tab bar; retry; star on 3 with Rex + earcon.
- **Notebook:** autosave, 200 pages, 300 cards; phone 2-row actions, 1-line labels; colors 6/390, 3/360+tablet; Saved centered.
- **Notebook parts:** `notebookCanvas.ts` (draw/fill/thumb), `NotebookTools.tsx` (tool rail), `NotebookSavedNotice.tsx`; `FieldNotebook.tsx` state.
- **My saves:** Card dates, top-aligned grid, eager stamps, paper viewer.
- **Keep drawing & page pin:** keeps canvas, draft, card-used pages; full or failed save stops and never trims; delete linked warns + clears.
- **Fill & Redraw:** `fillRegion` marks visited; one stroke draws on top, full replay only on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` -> *Hand to Kid*; math gate (30s, empty Submit off) opens prefs, log, timer, lazy credits, privacy, reset (drawings first).
- **Parents' panels:** `ReadingLogPanel` (1-count labels), `ScreenTimePanel`, `CreditsPanel`; credits cached.
- **Reading Log & Timer:** `forceTimeUp` is true only while over limit (first tap opens after midnight); `useReadingTime` re-reads day; Back-aware `TimeUp`.
- **Keep exploring (`relatedStories`):** 2 Back-aware cards; each hop adds a Back step (skips last); needs 1 cross-shelf `related_ids` link (validator).
- **Days Old (`DaysOld.tsx`):** local calendar math, 56px steppers, `You are N days old!`, birthday fact, Back-aware; from `All about me`.
- **Progress & Trophies:** `visibleBadges()` 17 at 60; `days.v1`; 1-count labels; `long story` unit; lone last badge fills row; z40 portal; Welcome refreshes.
- **Content:** 60 CC BY-SA texts; `content/shipped-ids.json` locks story ids (append only); build runs content+grounding; US spelling+word check; `syllable`.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory` (loading, error, preload); e2e `FULL_STORIES`; no `articles.json` reads in `src/`.
