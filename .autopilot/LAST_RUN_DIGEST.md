# WonderBook Last Run Digest — Run #5
- **Timestamp (UTC):** 2026-12-14T18:36:51.169Z
- **Outcome:** `main` | **Duration:** 45s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** n/a
- **Review:** APPROVE | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M TASKS.md
 M android/app/build.gradle
 M android/app/src/main/AndroidManifest.xml
```

## OpenCode Signal / Error Tail
```
| Date (UTC) | Run | Duration | Timeout | RateLimit | Tokens | Review | Build | Smoke E2E | Outcome |
Step 0 complete: no `regression-failures.md`, no `review-fixes.md`, no `PLAN_RESPONSE.md`, no research files. Nothing in `In Progress`. Next queue item is **T1b-2** — a small, 3-file Android config hardening chunk (no schema, no new plugin). Let me inspect the current state.
} catch(Exception e) {
**Step 0 findings:** No `.autopilot/regression-failures.md`, no `review-fixes.md`, no `PLAN_RESPONSE.md`, no research files. `In Progress` was empty. Picked the next queue item, **T1b-2** — a 2-file config chunk (no schema, no new plugin, well under the 5-file gate).
 - [ ] **T14b:** Scale content pipeline (`scripts/build-expansion-packs.mjs`) to bundle 300–500 Explorer/Scholar articles across Starter + paid bundled Expansion Packs while keeping total `.aab` size safely under Play Store's 200 MB base limit.
 ## Done
+- [x] **T1b-2:** Hardened Android baseline: SDK 36 confirmed, `useLegacyPackaging = false` + `-PversionCode` support in `build.gradle`, and manifest strips `AD_ID` via `tools:node="remove"` while keeping `INTERNET`.
 - [x] **T1b-1:** Capacitor Android shell committed (`capacitor.config.ts`, `android/`, `android:sync`); uses Capacitor 8.4.0 so CI's Node 22 works — its template already ships SDK 36 + AGP 8.13.0.
 - [x] **T1a:** Vite/React/TS web shell — i18n copy, self-hosted Atkinson font, parchment 4-tab phone+tablet layout, Back-aware Parents' gate, dual-viewport smoke (10 pass).
 ---
> build · deepseek-v4.1-flash-free
$ git status --short; echo '---'; wc -l CONTEXT.md
M CONTEXT.md
 M TASKS.md
 M android/app/build.gradle
 M android/app/src/main/AndroidManifest.xml
---
27 CONTEXT.md
## Done — T1b-2: Harden Android Gradle & Manifest
**Implemented:**
- `android/app/build.gradle` — `packaging { jniLibs { useLegacyPackaging = false } }` (16 KB ELF alignment) and `versionCode project.hasProperty('versionCode') ? … : 1` so CI's `-PversionCode` works while the local default stays `1`.
- `android/app/src/main/AndroidManifest.xml` — added `xmlns:tools` and `<uses-permission android:name="com.google.android.gms.permission.AD_ID" tools:node="remove" />`; `INTERNET` kept.
- `android/variables.gradle` — already `compileSdkVersion`/`targetSdkVersion = 36`; AGP `8.13.0` already ≥ 8.5.1 (verified, unchanged).
- `TASKS.md` — T1b-2 moved to **Done**; `CONTEXT.md` — one architecture bullet (27 lines).
**Verification:** `npm run typecheck` ✅ · `npm run build` ✅ · `npx cap sync android` ✅ · `npx playwright test e2e/smoke.spec.ts` → **10 passed, 2 skipped**. Manifest XML well-formed. No UI/overlay changes, so no new `page.goBack()` assertion was required.
**README:** skipped — Android config hardening is not user-facing.
Not touched: `.github/workflows/`, `RUN_LOG.md`, `.autopilot/state.json`. Nothing committed or pushed — edits left unstaged for CI Verify.
```
