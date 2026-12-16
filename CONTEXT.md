# WonderBook — Architecture & Context (< 80 lines, < 6 KB)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families Policy). Museum / NatGeo Kids Field Guide aesthetic (`#FFFDF7` parchment default).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (gated in `src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + low-contrast `Parents' Corner` lock. Only shipped tabs render in Kid Mode (`Explore` + `Field Notebook` today).
- **Monetization:** Free Starter + one-time Offline Expansion Packs + Lifetime Pass **bundled inside `.aab`** and unlocked locally via Play Billing `>= 8.0` (100% offline, zero CDN). All purchase/restore/review/external links stay behind the Math/Birth-Year Parent Gate.
- **Copy & Media Rules:** US school-kid English, **zero em dashes (`—`)** in Kid Mode (`src/i18n/en.json` + stories). Real Wikimedia/NASA photos (`.webp`) and wildlife audio (`.ogg`) strictly `CC0` / `PD` / `CC BY` / `CC BY-SA` (zero `NC`/`ND`, zero AI media).

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TypeScript (`base: './'`, React StrictMode off so `useOverlayHistory` never double-pushes). Local `@fontsource` Atkinson Hyperlegible + `@phosphor-icons/react` duotone icons.
- **Native:** Capacitor `8.4.0` (Node 22 CI; `compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy dynamic import in `src/storage/sqliteBridge.ts`; `jniLibs.useLegacyPackaging = false` for 16 KB alignment), `@capacitor/haptics@8.0.2`, `@capacitor/app@8.1.2`.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, sets `allowBackup="false"`. Verified by `npm run verify:android` and `build-aab.yml`.
- **Testing & CI:** Playwright `phone` (`390x844`), `tablet` (`1024x768`), `tablet-wide` (`1280x800`). `e2e/smoke.spec.ts` runs every push; full regression + rolling APK + Firebase Test Lab Robo crawl run every 5th push or native change.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** Split into `tokens.css`, `theme.css`, `shell.css`, `setup.css`, `explore.css`, `parents.css` (imported in `main.tsx`). Edge-to-edge safe areas use `--wb-safe-*` aliases over Capacitor 8's `--safe-area-inset-*`. Native `sqliteBridge.openNativeDb()` creates/reuses its connection idempotently before `open()`, so cold-start #2+ never skips `createConnection()`.
- **Storage Keys (guarded `localStorage`, versioned for T4 SQLite):**
  - `wonderbook.preferences.v1` (`src/storage/preferences.ts`): `{ readingLevel: 'explorer'|'scholar', textSize: 'regular'|'large'|'xlarge', setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1` (`src/content/explore.ts`): saved story IDs.
  - `wonderbook.read.v1` (`src/content/explore.ts`): opened story IDs for Surprise Me unread picks, reset after all 12 are read.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (`0.9 / 1 / 1.15 / 1.3 rem`).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }` so close/reopen or cold start cannot skip the 30s rest.
  - `wonderbook.notebook.v1` (`FieldNotebook.tsx`): `{ paper, strokes[] }` autosaved drawing page; `wonderbook.cards.v1`: `{ version, cards[] }` saved Fact Cards.
- **Overlays & Back (`src/hooks/useOverlayHistory.ts`, `src/components/Modal.tsx`):** Module-level overlay ID stack closes nested dialogs one level per Back press. `useBackExitGuard()` shows `copy.app.backHint` on 1st root Back and calls `src/platform/appExit.ts` (`App.exitApp()` on native; `<html data-exit-requested="true">` on web) on 2nd press within 2s. `Modal` (`fullscreen` | `dialog`) handles focus trap, opener restore, Escape, pointer-down+up backdrop-only tap close, and pinned `.modal__bar` + `.modal__body`; stacked modals hand Escape/Tab to the topmost only.
- **Photo Lightbox (`PhotoLightbox.tsx`, T5b-2):** Reader hero tap opens a dark Back-aware zoom plate (double-tap 2.5x, pinch 4x, clamped pan, resets 1x) with parchment caption + credit.
- **Explore & Reader (`ExploreShelf.tsx`, `content/explore.ts`):** 12 Starter stories with bundled 800×533 `.webp` plates, Explorer + Scholar bodies, Quick Facts, `Aa` popover; `Today's Discovery` rotates daily by local date across Earth + 12 stories and refreshes past local midnight. Search matches word starts only in the active level body plus title/hook/facts/glossary. Favorites share one Heart icon (`wonderbook.favorites.v1`); 56px Surprise Me opens a random unread story (`wonderbook.read.v1`) and is Back-aware. Every overlay is Back-aware via `useOverlayHistory`.
- **Field Notebook (T9a/T9b-1):** `FieldNotebook.tsx` canvas page: 6 colors, light sketch pencil, 3 brushes, eraser, fill bucket, 4 paper tones, Undo, debounced autosave, Back-aware "New card" confirm; Back-aware Fact Card form (title, Speed/Size bars, habitat, fun fact) saves to `wonderbook.cards.v1`; My Entries list + 2-step delete wait on T9b-2.
- **Parents' Corner (`src/components/ParentsGate.tsx`, `ParentSetup.tsx`):** First launch runs `ParentSetup` -> *Hand to Kid*. Unlock requires a two-digit × two-digit math gate (`ParentsGate`) with a 30s rest persisted in `wonderbook.gate.v1`, then reveals reading level, text size, and a collapsed `<details data-parents-credits>` plain-text attribution list (13 plates, zero links).
- **Audio & Mascot:** `src/platform/sound.ts` preloads 9 local MP3 earcons (`public/media/sfx/`, 60ms throttle, mute-guarded); header `.sound-toggle` is 56px high-contrast brass. `src/components/RexMascot.tsx` renders `public/media/mascot/rex-*.webp` (`teaching` in facts, `magnifying` in empty search, `peeking` over Word to know; `celebrating` waits on T6).
- **Keep exploring (`relatedStories`):** Reader ends with 2 Back-aware next-read cards (shelf fill; pack `related` unused by Starter stories yet) swapping story at top.
- **Days Old (T17):** `DaysOld.tsx` + `content/daysOld.ts`: local calendar math, 56px steppers, birthday fact, no saving, Back-aware.
