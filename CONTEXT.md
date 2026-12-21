# WonderBook — Architecture & Context (< 80 lines, < 6 KB)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo Kids look (`#FFFDF7`).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (gated in `src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + `Parents' Corner` lock; Kid Mode shows shipped tabs.
- **Monetization:** Free Starter + bundled one-time Packs + Lifetime Pass via Play Billing `>= 8.0` (no CDN); buys/restores/reviews behind Parent Gate.
- **Copy & Media:** US kid English, zero em dashes in Kid Mode; photos/audio only CC0/PD/CC BY/CC BY-SA; no NC/ND or AI media.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, StrictMode off for single history push). Local Atkinson Hyperlegible + `@phosphor-icons/react`.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy bridge; 16 KB aligned), haptics `8.0.2`, app `8.1.2`.
- **Audio & Mascot:** `sound.ts` preloads 9 MP3 earcons (60ms throttle, mute guard); 56px brass `.sound-toggle`; `RexMascot.tsx` plays `rex-pop` on pop-in.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, allowBackup=false; checked by `npm run verify:android`.
- **Testing:** Playwright `phone`/`tablet`/`tablet-wide`; `reloadSettled` waits history; smoke each push; full+APK every 5th; WCAG AA.
- **Gates:** `verify:artifacts` checks `.so` 16 KB alignment + APK/AAB size; `audit:lighthouse` gates phone + tablet on Perf >=90, A11y >=95, CLS <0.1.
- **Size Budget (T-PERF1):** `npm run build` ends with `size-limit`: JS gzip <= 250 KB, CSS gzip <= 21 KB; raise only via TASKS.md.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** `tokens/theme/shell/setup/explore/parents.css`; `--wb-safe-*` pads; type `14/16/19/24/32px`; 64px topbar (44px medallion, 56px controls).
- **Storage Keys (guarded `localStorage`, versioned):**
  - `wonderbook.preferences.v1` (`src/storage/preferences.ts`): `{ readingLevel, textSize, setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1`, `wonderbook.stars.v1` (`src/content/explore.ts`): favorite IDs, saved quiz star IDs.
  - `wonderbook.surprise.v1` (`recommend.ts`): `{ cycle, picks }` v2; old arrays still load.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1` (`src/content/explore.ts`): finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (`0.9 / 1 / 1.15 / 1.3 rem`).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }`, 30s rest survives cold start.
  - `wonderbook.notebook.v1`: migration flag; drawings in IndexedDB `wonderbook-notebook` (600px, max 60); `wonderbook.cards.v1`: Fact Cards JSON.
  - `wonderbook.readinglog.v1` (local-day, 30-day prune); `wonderbook.days.v1` (explored days); `wonderbook.screentime.v1` (limit/used); `wonderbook.welcome.v1` (last Explore day); `wonderbook.today.v1` (reads).
- **Overlays & Back (`useOverlayHistory.ts`, `appExit.ts`, `Modal.tsx`):** one Back per layer; Android native `backButton` listener steps WebView history or runs the double-press hint/exit; `useBackExitGuard()` hints/exits; Modal trap/Escape/backdrop/inert; `page` keeps shell live; badges wait.
- **Error screens (T-SAFE1):** `ErrorBoundary` wraps `App` (Rex card, reload to Explore) and reader (Back-aware message); console-only log.
- **Photo Lightbox:** Hero tap opens Back-aware zoom + credit.
- **Explore & Reader:** 60 Starter stories on 4 shelves (15 each); teal Dinosaurs; chips snap, show `N of M` once read; search/hearts/Surprise me; Aa Back-aware; 640px reader.
- **Reader extras:** 3:2 hero ≤45vh; chunk headings; size_it_up skips repeat numbers; 56px weird flip; equal Keep exploring cards, pinned CTA; one Rex.
- **Read Stamp:** Read cards keep color + green `Read` check; sr-only `, read`.
- **Search:** Shelf names + 1-letter typos match; typing hides Discovery + Welcome; empty: shelf picks, Surprise Me, Search all stories; un-heart re-picks.
- **Wonder Trail (`recommend.ts`):** Picked needs a read/heart, skips Discovery, wraps titles, plain 14px reasons; tablet 3 across; Explore restores scroll/card place.
- **Surprise Me:** pool follows shelf (or 2+ favorites); unread unseen first; full cycle; every 4th least-explored shelf.
- **Quick Quiz:** 3 questions; `Your pick` tag; unpicked fade ≥4.5:1; retry; star on pick 3 with Rex + earcon.
- **Notebook:** tablet canvas, autosave, 60 pages, Fact Cards (name + fun fact); Speed Animals/Dinosaurs; flat disabled buttons; page paper; `New page` note + `Open`; 12 stamps; sheets pin X, one exit.
- **My saves & Stamps (T-FIX37b):** Card dates, top-aligned grid, eager stamps, paper viewer.
- **Page pin:** Card-linked pages survive the 60-page trim; deleting a linked drawing warns first and clears its card picture.
- **Fill & Redraw:** `fillRegion` marks visited pixels; one added stroke draws on top (no fill replay), full replay only on Undo/paper/resize/load.
- **Parents' Corner (`ParentsGate.tsx`):** `ParentSetup` -> *Hand to Kid*; math gate (30s rest) opens level, text size, Reading Log, Timer, Back-aware Privacy/Attribution, Reset; credits 60 story photos (no old Earth file) + `Story text` (60, CC BY-SA 4.0); `--danger-ink` token used for delete/error text.
- **Reading Log & Timer:** `useReadingTime` re-reads day on start/focus, `forceTimeUp`; Back-aware `TimeUp` shows today's stories/stars after limit + 60s grace; closing flush never re-opens; future date resets today.
- **Keep exploring (`relatedStories`):** 2 Back-aware cards; each hop adds a Back step (skips the last story).
- **Days Old (`DaysOld.tsx`):** local calendar math, 56px steppers, `You are N days old!`, birthday fact, Back-aware, no saving; opens from `All about me`.
- **Progress & Trophies:** `visibleBadges()` 17 at 60; `days.v1`; badge portals body z40; card marked seen in `dismissBadge`; stars use bundled ids.
- **Content:** 60 CC BY-SA texts; 4-8 `search_words` each (validated, search only); build runs content + grounding.
