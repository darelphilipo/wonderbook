# WonderBook — Architecture & Context (< 80 lines, < 6 KB)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families Policy). Museum / NatGeo Kids aesthetic (`#FFFDF7` parchment default).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (gated in `src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + low-contrast `Parents' Corner` lock. Only shipped tabs render in Kid Mode: Explore + Field Notebook.
- **Monetization:** Free Starter + bundled one-time Offline Expansion Packs + Lifetime Pass, unlocked locally via Play Billing `>= 8.0` (zero CDN); buys, restores and reviews stay behind the Parent Gate.
- **Copy & Media Rules:** US school-kid English, zero em dashes (`—`) in Kid Mode (`src/i18n/en.json` + stories). Wikimedia/NASA photos (`.webp`) and audio (`.ogg`) only `CC0`/`PD`/`CC BY`/`CC BY-SA`; no `NC`/`ND`, no AI media.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TypeScript (`base: './'`, StrictMode off so overlays push history once). Local `@fontsource` Atkinson Hyperlegible + `@phosphor-icons/react` duotone icons.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy `src/storage/sqliteBridge.ts`; `jniLibs.useLegacyPackaging = false`, 16 KB alignment), `@capacitor/haptics@8.0.2`, `@capacitor/app@8.1.2`.
- **Audio & Mascot:** `src/platform/sound.ts` preloads 9 local MP3 earcons (60ms throttle, mute guard); header `.sound-toggle` is 56px calm brass. `RexMascot.tsx` plays `rex-pop` on pop-in.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, sets `allowBackup="false"`; checked by `npm run verify:android`.
- **Testing & CI:** Playwright `phone` (`390x844`), `tablet` (`1024x768`), `tablet-wide` (`1280x800`); smoke each push, full regression + APK + Test Lab every 5th; `@axe-core/playwright` WCAG AA + heading/alt gates.
- **Artifact Gate:** `npm run verify:artifacts` checks `.so` 16 KB ZIP/ELF alignment and APK/AAB budgets (<30 MB / <180 MB).
- **Lighthouse Gate:** `npm run audit:lighthouse` gates phone + tablet on Perf >=90, A11y >=95, CLS <0.1.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** `tokens/theme/shell/setup/explore/parents.css`; `--wb-safe-*` pads `.content`/`.modal__body`; type `14/16/19/24/32px`; `.reader` `--reader-scale`; 64px topbar (44px medallion, 56px controls).
- **Storage Keys (guarded `localStorage`, versioned for T4 SQLite):**
  - `wonderbook.preferences.v1` (`src/storage/preferences.ts`): `{ readingLevel: 'explorer'|'scholar', textSize: 'regular'|'large'|'xlarge', setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1` (`src/content/explore.ts`): saved story IDs.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1` (`src/content/explore.ts`): finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.surprise.v1` (`src/content/explore.ts`): Surprise Me cycle IDs (shared with T-RECO1).
  - `wonderbook.stars.v1` (`src/content/explore.ts`): saved Quick Quiz story star IDs.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (`0.9 / 1 / 1.15 / 1.3 rem`).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }` so cold start cannot skip the 30s rest.
  - `wonderbook.notebook.v1`: current page; `wonderbook.notebook.migrated.v1`: migration flag; drawings in IndexedDB `wonderbook-notebook` (`pages`, 600px thumbs, max 60); `wonderbook.cards.v1`: Fact Cards JSON.
  - `wonderbook.readinglog.v1` (local-day seconds, 30-day prune); `wonderbook.screentime.v1` (daily limit/used seconds); `wonderbook.welcome.v1` (last Explore day); `wonderbook.today.v1` (today's stories/stars).
- **Overlays & Back (`useOverlayHistory.ts`, `Modal.tsx`):** Stack closes one level per Back; `useBackExitGuard()` hints on first root Back, exits on quick second. `Modal`: focus trap, Escape, backdrop-only tap, inert top-only, left `<- Back`, 56px X; `page` has no backdrop, sits below header/beside rail.
- **Photo Lightbox (`PhotoLightbox.tsx`):** Hero tap opens a dark Back-aware zoom plate + credit.
- **Explore & Reader (`ExploreShelf.tsx`, `content/explore.ts`):** 12 Starter stories (each with kid-simple `habitat`); daily Discovery `page` Modal; search; favorites; Surprise Me; reader; `I read it!` -> `Try the Scholar version`; `photoFocus`, one Rex.
- **Wonder Trail (`content/recommend.ts`):** scoring (reads/hearts/stars), iconic cold start, least-explored 4th surprise, last-5 history; `Picked for you` row (phone: 86px thumb cards) + reasons.
- **Quick Quiz:** 3 questions per story; Scholar tier swaps one for a why/how question (`scholarQuiz`); why line on wrong pick, free shuffled retry, star on pick 3 with `celebrating` Rex + earcon.
- **Notebook:** sr-only h1, tablet canvas fills screen, 22px bold icons, `Notebook` label; autosave, 60 pages, Fact Cards. Story-end `Make a fact card` (`StoryFactCard.tsx`) prefills title, `habitat`, first fact + 3 fact chips, saves to `wonderbook.cards.v1`.
- **Parents' Corner (`ParentsGate.tsx`):** `ParentSetup` -> *Hand to Kid*; math gate (30s rest) opens level, text size, Reading Log badges/stats, Screen-Time Timer, Back-aware Privacy/Attribution, two-step Reset.
- **Reading Log & Timer:** `useReadingTime` counts story-open seconds; Back-aware `TimeUp` shows today's stories/stars after limit + 60s grace; future `dateKey` resets today.
- **Keep exploring (`relatedStories`):** Reader ends with 2 Back-aware next-read cards swapping story at top.
- **Days Old (`DaysOld.tsx`):** local calendar math, 56px steppers, birthday fact, Back-aware, no saving; opens from My Trophies `All about me` card.
- **Progress & Trophies:** 17 badges (incl. Deep Diver); star opens `MyTrophies.tsx` (`All about me`, 4-shelf star chart + Wonder Star); one-a-day Welcome Back card on Explore.
- **Content (T14a-1/3):** fetch-starter-sources.mjs caches wiki text/media; validate-content.mjs in build gates licenses, attribution, em dashes, links, readability, tags, kid-safety.
