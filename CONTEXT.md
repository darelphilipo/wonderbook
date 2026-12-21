# WonderBook — Architecture & Context (< 80 lines, < 6 KB)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo Kids look (`#FFFDF7`).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (`src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + `Parents' Corner` lock; Kid Mode shows shipped tabs.
- **Monetization:** Free Starter + bundled Packs + Lifetime Pass via Play Billing `>= 8.0` (no CDN); buys/restores/reviews behind Parent Gate.
- **Copy & Media:** US kid English, zero em dashes in Kid Mode; photos/audio only CC0/PD/CC BY/CC BY-SA; no NC/ND or AI media.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, StrictMode off for single history push). Local Atkinson Hyperlegible + `@phosphor-icons/react`.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy bridge; 16 KB aligned), haptics `8.0.2`, app `8.1.2`.
- **Audio & Mascot:** `sound.ts` preloads 9 MP3 earcons (60ms throttle, mute); 56px brass `.sound-toggle`; `RexMascot.tsx` plays `rex-pop` on pop-in.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, allowBackup=false; checked by `npm run verify:android`.
- **Testing:** Playwright `phone`/`tablet`/`tablet-wide`; `reloadSettled` waits history; smoke each push; full+APK 5th; WCAG AA. `design-rules` guards taps, close-X overlap, disabled look, one exit.
- **Gates:** `verify:artifacts` checks `.so` 16 KB alignment + APK/AAB size; `audit:lighthouse` Perf >=90, A11y >=95, CLS <0.1.
- **Size Budget (T-PERF1):** `size-limit` in build: JS gzip <= 250 KB, CSS <= 21 KB.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** tokens/theme/shell/setup/explore/parents; `--wb-safe-*`; `--text-*` 14-32px; `--radius-*`; 56px controls, hearts, pill Back; `check-css-tokens` blocks raw values.
- **Storage Keys (guarded `localStorage`, versioned):**
  - `wonderbook.preferences.v1` (`src/storage/preferences.ts`): `{ readingLevel, textSize, setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1` (`src/content/explore.ts`): favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays still load.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1` (`src/content/explore.ts`): finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (0.9/1/1.15/1.3 rem).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }`, 30s rest persists.
  - `wonderbook.notebook.v1`: migration flag; drawings in IndexedDB `wonderbook-notebook` (600px, max 60); `wonderbook.cards.v1`: Fact Cards JSON.
  - `wonderbook.readinglog.v1` (local-day, 30-day prune); `wonderbook.days.v1` (explored days); `wonderbook.screentime.v1` (limit/used); `wonderbook.welcome.v1` (last Explore day); `wonderbook.today.v1` (reads).
- **Kid progress I/O (`src/storage/kidProgress.ts`):** shared `loadIdList`/`saveIdList` + JSON helpers for explore, Trail, welcome and badge reads/writes.
- **Overlays & Back (`useOverlayHistory.ts`, `appExit.ts`, `Modal.tsx`):** one Back per layer; `appExit` `backButton` steps history or hints/exits; Modal trap/Escape/backdrop/inert; `page` keeps shell live; badges wait.
- **Error screens:** `ErrorBoundary` wraps `App` (Rex card) and reader (Back-aware).
- **Photo Lightbox:** Hero tap opens Back-aware zoom + credit.
- **Explore & Reader:** 60 Starter stories on 4 shelves (15 each); chips snap, show `N of M` once read; search/hearts/Surprise me; Aa Back-aware; 640px reader; cards glide only on My favorites un-heart + My saves delete (reduce-aware).
- **Reader extras:** 3:2 hero ≤45vh; chunk headings; size_it_up skips repeat numbers; 56px weird flip; equal Keep exploring cards, pinned CTA; one Rex.
- **Read Stamp:** Read cards keep color + green `Read` check; sr-only `, read`.
- **Search:** MiniSearch per level (`storySearch.ts`); boosts 3/2/1.5/1; starts 3+, 1-typo 4+; shelf starts (`dino`/`dinos`) show whole shelf first; shelf/favorites filters; search hides Discovery/Welcome; empty: shelf picks, Surprise Me, Search all.
- **Wonder Trail (`recommend.ts`):** Picked needs a read/heart, skips Discovery, wraps titles, plain 14px reasons; tablet 3 across; restores scroll/card place.
- **Surprise Me:** pool follows shelf (or 2+ favorites); unread unseen first; full cycle; every 4th least-explored shelf.
- **Quick Quiz:** 3 questions; `Your pick` tag; unpicked fade ≥4.5:1; retry; star on pick 3 with Rex + earcon.
- **Notebook:** canvas, autosave, 60 pages, Fact Cards; Speed Animals/Dinosaurs; flat disabled buttons; page paper; `New page` note + `Open`; sheets pin X.
- **My saves & Stamps:** Card dates, top-aligned grid, eager stamps, paper viewer.
- **Page pin:** Card-linked pages survive the 60-page trim; deleting a linked drawing warns and clears its card.
- **Fill & Redraw:** `fillRegion` marks visited pixels; one stroke draws on top (no fill replay), full replay only on Undo/paper/resize/load.
- **Parents' Corner (`ParentsGate.tsx`):** `ParentSetup` -> *Hand to Kid*; math gate (30s rest) opens level, text size, Reading Log, Timer, Back-aware Privacy/Attribution, Reset; credits story photos + `Story text`; `--danger-ink`.
- **Reading Log & Timer:** `useReadingTime` re-reads day on start/focus, `forceTimeUp`; Back-aware `TimeUp` shows today's stories/stars after limit + 60s grace; close flush never reopens.
- **Keep exploring (`relatedStories`):** 2 Back-aware cards; each hop adds a Back step (skips last story).
- **Days Old (`DaysOld.tsx`):** local calendar math, 56px steppers, `You are N days old!`, birthday fact, Back-aware, no saving; from `All about me`.
- **Progress & Trophies:** `visibleBadges()` 17 at 60; `days.v1`; badge portal z40; card marked seen in `dismissBadge`; stars use bundled ids.
- **Content:** 60 CC BY-SA texts; 4-8 `search_words` each (validated); build runs content + grounding.
