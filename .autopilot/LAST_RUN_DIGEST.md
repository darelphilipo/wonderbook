# WonderBook Last Run Digest — Run #23
- **Timestamp (UTC):** 2026-12-15T16:04:06.049Z
- **Outcome:** `main` | **Duration:** 115s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M TASKS.md
 M src/main.tsx
 M src/styles/app.css
?? src/styles/setup.css
?? src/styles/shell.css
```

## OpenCode Signal / Error Tail
```
- **Compliance Guard (T1b-4):** `npm run verify:android` (`scripts/verify-android-compliance.mjs`) statically asserts SDK 36, `AD_ID` `tools:node="remove"`, `jniLibs.useLegacyPackaging = false`, AGP `>= 8.5.1`, and `@capacitor-community/sqlite >= 7.0.1` (warns, not fails, until T1b-3 installs it); no Gradle/SDK needed.
$ ls -la .autopilot/ 2>/dev/null; echo "--- regression-failures ---"; cat .autopilot/regression-failures.md 2>/dev/null || echo "MISSING"; echo "--- review-fixes ---"; cat .autopilot/review-fixes.md 2>/dev/null || echo "MISSING"; echo "--- PLAN_RESPONSE ---"; cat PLAN_RESPONSE.md 2>/dev/null || echo "MISSING"
--- regression-failures ---
  timeout: 30_000,
  expect: { timeout: 5_000 },
    timeout: 120_000,
  throw new Error('WonderBook root container is missing from index.html');
- **Timeout:** no | **Rate Limited:** no | **Tokens:** n/a
620:.gate__error {
.gate__error {
--- TASKS.md
+++ TASKS.md
@@ -24,8 +24,9 @@
 - [ ] **T13:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode) + expanded Wikipedia CC BY-SA 4.0 & media attribution modal.
 - [ ] **T14b:** Scale content pipeline (`scripts/build-expansion-packs.mjs`) to bundle 300–500 Explorer/Scholar articles across Starter + paid bundled Expansion Packs while keeping total `.aab` size safely under Play Store's 200 MB base limit.
 ## Done
+- [x] **T-FIX2a-1:** Extracted `shell.css` + `setup.css` from `app.css` (with their tablet media rules) and imported them in `main.tsx`; smoke 14/14 pass.
 - [x] **T-FIX2b:** Split detailed tests into `e2e/explore.spec.ts` + `e2e/parents.spec.ts` with shared helpers; 7-test dual-viewport smoke runs in 14.2s (all 34 pass).
 - [x] **T-FIX1:** Parents' gate now asks two-digit × single-digit multiplication; `useOverlayHistory` keeps an overlay ID stack so nested overlays step Back one level at a time.
 - [x] **T-FIX0d:** Parents' Corner lists all 12 bundled photo credits (title, author, license) as plain non-clickable text; dual-viewport smoke (32 pass, 54.6s) asserts credits and Back.
 - [x] **T-FIX0e:** *The Honeybee Dance* now sits on the `animals` shelf with its animal badge/medallion; dual-viewport smoke (30 pass, 41.6s) checks it is filtered out of Space and shown in Animals.
> build · deepseek-v4.1-flash-free
Completed the first small chunk of **T-FIX2a** (split oversized CSS refactor per the Complexity Gate):
- Created `src/styles/shell.css` (app shell, header, tabs, panels, overlays, toast, shell tablet rules).
- Created `src/styles/setup.css` (Parent Setup + tablet setup rules).
- Removed those sections from `src/styles/app.css`; left `parents` + `explore` for **T-FIX2a-2**.
- Updated `src/main.tsx` imports.
- Verified all CSS rules were preserved exactly (only the tablet media query was split per feature sheet).
- Updated `CONTEXT.md` (1 bullet) and `TASKS.md` (split into `T-FIX2a-2`, recorded `T-FIX2a-1` in Done).
- `README.md` unchanged (CSS-only refactor, no user-facing change).
Validation:
- `npm run build` ✅
- `npm run typecheck` ✅
- `npx playwright test e2e/smoke.spec.ts` ✅ 14/14 passed on phone + tablet.
No git commit/push performed.
```
