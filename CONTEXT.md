# WonderBook — Architecture & Context (< 80 lines, < 6 KB)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families Policy). Museum / NatGeo Kids Field Guide aesthetic (`#FFFDF7` parchment default).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (gated in `src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + low-contrast `Parents' Corner` lock. Only shipped tabs render in Kid Mode (Explore + Field Notebook).
- **Monetization:** Free Starter + bundled one-time Offline Expansion Packs + Lifetime Pass, unlocked locally via Play Billing `>= 8.0` (zero CDN). Purchases, restores, reviews and links stay behind the Math/Birth-Year Parent Gate.
- **Copy & Media Rules:** US school-kid English, zero em dashes (`—`) in Kid Mode (`src/i18n/en.json` + stories). Real Wikimedia/NASA photos (`.webp`) and audio (`.ogg`) strictly `CC0`/`PD`/`CC BY`/`CC BY-SA`; no `NC`/`ND`, no AI media.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TypeScript (`base: './'`, StrictMode off so `useOverlayHistory` never double-pushes). Local `@fontsource` Atkinson Hyperlegible + `@phosphor-icons/react` duotone icons.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy `src/storage/sqliteBridge.ts`; `jniLibs.useLegacyPackaging = false`, 16 KB alignment), `@capacitor/haptics@8.0.2`, `@capacitor/app@8.1.2`.
- **Audio & Mascot:** `src/platform/sound.ts` preloads 9 local MP3 earcons (60ms throttle, mute guard); header `.sound-toggle` is 56px calm brass. `RexMascot.tsx` plays `rex-pop` on pop-in unless reduced motion.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, sets `allowBackup="false"`. Verified by `npm run verify:android` and `build-aab.yml`.
- **Testing & CI:** Playwright `phone` (`390x844`), `tablet` (`1024x768`), `tablet-wide` (`1280x800`). Smoke runs every push; full regression + APK + Test Lab crawl every 5th push/native change. `@axe-core/playwright` WCAG AA + heading/alt gates in smoke/tablet-wide.
- **Artifact Gate:** `npm run verify:artifacts` checks `.so` 16 KB ZIP/ELF alignment and budgets (<30 MB APK, <180 MB AAB).
- **Lighthouse Gate:** `npm run audit:lighthouse` gates phone + tablet on Perf >=90, A11y >=95, CLS <0.1.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** `tokens/theme/shell/setup/explore/parents.css`; `--wb-safe-*`; `.content` and full-screen `.modal__body` pad by safe-bottom; type `--text-sm/base/md/lg/xl` (`14/16/19/24/32px`); `.reader` `--reader-scale`; tablet full-width topbar; calm brass toggle; gold CTA; 56px search clear; hover only on fine pointers, touch keeps `:active`.
- **Storage Keys (guarded `localStorage`, versioned for T4 SQLite):**
  - `wonderbook.preferences.v1` (`src/storage/preferences.ts`): `{ readingLevel: 'explorer'|'scholar', textSize: 'regular'|'large'|'xlarge', setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1` (`src/content/explore.ts`): saved story IDs.
  - `wonderbook.read.v1` (`src/content/explore.ts`): finished story IDs, only grows (20s at stamp or first quiz answer).
  - `wonderbook.surprise.v1` (`src/content/explore.ts`): Surprise Me cycle IDs (shared with T-RECO1).
  - `wonderbook.stars.v1` (`src/content/explore.ts`): saved Quick Quiz story star IDs.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (`0.9 / 1 / 1.15 / 1.3 rem`).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }` so cold start cannot skip the 30s rest.
  - `wonderbook.notebook.v1`: current page; `wonderbook.notebook.migrated.v1`: migration flag; saved drawings in IndexedDB `wonderbook-notebook` (`pages`, 600px thumbs, max 60); `wonderbook.cards.v1`: Fact Cards JSON.
  - `wonderbook.readinglog.v1` (local-day seconds/profile, 30-day prune); `wonderbook.screentime.v1` (`{ limitMinutes, dateKey, usedSeconds }`; newer day resets, stored future day falls back to a fresh today).
- **Overlays & Back (`useOverlayHistory.ts`, `Modal.tsx`):** Stack closes one level per Back. `useBackExitGuard()` hints on 1st root Back, exits via `App.exitApp()`/`data-exit-requested` on 2nd in 2s. `Modal`: focus trap, Escape, backdrop-only tap, inert top-only. Full-screen uses left `<- Back`; dialogs a 56px X.
- **Photo Lightbox (`PhotoLightbox.tsx`, T5b-2):** Hero tap opens a dark Back-aware zoom plate (double-tap 2.5x, pinch 4x, clamped pan) with caption + credit.
- **Explore & Reader (`ExploreShelf.tsx`, `content/explore.ts`):** 12 Starter stories (Explorer 19px/Scholar 16px, facts, `Aa`); Discovery refreshes daily; word-start search; heart favorites; 56px Surprise Me; Days Old card; shelf tiles show `2 of 6` reads; 640px column; `photoFocus`, one Rex.
- **Quick Quiz (T6a/T-MASCOT1c):** 3 questions per story, why line on wrong pick, free shuffled retry, star on pick 3 with `celebrating` Rex + earcon.
- **Field Notebook (T9c-2):** autosave, 60 IndexedDB pages, Fact Cards optional drawing pageId, My entries picture or medallion, Keep drawing, two-tap delete.
- **Parents' Corner (`ParentsGate.tsx`, `ParentSetup.tsx`):** First-launch `ParentSetup` -> *Hand to Kid*. Math gate (30s rest) opens reading level, text size, 7-day Reading Log, Screen-Time Timer (Off/15/30/45m), Back-aware Privacy Policy/Attribution and two-step Reset (`wonderbook.*` + IndexedDB pages).
- **Reading Log & Timer (T11b/T-FIX10):** `useReadingTime` counts story-open seconds and shows Back-aware `TimeUp` after limit + 60s grace; extra time unlocks instantly; a future `dateKey` resets to today instead of locking the kid out.
- **Keep exploring (`relatedStories`):** Reader ends with 2 Back-aware next-read cards swapping story at top.
- **Days Old (T17):** `DaysOld.tsx` + `content/daysOld.ts`: local calendar math, 56px steppers, birthday fact, no saving, Back-aware.
- **Progress & Trophies (T-PROG1/2/3a/c/T-FIX11):** `progress.ts` 16 badges (`wonderbook.badges.v1`); gold star opens `MyTrophies.tsx`; `BadgeCelebration.tsx` shows one non-blocking Rex card with praise per badge.
