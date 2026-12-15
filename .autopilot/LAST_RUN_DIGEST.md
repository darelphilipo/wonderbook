# WonderBook Last Run Digest — Run #13
- **Timestamp (UTC):** 2026-12-15T05:48:51.818Z
- **Outcome:** `main` | **Duration:** 176s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M TASKS.md
 M e2e/smoke.spec.ts
 M src/components/DiscoveryStory.tsx
 M src/components/ExploreShelf.tsx
 M src/components/ParentsGate.tsx
 M src/styles/app.css
```

## OpenCode Signal / Error Tail
```
$ ls -la .autopilot/ 2>/dev/null; echo "---PLAN_RESPONSE---"; ls -la PLAN_RESPONSE.md 2>/dev/null; echo "---regression---"; cat .autopilot/regression-failures.md 2>/dev/null | head -50; echo "---review-fixes---"; cat .autopilot/review-fixes.md 2>/dev/null | head -50
429-  display: grid;
  timeout: 30_000,
  expect: { timeout: 5_000 },
    timeout: 120_000,
## Queue
- [ ] **T-FIX0b:** Simplify all Kid Mode strings in `src/i18n/en.json` to the simplest school-kid English with zero fluff (rename "Everything" -> "All" so the text stops clipping behind the count badge, trim taglines/blurbs, keep Parents' Corner adult-friendly) and remove **all em dashes (`—`)** from `src/i18n/en.json` (4) and `src/content/explore.ts` (2).
- [ ] **T-FIX0c:** Add a real photo hero slot to `ExploreArticle` story cards and the top of `ArticleReader` (bundled Wikimedia `.webp` placeholders ready for `T14a`).
- [ ] **T-FIX1:** Harden `src/components/ParentsGate.tsx` math gate from single-digit addition to two-digit × single-digit multiplication (e.g., `12–19 × 3–8`) so ages 6–12 cannot casually bypass it, and upgrade `src/hooks/useOverlayHistory.ts` to a module-level overlay ID stack so nested overlays (e.g., ArticleReader -> Photo Lightbox) step back one level at a time instead of closing both. Add a nested-overlay `page.goBack()` E2E test.
- [ ] **T-FIX2:** Refactor `src/styles/app.css` (currently ~1,468 lines) into clean feature stylesheets (`shell.css`, `setup.css`, `explore.css`, `parents.css`) imported in `main.tsx`, and split detailed feature tests out of `e2e/smoke.spec.ts` into `e2e/explore.spec.ts` and `e2e/parents.spec.ts` so `e2e/smoke.spec.ts` stays a fast (< 15s) 6–8 test critical-path smoke check.
- [ ] **T1b-3:** Install `@capacitor-community/sqlite@8.1.1` (peer `core >=8`; ships `sqlcipher-android 4.17.0`; no `jeep-sqlite`); create `src/storage/sqliteBridge.ts` exporting lazy native-only `isNativeSqliteAvailable()`, `openNativeDb(dbName)`, and no-op `runPendingMigrations()` gated behind `Capacitor.isNativePlatform()`. Verify `npx cap sync android` + build + typecheck + smoke.
- [ ] **T2:** Extend `useOverlayHistory` (exists in `src/hooks/useOverlayHistory.ts`) with optional double-tap-to-exit guard, global 1-tap Mute button, and `@capacitor/haptics` feedback; keep `e2e/smoke.spec.ts` < 45s.
35 CONTEXT.md
> build · deepseek-v4.1-flash-free
Done. Shipped **T-FIX0a** (split out of the oversized T-FIX0 per the Step 1 chunk rule).
## What changed
**Top-clipped dialogs fixed** — the bottom close button was being focused on open, which scrolled tall overlays down and cut off the title:
- `src/components/DiscoveryStory.tsx`, `src/components/ExploreShelf.tsx` (`ArticleReader`), `src/components/ParentsGate.tsx`: each panel now gets `ref` + `tabIndex={-1}`, `scrollTop = 0`, and `focus({ preventScroll: true })` on open. Parents' gate no longer auto-focuses the answer field (that popped the Android keyboard), and resets to the top when the sum unlocks the settings.
- `src/styles/app.css`: `.overlay` pads with `env(safe-area-inset-top/bottom)`, the panel caps at `100dvh` minus those insets, adds `overscroll-behavior: contain`, and only shows a gold focus ring for keyboard focus.
- `e2e/smoke.spec.ts`: new dual-viewport test **"every dialog opens at the top with its panel focused"** asserts panel focus, `scrollTop === 0`, and the title is inside the panel for Discovery story, ArticleReader, and Parents' gate.
## Verification
- `npm run build` ✅ (includes `tsc`)
- `npm run typecheck` ✅
- `npx playwright test e2e/smoke.spec.ts` ✅ **26 passed, 2 viewport-skips** (46.2s), including Back-close paths
## Bookkeeping
- `TASKS.md`: T-FIX0 split into **T-FIX0a (Done)**, **T-FIX0b** (kid English + 6 em dashes still in `en.json`/`explore.ts`), **T-FIX0c** (hero photos) at the queue head.
- `CONTEXT.md`: one bullet on overlay focus/safe-area behavior (35 lines total).
- `README.md` untouched (bug fix, not a new user-facing feature).
- `PLAN_RESPONSE.md` kept: its T1b-3 and T2 work is still queued, so it can't be deleted yet.
- No `git commit`/`git push`; edits left unstaged for CI.
```
