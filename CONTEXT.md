# WonderBook — Architecture & Context (< 120 lines)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families Policy). Museum / NatGeo Kids Field Guide aesthetic (`#FFFDF7` parchment default).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs:** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + low-contrast `Parents' Corner` lock.
- **Monetization:** Generous Free Starter + one-time Offline Expansion Packs + All-Access Lifetime Pass **bundled inside `.aab`** and unlocked locally via Google Play Billing Library `>= 8.0` (100% offline, zero CDN/server). Every purchase/restore/review/external link stays behind the Math/Birth-Year Parent Gate.

## Tech Stack & 2026 Android Baseline
- **Frontend:** Vite + React + TypeScript (`src/i18n/en.json` for all UI copy; `public/privacy.html` hosted on GitHub Pages).
- **Android Native:** Capacitor (`targetSdk 36`, `compileSdk 36`, AGP `>= 8.5.1`, NDK `>= r28`) + `@capacitor-community/sqlite >= 7.0.1` (16 KB ELF aligned; IndexedDB web fallback) + `@capacitor-community/text-to-speech` + `@capacitor/haptics`.
- **Manifest Compliance:** Explicitly strip `com.google.android.gms.permission.AD_ID` via `tools:node="remove"`; verified automatically in `build-aab.yml`.
- **Testing:** Playwright dual-viewport (`phone` `390x844`, `tablet` `1024x768`). Tier-1 `e2e/smoke.spec.ts` runs every push; full regression + debug APK runs every 5th push; signed `.aab` builds via `build-aab.yml`.

## Key Architectural Decisions
- **Real Media Only (Commercial-Safe):** Wikimedia Commons photos (`.webp`) and wildlife audio (`.ogg`) strictly filtered to `CC0` / `Public Domain` / `CC BY` / `CC BY-SA` (zero `NC`/`ND`, zero AI media).
- **No Press-and-Hold Gates:** Parents' Corner uses Birth-Year / Math verification.
- **Zero Accounts / Zero PII:** Local sibling profiles only; schema migrations must preserve stars, avatars, and drawings; Parents' Corner includes a Local Data Reset button.

- **Shell (T1a):** React 19 + Vite 7 with relative `base: './'` (one bundle for GitHub Pages + Capacitor WebView); `Atkinson Hyperlegible` is bundled via `@fontsource` (zero font CDN). `useOverlayHistory` pushes one history entry per overlay so Android/Browser Back closes it; React StrictMode stays off because dev double-mount would duplicate overlay entries.
- **Android Compliance (T1b-2):** `AndroidManifest.xml` strips `AD_ID` with `tools:node="remove"` (keeps `INTERNET`); `app/build.gradle` forces 16 KB alignment via `jniLibs.useLegacyPackaging = false` and accepts `-PversionCode` for CI AAB builds.
- **Compliance Guard (T1b-4):** `npm run verify:android` (`scripts/verify-android-compliance.mjs`) statically asserts SDK 36, `AD_ID` `tools:node="remove"`, `jniLibs.useLegacyPackaging = false`, AGP `>= 8.5.1`, and `@capacitor-community/sqlite >= 7.0.1` (warns, not fails, until T1b-3 installs it); no Gradle/SDK needed.
- **Android Shell (T1b-1):** Capacitor `8.4.0` (not 9.x — the 9.x CLI hard-requires Node >= 24 while CI is pinned to Node 22); its Android template already ships `compileSdk/targetSdk 36` + AGP `8.13.0`. `android/` is committed; build outputs, keystores and `cap sync` web assets are gitignored. Use `npm run android:sync`; `@capacitor-community/sqlite` must be `8.1.1` (peer `core >=8`).
- **Design System (T2b):** `src/styles/tokens.css` holds Storybook/Deep Space tokens + jewel accents; tabs use local `@phosphor-icons/react` duotone inside `.wb-medallion`, controls use tactile `.wb-btn`. Explore leads with `public/media/discovery/blue-marble.webp` (NASA PD, see `attribution.json`); `DiscoveryStory` uses `useOverlayHistory` for Back; Kid Mode has zero parent marketing copy.
- **Parent Setup (T3a):** First launch renders `ParentSetup` (Explorer 6–8 / Scholar 9–12 → *Hand to Kid*) instead of the tab shell; the choice persists in `src/storage/preferences.ts` under `wonderbook.preferences.v1` (guarded localStorage, versioned for the T4 SQLite migration).
- **Text Size (T3b-1):** Parents pick `regular|large|xlarge` in the same setup card; `applyTextSize()` sets `<html data-text-size>` and `src/styles/app.css` scales the rem baseline (16/18/20px + body 17/19/21px) so Kid Mode, overlays and the card all grow. Old saves without `textSize` load as `regular` — no wipe.
- **Parents' Corner settings (T3b-2):** `ParentsGate` takes `readingLevel`/`textSize` + `onPreferencesChange`; only after the math gate opens does `[data-parents-prefs]` render the same `.setup__level`/`.setup__size` controls (stacked on phone, two-up on tablet). App owns state so edits re-apply + persist instantly; purchase/restore/review CTAs belong behind this same gate.
- **Explore shelf (T5a):** Stories + shelf helpers live in `src/content/explore.ts` (12 kid-safe Starter stories, 3 jewel categories, `filterArticles`, Favorites under `wonderbook.favorites.v1`); `ExploreShelf` renders a `role="search"` bar, 2×2 category grid (4-up on tablet), story cards and a compact Back-aware reader. No photos yet — T14a supplies real CC0/CC BY `.webp` plates and T5b-2 adds zoom; T5b-3 adds TTS.
- **Reader tiers (T5b-1):** Every story in `src/content/explore.ts` ships `body` (Explorer) + `scholarBody` (Scholar); `readerBody()` picks one. The reader's `[data-reader-level]` toggle and `A−/A+` (`READER_FONT_SCALES` 0.9/1/1.15/1.3 rem) persist under `wonderbook.reader.v1` as `{level, scaleIndex, baseLevel}` — a grown-up level change in Parents' Corner changes `baseLevel` and clears the kid override instead of being silently ignored.
- **Overlay focus (T-FIX0a):** Every dialog (`DiscoveryStory`, `ArticleReader`, `ParentsGate`) focuses its own `.overlay__panel` (`tabIndex={-1}`, `focus({ preventScroll: true })`, `scrollTop = 0`) instead of the bottom close button, so tall stories never open top-clipped on real phones. `.overlay` pads with `env(safe-area-inset-top/bottom)` and the panel caps at `100dvh` minus those insets; smoke asserts panel focus + `scrollTop === 0` on phone and tablet.
- **Kid copy (T-FIX0b):** All Kid Mode strings in `src/i18n/en.json` (and the Starter story text in `src/content/explore.ts`) use short school-kid words and **zero em dashes**; `Parents' Corner`/setup keep adult wording. The shelf tile whose label is widest ("Everything" -> "All") now fits, and `.shelf-cat__label` clamps with ellipsis so no label slides under its count badge. Smoke statically walks `copy` + `STARTER_ARTICLES` for `—` and asserts the "All" tile label does not overflow on phone or tablet.

## Known Roadblocks & Gotchas
- **Closed Testing Gate:** Personal Play Console accounts need 12+ active testers opted in for 14 consecutive days before Production/Open Testing—upload first signed `.aab` right after `T5 + T14a + T11`.
- **Billing Testing:** Play Billing `>= 8.0` cannot be verified in debug builds or emulators—test via signed `.aab` on Play Console Internal Testing with License Testers.
- **Offline TTS & Audio:** Handle missing offline Android TTS voice packs gracefully and verify `.ogg` Opus playback on real Android WebView.
