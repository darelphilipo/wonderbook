# WonderBook — Architecture & Context (< 80 lines, < 6 KB)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo Kids look (`#FFFDF7` parchment).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (gated in `src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + `Parents' Corner` lock; Kid Mode shows shipped tabs.
- **Monetization:** Free Starter + bundled one-time Packs + Lifetime Pass via Play Billing `>= 8.0` (no CDN); buys/restores/reviews behind Parent Gate.
- **Copy & Media:** US kid English, zero em dashes in Kid Mode; photos/audio only CC0/PD/CC BY/CC BY-SA; no NC/ND or AI media.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, StrictMode off so overlays push history once). Local Atkinson Hyperlegible + `@phosphor-icons/react` duotone icons.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy `sqliteBridge.ts`; 16 KB aligned), haptics `8.0.2`, app `8.1.2`.
- **Audio & Mascot:** `sound.ts` preloads 9 local MP3 earcons (60ms throttle, mute guard); 56px brass `.sound-toggle`; `RexMascot.tsx` plays `rex-pop` on pop-in.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, allowBackup=false; checked by `npm run verify:android`.
- **Testing:** Playwright `phone`/`tablet`/`tablet-wide`; `reloadSettled` waits history; CI 4 workers; pinned fake clocks; smoke each push; full+APK every 5th; WCAG AA.
- **Gates:** `verify:artifacts` checks `.so` 16 KB alignment + APK/AAB size; `audit:lighthouse` gates phone + tablet on Perf >=90, A11y >=95, CLS <0.1.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** `tokens/theme/shell/setup/explore/parents.css`; `--wb-safe-*` pads `.content`/`.modal__body`; type `14/16/19/24/32px`; `.reader` `--reader-scale`; 64px topbar (44px medallion, 56px controls).
- **Storage Keys (guarded `localStorage`, versioned):**
  - `wonderbook.preferences.v1` (`src/storage/preferences.ts`): `{ readingLevel: 'explorer'|'scholar', textSize: 'regular'|'large'|'xlarge', setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1`, `wonderbook.surprise.v1`, `wonderbook.stars.v1` (`src/content/explore.ts`): favorite IDs, Surprise Me cycle IDs, saved quiz star IDs.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1` (`src/content/explore.ts`): finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (`0.9 / 1 / 1.15 / 1.3 rem`).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }` so cold start cannot skip the 30s rest.
  - `wonderbook.notebook.v1`: page/migration flag; drawings in IndexedDB `wonderbook-notebook` (600px, max 60); `wonderbook.cards.v1`: Fact Cards JSON.
  - `wonderbook.readinglog.v1` (local-day secs, 30-day prune); `wonderbook.days.v1` (permanent explored days, seeds from log); `wonderbook.screentime.v1` (limit/used); `wonderbook.welcome.v1` (last Explore day); `wonderbook.today.v1` (today's reads).
- **Overlays & Back (`useOverlayHistory.ts`, `Modal.tsx`):** one level per Back; `useBackExitGuard()` hints then exits; `Modal`: focus trap, Escape, backdrop, top-only inert, `<- Back`, 56px X; `page` keeps topbar/tabs live.
- **Photo Lightbox:** Hero tap opens Back-aware zoom + credit.
- **Explore & Reader:** 60 Starter stories on 4 shelves (15 each); teal Dinosaurs; chips snap and show `N of M` on every chip once any story is read; search/hearts/Surprise me; Aa Back-aware; 640px reader.
- **Reader extras:** 3:2 hero ≤45vh; chunk headings; size_it_up skips repeated fact numbers; 56px weird flip; equal Keep exploring cards, pinned CTA; one Rex.
- **Read Stamp:** Read cards keep colour + green `Read` check; sr-only `, read`.
- **Search:** Shelf names + 1-letter typos match; typing hides Discovery + Welcome back; empty shows 3 picks + Surprise Me.
- **Wonder Trail (`recommend.ts`):** Picked needs a read/heart, skips Discovery, wraps titles, plain 14px reasons, stays until story return; tablet 3 across.
- **Quick Quiz:** 3 questions (T-SCHOLAR2 later); `Your pick` tag; unpicked choices fade ≥4.5:1; retry; star on pick 3 with celebrating Rex + earcon.
- **Notebook:** sr-only h1, tablet canvas, autosave, 60 pages, Fact Cards; `StoryFactCard` Speed only Animals/Dinosaurs, `N left` at 30; My saves tiles use page paper; `New page` shows 4s `Saved to My saves` + 56px `Open`; `NotebookStamps.tsx` = 12 read stamps; badge card is held while Notebook is open and shows once on leaving; tool groups carry 14px Color/Size/Tools/Paper labels.
- **Fill & Redraw (T-FIX39/42):** `fillRegion` marks visited pixels; one added stroke draws on top (no fill replay), full replay only on Undo/paper/resize/load; canvas `paints`/`fills` data counts.
- **Parents' Corner (`ParentsGate.tsx`):** `ParentSetup` -> *Hand to Kid*; math gate (30s rest) opens level, text size, Reading Log, Timer, Back-aware Privacy/Attribution, Reset (awaits drawing clear); X inset 16px; credits accordion lists `Story text` (60 titles + wiki, CC BY-SA 4.0).
- **Reading Log & Timer:** `useReadingTime` re-reads saved day at reading start, visible/focus and in `forceTimeUp` (T-FIX40); Back-aware `TimeUp` shows today's stories/stars after limit + 60s grace; closing flush never re-opens it; future date key resets today.
- **Keep exploring (`relatedStories`):** 2 Back-aware cards; each hop adds a Back step (skips story just left), swaps at top.
- **Days Old (`DaysOld.tsx`):** local calendar math, 56px steppers, `You are N days old!`, birthday fact, Back-aware, no saving; opens from My Trophies `All about me`.
- **Progress & Trophies:** `visibleBadges()` 17 at 60; Next line; `days.v1`; 2/4-across; badge portals body z40 (over stories); card marked seen in `dismissBadge` (T-FIX40), so unclosed ones return; stars use bundled ids only.
- **Content:** 60 CC BY-SA texts; starter: all 60 written and reviewed; build runs validate-content + check-grounding.
