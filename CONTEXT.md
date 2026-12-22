# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo Kids look (`#FFFDF7`).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + `Parents' Corner` lock; Kid Mode shows shipped tabs.
- **Monetization:** Free Starter + bundled Packs + Lifetime Pass via Play Billing `>= 8.0`; buys/restores/reviews behind Parent Gate.
- **Copy & Media:** US kid English, zero em dashes in Kid Mode; photos/audio only CC0/PD/CC BY/CC BY-SA; no NC/ND or AI media.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); local Atkinson Hyperlegible + `@phosphor-icons/react`.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy bridge; 16 KB aligned), haptics `8.0.2`, app `8.1.2`.
- **Audio & Mascot:** `sound.ts` preloads 9 MP3 earcons (60ms throttle); 56px `.sound-toggle`; `RexMascot.tsx` plays `rex-pop`.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, allowBackup=false; checked by `npm run verify:android`.
- **Testing:** Playwright phone/tablet/tablet-wide; `reloadSettled`; smoke each push; full+APK 5th; WCAG AA; `design-rules` taps/close X/disabled/one exit.
- **Gates:** `verify:artifacts` `.so` 16 KB + APK/AAB; `audit:lighthouse` Perf/A11y ≥90, CLS <0.1; build runs `madge` + `jscpd` <1%.
- **Budget (T-PERF1):** `size-limit`: JS gzip <= 190 KB, CSS <= 21 KB; build rejects blue-whale body text in JS.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** tokens/theme/shell/setup/explore/reader/notebook/trophies/parents; `--text-*`; 56px controls; reduced motion 0s; token check.
- **Storage Keys (guarded `localStorage`, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays still load.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1`: finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }`, 30s rest persists.
  - `wonderbook.notebook.v1`: migration flag; drawings in IndexedDB (600px, max 60); `wonderbook.cards.v1`: Fact Cards.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: reading log (local 30-day), explored days, screen limit/used, last Explore, today's reads.
- **Kid progress I/O (`src/storage/kidProgress.ts`):** shared `loadIdList`/`saveIdList` + JSON helpers for explore, Trail, welcome and badges.
- **Storage boundary (`src/storage/`):** `notebookDraft.ts` draft I/O; `reset.ts` clears keys + awaits drawings; smoke guards APIs, sizes, no fetch.
- **Overlays & Back (`useOverlayHistory.ts`, `appExit.ts`, `Modal.tsx`):** one Back/layer; trap/Escape/inert; `page` live; badge uses `hasBlockingOverlay()`.
- **Error screens:** `ErrorBoundary` wraps `App` (Rex card) and reader (`resetKey` resets error, Back-aware).
- **Photo Lightbox:** Hero tap opens Back-aware zoom + credit; one pointer path for double-tap/click.
- **Explore split:** `ExploreShelf`, `ExploreTrail.tsx`, `ArticleReader.tsx`, `QuickQuiz.tsx`, `articleText.ts`; 60 stories, 4 shelves, 640px reader.
- **Reader extras:** 3:2 hero ≤45vh; chunk headings; size_it_up skips repeat numbers; 56px weird flip; equal Keep exploring cards, pinned CTA; one Rex.
- **Read Stamp:** green `Read` check keeps card color; sr-only `, read`.
- **Search:** Index loads on first focus (`useStorySearch`); title/hook/tag fallback; starts 3+, 1-typo 4+; shelf starts; no empty flash; shelf picks/Surprise.
- **Wonder Trail (`recommend.ts`):** Picked needs a read/heart, skips Discovery, wraps titles, plain 14px reasons; tablet 3 across; restores scroll/card place.
- **Surprise Me:** pool follows shelf (or 2+ favorites); unread unseen first; full cycle; every 4th least-explored shelf.
- **Quick Quiz:** 3 questions; `Your pick` tag; unpicked fade ≥4.5:1; retry; star on pick 3 with Rex + earcon.
- **Notebook:** canvas, autosave, 60 pages, Fact Cards via `FactCardForm.tsx`; page paper; `New page` + `Open`; sheets pin X.
- **Notebook parts:** `notebookCanvas.ts` (draw/fill/thumb), `NotebookTools.tsx` (tool rail); `FieldNotebook.tsx` keeps state.
- **My saves:** Card dates, top-aligned grid, eager stamps, paper viewer.
- **Page pin:** linked pages survive the 60-page trim; deleting a linked drawing warns + clears its card.
- **Fill & Redraw:** `fillRegion` marks visited; one stroke draws on top, full replay only on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` -> *Hand to Kid*; math gate (30s) opens level, text size, Reading Log, Timer, Privacy/Attribution, Reset; `--danger-ink`.
- **Parents' panels:** `ReadingLogPanel`, `ScreenTimePanel`, `CreditsPanel`; `loadAttribution()` caches credits (panels + lightbox).
- **Reading Log & Timer:** `useReadingTime` re-reads day on focus, `forceTimeUp`; Back-aware `TimeUp` shows today's reads/stars; close flush never reopens.
- **Keep exploring (`relatedStories`):** 2 Back-aware cards; each hop adds a Back step (skips last); needs 1 cross-shelf `related_ids` link (validator).
- **Days Old (`DaysOld.tsx`):** local calendar math, 56px steppers, `You are N days old!`, birthday fact, Back-aware; from `All about me`.
- **Progress & Trophies:** `visibleBadges()` 17 at 60; `days.v1`; badge portal z40; seen in `dismissBadge`; stars use bundled ids.
- **Content:** 60 CC BY-SA texts; `content/shipped-ids.json` locks story ids (append only); build runs content+grounding; US spelling+word check; `syllable`.
- **Story files:** `index.json` for Explore cards/search; cached loaders; `useStory` (loading block, error throw, preload); e2e `FULL_STORIES`/`injectStories`; no `articles.json` reads in `src/`.
