# WonderBook — Architecture & Context

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo (`#FFFDF7`).
- **Store:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Field Notebook + Parents' Corner lock; live tabs only.
- **Monetization:** Free Starter + bundled Packs + Pass (Play Billing `>= 8.0`); buy/restore/review gated.
- **Copy & Media:** US kid English, zero em dashes in Kid Mode; media CC0/PD/CC BY/CC BY-SA; no NC/ND/AI.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, no StrictMode); local Atkinson Hyperlegible + Phosphor icons.
- **Native:** Capacitor 8.4.0 (compile/targetSdk 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics 8.0.2, app 8.1.2.
- **Audio & Mascot:** `sound.ts` preloads 9 MP3 earcons (60ms throttle); 56px `.sound-toggle`; `RexMascot.tsx` `rex-pop`.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, backup off; `verify:android`.
- **Testing:** Playwright phone/tablet/wide; `reloadSettled`; saved-data fixture; smoke push, full+APK 5th; WCAG AA.
- **Gates:** `verify:artifacts` `.so` 16 KB + APK/AAB; Lighthouse Perf/A11y ≥90, CLS <0.1; `madge`/`jscpd` <1%.
- **Budget:** `size-limit` JS <=190 KB, CSS <=21 KB gzip; build rejects story body in JS.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** per-feature; `--text-*`; 56px; 0s reduced motion.
- **Storage Keys (guarded, versioned):**
  - `wonderbook.preferences.v1`: `{ readingLevel, textSize, setupComplete }`; sets `data-text-size`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1`: favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays still load.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1`: finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`storage/sound.ts`): mute (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (tries/rest) + `pin.v1` salted SHA-256 PIN, bad = sum; 3 tries shared.
  - `notebook.v1` flag; drawings IndexedDB (600px, max 200); `cards.v1` Fact Cards (max 300); full refuses, no trim.
  - `wonderbook.{readinglog,days,screentime,welcome,today}.v1`: 30-day log, explored days, screen limit/used, last Explore, today's.
- **Kid progress I/O (`storage/kidProgress.ts`):** `loadIdList`/`saveIdList` + JSON helpers.
- **Storage boundary:** `notebookDraft.ts`; `reset.ts` clears keys + awaits drawings; smoke guards APIs/sizes.
- **Overlays & Back (`useOverlayHistory.ts`, `appExit.ts`, `Modal.tsx`):** Back/layer; trap/Escape/inert; titles clear pinned X; badge waits; stale PIN cut.
- **Bar Repaint (`useBarRepaint.ts`):** flips `data-repaint` on bars after tab switch/visibility; 1% tint; no remount.
- **Error screens:** `ErrorBoundary` app/story/part (`resetKey`, Back); lazy parts stay small.
- **Photo Lightbox:** Hero/extra tap zooms (2.5/4x pan); 1x swipe + 56px arrows, count, own credit; one Back closes.
- **Explore (`shelves.ts`):** shelf/controls/search/welcome/trail; unread-first order; favorites last until a heart; `Read story`; chips no snap.
- **Small phones (<360px):** hides name; icon-only Surprise me; 6px gap at 360+; Discovery compact; logo 19px <390.
- **Reader (`ArticleReader`):** 3:2 hero ≤45vh; 14px caption; 18px chunk gap; photos 2 even, 1 ≤420px; flip/swap; size_it_up fact; stamp. Read check keeps card color; sr-only `, read`.
- **Search:** index on first focus, 3+; 1-typo 4+ `fuzzyFields`; shelf starts; bold hits (10); restore waits.
- **Wonder Trail:** Picked needs read/heart, skips Discovery; reasons name same-shelf/linked only; related cards say goesWell.
- **Surprise Me:** shelf/favorites pool; unread unseen first; every 4th least-explored; keeps other-shelf ids.
- **Quick Quiz:** 3 questions; `Your pick`; fade 4.5:1; Next clears tab bar; `Play again`; star on 3 + Rex.
- **Notebook:** autosave 200/300; phone Undo+New above 35vh page; Saved row per viewport; saves check cards.
- **Notebook parts:** `notebookCanvas.ts`, `NotebookTools/Actions/SavedNotice.tsx`, `useNotebookCanvas`/`useSavedNotice`; FieldNotebook lazy.
- **My saves:** dated cards, paper; 1 col phone / 2 equal tablet (even one); empty 56px Start; keeps pages; linked delete warns.
- **Fill:** `fillRegion` marks visited; one stroke draws on top, replay only on Undo/paper/resize/load.
- **Parents' Corner:** `ParentSetup` (optional PIN opens from 56px button; closed saves none) -> *Hand to Kid*; gate PIN/sum, 30s rest, prefs/log/timer/credits/privacy/reset; 1 pinned X.
- **Parents' panels:** `ParentPinPanel` (2-tap remove), `ReadingLogPanel`, `ScreenTimePanel`, `CreditsPanel`; cached; lone last.
- **Reading Log & Timer:** `forceTimeUp` only over limit (tap opens next day); `useReadingTime` re-reads day; Back-aware `TimeUp`.
- **Keep exploring:** 2 Back-aware cards with small story thumbs; each hop adds a Back step; needs 1 cross-shelf link.
- **Days Old (`DaysOld.tsx`):** 56px steppers + hint, 16px values fit `September` at 360, birthday fact, Back-aware.
- **Progress/Trophies:** 10/all; earned newest first + jewels; rest closest; lone last; confetti 48; stamps 4-in-row, sr-only names, See all in head.
- **Levels:** XP 10/5/5, 15*(L-1)^1.4 to L100; `level.v1` v2 floor+card; `LevelCard` first.
- **Content:** 69 texts; checks spelling, grounding, 18-word body, straight quotes, spelled units, fair quiz lengths, photos; no em dashes.
- **Card thumbs:** `make-thumbs.mjs` 400x267 `-thumb.webp` <=20 KB; cards/Picked/search/stamps use `articleThumbSrc`; reader full.
- **Story files:** `index.json` for cards/search; cached loaders; `useStory`; e2e `FULL_STORIES`; no `articles.json` in `src/`.
- **More photos:** 0-2 `{file,alt,caption}`; gate reads title/desc; paleoart alt says drawing; reject list; all 69 tried (68x2, chicxulub 1).
- **Photo plates (`photo-render.mjs`):** animal/dino >1.6 whole; blur/plain fill; space black.
- **Dino models:** 11 models, 2 skeletons; `<id>-2.webp`; category first; alt/focus.
