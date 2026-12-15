# WonderBook Last Run Digest — Run #19
- **Timestamp (UTC):** 2026-12-15T12:33:57.591Z
- **Outcome:** `main` | **Duration:** 69s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M TASKS.md
 M e2e/smoke.spec.ts
 M src/content/explore.ts
```

## OpenCode Signal / Error Tail
```
    chore(autopilot): trim rate-limit cooldown from 2h to 30m
-- [ ] **T-FIX0e:** Move *The Honeybee Dance* story in `src/content/explore.ts` from the `space` shelf to `animals` (it currently shows a Space badge and planet medallion for a honeybee article).
 - [ ] **T-FIX0d:** Surface the bundled photo credits (author + license) in Parents' Corner from `public/media/articles/attribution.json` as non-clickable text, so every CC BY / CC BY-SA plate is attributed inside the app while Kid Mode stays link-free (feeds T11/T13).
 - [ ] **T-FIX1:** Harden `src/components/ParentsGate.tsx` math gate from single-digit addition to two-digit × single-digit multiplication (e.g., `12–19 × 3–8`) so ages 6–12 cannot casually bypass it, and upgrade `src/hooks/useOverlayHistory.ts` to a module-level overlay ID stack so nested overlays (e.g., ArticleReader -> Photo Lightbox) step back one level at a time instead of closing both. Add a nested-overlay `page.goBack()` E2E test.
 - [ ] **T-FIX2:** Refactor `src/styles/app.css` (currently ~1,468 lines) into clean feature stylesheets (`shell.css`, `setup.css`, `explore.css`, `parents.css`) imported in `main.tsx`, and split detailed feature tests out of `e2e/smoke.spec.ts` into `e2e/explore.spec.ts` and `e2e/parents.spec.ts` so `e2e/smoke.spec.ts` stays a fast (< 15s) 6–8 test critical-path smoke check.
 - [ ] **T4:** Build offline local storage layer (`@capacitor-community/sqlite` with IndexedDB fallback on web) supporting FTS5 article search, single bulk-transaction seeding (preventing cold-start ANRs on low-end phones), schema-safe migrations (never wiping stars/drawings), Starter seed data (25+ rich sample articles across Animals, Science & Space, World History), and local profile/stars tables.
← Edit TASKS.md
Index: TASKS.md
===================================================================
--- TASKS.md
+++ TASKS.md
@@ -23,8 +23,9 @@
 - [ ] **T13:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode) + expanded Wikipedia CC BY-SA 4.0 & media attribution modal.
 - [ ] **T14b:** Scale content pipeline (`scripts/build-expansion-packs.mjs`) to bundle 300–500 Explorer/Scholar articles across Starter + paid bundled Expansion Packs while keeping total `.aab` size safely under Play Store's 200 MB base limit.
 ## Done
+- [x] **T-FIX0e:** *The Honeybee Dance* now sits on the `animals` shelf with its animal badge/medallion; dual-viewport smoke (30 pass, 41.6s) checks it is filtered out of Space and shown in Animals.
 - [x] **T-FIX0c:** Every Explore card and the reader now open on a bundled real Wikimedia photo plate (12 CC0/PD/CC BY/CC BY-SA WebPs + `attribution.json`); dual-viewport smoke 30 pass (~46s), Back asserted.
 - [x] **T-UX1:** Story reader drops the per-story Explorer/Scholar row and follows the grown-up's global level, keeping only `A−/A+`; dual-viewport E2E (30 pass, 41.6s) asserts the tier and Back.
 - [x] **T2:** 56px one-tap Mute switch (persisted, `<html data-sound>`), native-only `@capacitor/haptics@8.0.2` taps, and a root double-tap-to-exit Back guard with a kid-simple hint; E2E 30 pass, 39.3s.
 - [x] **T1b-3:** Installed `@capacitor-community/sqlite@8.1.1` (sqlcipher-android 4.17.0) + native-only lazy `src/storage/sqliteBridge.ts`; `cap sync` registers it, `verify:android` 5/5 pass, web stays a no-op.
> build · deepseek-v4.1-flash-free
Done: **T-FIX0e**.
- Moved *The Honeybee Dance* from `space` to `animals` in `src/content/explore.ts`.
- Added dual-viewport smoke assertions: honeybee is absent from Space and visible under Animals.
- Verified: `npm run build`, `npm run typecheck`, `npx playwright test e2e/smoke.spec.ts` (30 passed, 2 skipped).
- Updated `TASKS.md` (moved to Done) and `CONTEXT.md`. No git commit or push.
```
