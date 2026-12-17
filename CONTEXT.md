# WonderBook — Architecture & Context (< 80 lines, < 6 KB)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families Policy). Museum / NatGeo Kids Field Guide aesthetic (`#FFFDF7` parchment default).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (gated in `src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + low-contrast `Parents' Corner` lock. Only shipped tabs render in Kid Mode (Explore + Field Notebook).
- **Monetization:** Free Starter + one-time Offline Expansion Packs + Lifetime Pass **bundled inside `.aab`** and unlocked locally via Play Billing `>= 8.0` (100% offline, zero CDN). All purchase/restore/review/external links stay behind the Math/Birth-Year Parent Gate.
- **Copy & Media Rules:** US school-kid English, **zero em dashes (`—`)** in Kid Mode (`src/i18n/en.json` + stories). Real Wikimedia/NASA photos (`.webp`) and wildlife audio (`.ogg`) strictly `CC0` / `PD` / `CC BY` / `CC BY-SA` (zero `NC`/`ND`, zero AI media).

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TypeScript (`base: './'`, StrictMode off so `useOverlayHistory` never double-pushes). Local `@fontsource` Atkinson Hyperlegible + `@phosphor-icons/react` duotone icons.
- **Native:** Capacitor `8.4.0` (Node 22 CI; `compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy dynamic import in `src/storage/sqliteBridge.ts`; `jniLibs.useLegacyPackaging = false` for 16 KB alignment), `@capacitor/haptics@8.0.2`, `@capacitor/app@8.1.2`.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, sets `allowBackup="false"`. Verified by `npm run verify:android` and `build-aab.yml`.
- **Testing & CI:** Playwright `phone` (`390x844`), `tablet` (`1024x768`), `tablet-wide` (`1280x800`). `e2e/smoke.spec.ts` runs every push; full regression + APK + Test Lab crawl every 5th push or native change. `@axe-core/playwright` WCAG AA + heading/alt gates run in smoke and tablet-wide.
- **Artifact Gate (`scripts/check-android-artifacts.mjs`):** `npm run verify:artifacts` checks `.so` STORED 16 KB ZIP/ELF alignment and budgets (<30 MB APK, <180 MB AAB).
- **Lighthouse Gate (`scripts/audit-lighthouse.mjs`):** `npm run audit:lighthouse` serves `dist/` and gates phone + tablet on Perf >=90, A11y >=95, CLS <0.1 (Playwright Chromium or `CHROME_PATH`).

## Active Architecture & State Keys
- **Styles (`src/styles/`):** `tokens/theme/shell/setup/explore/parents.css`. Edge-to-edge safe areas use `--wb-safe-*` over Capacitor 8 `--safe-area-inset-*`. Kid Mode type uses only `--text-sm/base/md/lg/xl` (`14/16/19/24/32px`, 14px floor); `.reader` scales them with `--reader-scale`.
- **Storage Keys (guarded `localStorage`, versioned for T4 SQLite):**
  - `wonderbook.preferences.v1` (`src/storage/preferences.ts`): `{ readingLevel: 'explorer'|'scholar', textSize: 'regular'|'large'|'xlarge', setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1` (`src/content/explore.ts`): saved story IDs.
  - `wonderbook.read.v1` (`src/content/explore.ts`): opened story IDs for Surprise Me, reset after all 12 are read.
  - `wonderbook.stars.v1` (`src/content/explore.ts`): saved Quick Quiz story star IDs.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (`0.9 / 1 / 1.15 / 1.3 rem`).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }` so cold start cannot skip the 30s rest.
  - `wonderbook.notebook.v1` (`FieldNotebook.tsx`): `{ paper, strokes[] }` autosaved drawing page; `wonderbook.cards.v1`: `{ version, cards[] }` saved Fact Cards.
  - `wonderbook.readinglog.v1` (local-day seconds/profile, 30-day prune); `wonderbook.screentime.v1` (`{ limitMinutes, dateKey, usedSeconds }`, backward-clock guard).
- **Overlays & Back (`useOverlayHistory.ts`, `Modal.tsx`):** Overlay ID stack closes nested dialogs one level per Back. `useBackExitGuard()` shows back hint on 1st root Back, exits via `App.exitApp()`/`data-exit-requested` on 2nd in 2s. `Modal`: focus trap, opener restore, Escape, backdrop-only tap; stacked dialogs keep `aria-modal` + inert only on top.
- **Photo Lightbox (`PhotoLightbox.tsx`, T5b-2):** Hero tap opens a dark Back-aware zoom plate (double-tap 2.5x, pinch 4x, clamped pan) with caption + credit.
- **Explore & Reader (`ExploreShelf.tsx`, `content/explore.ts`):** 12 Starter stories (`.webp` plates, Explorer 19px + Scholar 16px bodies, Quick Facts, `Aa` popover); `Today's Discovery` rotates daily by local date and refreshes past midnight. Search matches word starts in active level body + title/hook/facts/glossary. Shared Heart favorites; 56px Surprise Me opens a random unread story. All overlays Back-aware. Reader prose/facts/glossary cap 640px centered; facts match body weight; optional `photoFocus` (blue-whale); one Rex (glossary peek); quiz 3-across on tablet; modal scrollbar thin.
- **Quick Quiz (T6a/T-MASCOT1c):** 3 questions per story, why line on a wrong pick, free shuffled retry, local star on pick 3 with `celebrating` Rex + earcon.
- **Field Notebook (T9a/T9b):** Canvas: 6 colors, sketch pencil, 3 brushes, eraser, fill bucket, 4 papers, Undo, autosave, Back-aware New card confirm & Fact Card form (`wonderbook.cards.v1`); `MyEntries.tsx` lists cards newest first with 56px two-tap delete.
- **Parents' Corner (`ParentsGate.tsx`, `ParentSetup.tsx`):** First launch `ParentSetup` -> *Hand to Kid*. Math gate (30s rest in `wonderbook.gate.v1`) opens reading level, text size, 7-day Reading Log, Screen-Time Timer (Off/15/30/45m), closed photo credits, Back-aware Privacy Policy and Attribution dialogs, and two-step Reset (clears `wonderbook.*`).
- **Reading Log & Timer (T11b):** `useReadingTime` counts story-open seconds locally and shows Back-aware `TimeUp` after limit + 60s grace; extra time in Parents' Corner unlocks instantly.
- **Audio & Mascot:** `src/platform/sound.ts` preloads local MP3 earcons (60ms throttle, mute-guarded); header `.sound-toggle` is 56px brass. `RexMascot.tsx` uses `rex-*.webp` poses.
- **Keep exploring (`relatedStories`):** Reader ends with 2 Back-aware next-read cards (shelf fill; pack `related` unused by Starter stories yet) swapping story at top.
- **Days Old (T17):** `DaysOld.tsx` + `content/daysOld.ts`: local calendar math, 56px steppers, birthday fact, no saving, Back-aware.
