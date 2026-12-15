# WonderBook Last Run Digest — Run #17
- **Timestamp (UTC):** 2026-12-15T07:55:17.670Z
- **Outcome:** `main` | **Duration:** 150s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/smoke.spec.ts
 M src/components/ExploreShelf.tsx
 M src/content/explore.ts
 M src/i18n/en.json
 M src/styles/app.css
```

## OpenCode Signal / Error Tail
```
- **Compliance Guard (T1b-4):** `npm run verify:android` (`scripts/verify-android-compliance.mjs`) statically asserts SDK 36, `AD_ID` `tools:node="remove"`, `jniLibs.useLegacyPackaging = false`, AGP `>= 8.5.1`, and `@capacitor-community/sqlite >= 7.0.1` (warns, not fails, until T1b-3 installs it); no Gradle/SDK needed.
$ ls -la .autopilot/ 2>/dev/null; echo "---PLAN_RESPONSE---"; cat PLAN_RESPONSE.md 2>/dev/null; echo "---REGRESSION---"; cat .autopilot/regression-failures.md 2>/dev/null; echo "---REVIEW---"; cat .autopilot/review-fixes.md 2>/dev/null
| 2026-12-15 04:57 | #12 | 188s | no | yes | n/a | APPROVE | pass | fail | checkpoint |
    fix(ux-vet): fix artifact upload path and add 3-model rate-limit fallback
1429-}
  timeout: 30_000,
  expect: { timeout: 5_000 },
    timeout: 120_000,
+ * shelf. Nothing is fetched at runtime: stories ship in the bundle, so this
  * works with the radio off. The compact reader is Back-aware and carries A−/A+
  * text sizes only; the reading level comes from the grown-up's setup, so no
  * Explorer / Scholar row eats the top of the phone screen. Photo zoom and Read
  * Aloud arrive in T5b-2 / T5b-3.
> build · deepseek-v4.1-flash-free
$ cd /home/runner/work/wonderbook/wonderbook && npm run build >/tmp/build.log 2>&1 && tail -2 /tmp/build.log; npm run typecheck 2>&1 | tail -2; wc -l CONTEXT.md; grep -n "T-UX1" TASKS.md
dist/assets/index-qmlyyLO_.js                                      325.97 kB │ gzip: 99.37 kB
✓ built in 3.22s
> tsc --noEmit
38 CONTEXT.md
27:- [x] **T-UX1:** Story reader drops the per-story Explorer/Scholar row and follows the grown-up's global level, keeping only `A−/A+`; dual-viewport E2E (30 pass, 41.6s) asserts the tier and Back.
**T-UX1 shipped.** Reading level is now global; the per-story toggle row is gone.
**What changed**
- `src/components/ExploreShelf.tsx`: reader renders `readerBody(article, readingLevel)` from global prefs, drops the Explorer/Scholar button group, keeps only `A−/A+`, and exposes `data-reader-tier` for tests.
- `src/content/explore.ts`: `ReaderSettings` is now `{ scaleIndex }`; old saves carrying `level`/`baseLevel` still load and keep their text size (no wipe).
- `src/styles/app.css`: removed the ~60 lines of unused tier-button CSS.
- `src/i18n/en.json`: removed the now-unused tier labels (Kid copy stays em-dash-free).
- `e2e/smoke.spec.ts`: parent-gate test now proves a level change flows into the reader (Scholar body, no tier row); reader test covers no toggle, 56px `A−/A+`, size persistence, and `page.goBack()` on phone + tablet.
**Verification**
- `npm run typecheck` pass
- `npm run build` pass
- `npx playwright test e2e/smoke.spec.ts` → **30 passed, 2 project-skips, 41.6s**
**Docs:** `CONTEXT.md` bullet updated (38 lines), `README.md` Explore description updated, `T-UX1` moved to Done in `TASKS.md`. No schema, native plugin, or workflow changes; nothing committed.
```
