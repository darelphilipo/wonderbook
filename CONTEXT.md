# WonderBook — Architecture & Context (< 80 lines, < 6 KB)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families). Museum / NatGeo Kids look (`#FFFDF7` parchment).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (gated in `src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + `Parents' Corner` lock; Kid Mode shows shipped tabs (Explore + Field Notebook).
- **Monetization:** Free Starter + bundled one-time Expansion Packs + Lifetime Pass via Play Billing `>= 8.0` (no CDN); buys/restores/reviews stay behind the Parent Gate.
- **Copy & Media Rules:** US school-kid English, zero em dashes in Kid Mode. Photos/audio only `CC0`/`PD`/`CC BY`/`CC BY-SA`; no `NC`/`ND`, no AI media.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, StrictMode off so overlays push history once). Local Atkinson Hyperlegible + `@phosphor-icons/react` duotone icons.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy `sqliteBridge.ts`; 16 KB aligned), haptics `8.0.2`, app `8.1.2`.
- **Audio & Mascot:** `sound.ts` preloads 9 local MP3 earcons (60ms throttle, mute guard); 56px brass `.sound-toggle`; `RexMascot.tsx` plays `rex-pop` on pop-in.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, allowBackup=false; checked by `npm run verify:android`.
- **Testing & CI:** Playwright `phone` 390x844, `tablet` 1024x768, `tablet-wide` 1280x800; 7 specs; smoke each push, full regression + APK every 5th; WCAG AA gates.
- **Artifact Gate:** `npm run verify:artifacts` checks `.so` 16 KB alignment and APK/AAB size budgets.
- **Lighthouse Gate:** `npm run audit:lighthouse` gates phone + tablet on Perf >=90, A11y >=95, CLS <0.1.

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
  - `wonderbook.readinglog.v1` (local-day secs, 30-day prune); `wonderbook.days.v1` (permanent explored-day list, never trimmed, seeds from log); `wonderbook.screentime.v1` (limit/used); `wonderbook.welcome.v1` (last Explore day); `wonderbook.today.v1` (today's reads).
- **Overlays & Back (`useOverlayHistory.ts`, `Modal.tsx`):** one level per Back; `useBackExitGuard()` hints then exits; `Modal`: focus trap, Escape, backdrop, inert top-only, `<- Back`, 56px X; `page` keeps topbar/tabs live.
- **Photo Lightbox:** Hero tap opens dark Back-aware zoom + credit.
- **Explore & Reader:** 12 stories; chips snap; search/hearts/Surprise me/read-it/photoFocus; 3:2 hero ≤45vh; one Rex; `Aa` Back-aware; 640px `mystery` card; `chunk_headings` above paragraphs + ruler `size_it_up` first in facts when present.
- **Read Stamp (T-POLISH11):** Read cards keep colour + green `Read` check; sr-only `, read`.
- **Search (T-FIX17):** Shelf names show every story; 4+ letter typos match titles/tags; empty search shows 3 picks + Surprise Me.
- **Wonder Trail (`recommend.ts`):** Picked needs a read/heart, skips Discovery, wraps titles, plain 14px reasons, stays until story return; tablet 3 across.
- **Quick Quiz:** 3 questions; Scholar swaps one for why/how (`scholarQuiz`); wrong-pick why + `Your pick` tag; free retry; star on pick 3 with `celebrating` Rex + earcon; header star updates at once.
- **Notebook:** sr-only h1, tablet canvas, autosave, 60 pages, Fact Cards; `StoryFactCard` Speed only Animals/Dinosaurs, `N left` at 30; My saves tiles use page paper; `New page` shows 4s `Saved to My saves` + 56px `Open`; `NotebookStamps.tsx` = 12 read stamps; badge card is held while Notebook is open and shows once on leaving.
- **Parents' Corner (`ParentsGate.tsx`):** `ParentSetup` -> *Hand to Kid*; math gate (30s rest) opens level, text size, Reading Log, Screen-Time Timer, Back-aware Privacy/Attribution, Reset; closed photo-credits accordion also lists `Story text` (all 60 manifest titles + wiki article, CC BY-SA 4.0).
- **Reading Log & Timer:** `useReadingTime` counts story seconds; Back-aware `TimeUp` shows today's stories/stars after limit + 60s grace; future `dateKey` resets today.
- **Keep exploring (`relatedStories`):** 2 Back-aware cards; each hop adds one Back step (skips story just left), swaps at top.
- **Days Old (`DaysOld.tsx`):** local calendar math, 56px steppers, `You are N days old!`, birthday fact, Back-aware, no saving; opens from My Trophies `All about me`.
- **Progress & Trophies:** `visibleBadges()` shows 14 badges at 12 stories (Dinosaurs + 25/50 hidden, earned stays); next line `Next: {title}. {message}.`; `Days explored` counts `wonderbook.days.v1`; `MyTrophies.tsx`: phone 2-across, tablet stats+shelf row above 4-across badges.
- **Content (T14a):** fetch-starter-sources.mjs caches wiki text/media; pick-starter-photos.mjs writes 60 WebP plates + attribution.json; validate-content.mjs gates licenses/credits/links/readability/tags (2-3 quiz Qs); check-grounding.mjs grounds numbers, terms, guess, quiz in .content-cache; `public/packs/starter/articles.json` has first 5 of 60 starter stories (next: `axolotl`).
