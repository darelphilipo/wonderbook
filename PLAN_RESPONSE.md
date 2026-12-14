# Human / Gemini Approved Plan (Issue #1)

# Approved Plan — T1b (Capacitor Android Shell + 2026 Baseline + SQLite Plugin)

## Architectural Decisions (Resolving All Open Questions)
1. **Commit `android/` to `main`:** Yes. Matches `build-apk.yml` and `build-aab.yml` (both run `npx cap sync android`). Zero impact on GitHub Pages (`deploy-pages.yml` only uploads `dist/`). Ignore build outputs (`android/.gradle/`, `android/build/`, `android/app/build/`, `android/local.properties`, `android/app/src/main/assets/public/`, `*.jks`, `*.keystore`).
2. **AGP, Gradle & NDK Pairing:** Keep Capacitor 9.2.0's generated AGP and Gradle wrapper versions as long as AGP `>= 8.5.1` (do **not** downgrade them). Pin `compileSdkVersion = 36` and `targetSdkVersion = 36` in `android/variables.gradle` (Java 21). Do **not** hardcode an exact `ndkVersion` patch string in `app/build.gradle`—WonderBook has no local C/C++ sources (only prebuilt `.so` AARs), and hardcoding an NDK patch can fail on GitHub `ubuntu-latest` runners if that exact patch isn't pre-installed.
3. **16 KB ELF Page Alignment:** Configure `packaging { jniLibs { useLegacyPackaging = false } }` inside `android/app/build.gradle` (modern AGP 8+ DSL) and verify `sqlcipher-android >= 4.6.1`.
4. **Permissions (`AndroidManifest.xml`):** Add `xmlns:tools="http://schemas.android.com/tools"` and `<uses-permission android:name="com.google.android.gms.permission.AD_ID" tools:node="remove" />`. **Keep** `android.permission.INTERNET` (required for `https://localhost` Capacitor WebView stability and `T12` Google Play Billing; Families Policy allows `INTERNET` while strictly forbidding `AD_ID` and data collection).
5. **Defer Unneeded Plugins & Assets:** Defer `@capacitor/haptics` to `T2`, `@capacitor-community/text-to-speech` to `T5`, and `@capacitor/assets` (custom icons/splash) to Phase 2 before Closed Testing.
6. **Skip `jeep-sqlite`:** Do **not** install `jeep-sqlite` (avoids sql.js WASM bloat and Vite copy hacks). Gate `@capacitor-community/sqlite` strictly behind `Capacitor.isNativePlatform()` so web/Playwright uses a clean native IndexedDB fallback in `T4`.

---

## Sub-Tasks to Queue in `TASKS.md` (Replace `T1b [plan]` with these 4 chunks)

- [ ] **T1b-1:** Install `@capacitor/core@9.2.0`, `@capacitor/android@9.2.0`, and `@capacitor/cli@9.2.0` (devDep). Create `capacitor.config.ts` (`appId: 'com.darelphilipo.wonderbook'`, `appName: 'WonderBook'`, `webDir: 'dist'`, `server: { androidScheme: 'https' }`). Run `npm run build` and `npx cap add android`, update `.gitignore` for Android build outputs/keystores/synced web assets, and add `"android:sync": "npm run build && npx cap sync android"` to `package.json`. Verify `npm run build`, `npm run typecheck`, and `npx playwright test e2e/smoke.spec.ts` pass.
- [ ] **T1b-2:** Harden Android Gradle & Manifest for 2026 Play Store baseline:
  - In `android/variables.gradle`: ensure `compileSdkVersion = 36` and `targetSdkVersion = 36` (keep Capacitor 9's AGP/Gradle if `>= 8.5.1`).
  - In `android/app/build.gradle`: add `packaging { jniLibs { useLegacyPackaging = false } }` inside `android { ... }`, and support optional `-PversionCode` (`versionCode project.hasProperty('versionCode') ? project.property('versionCode').toInteger() : 1`).
  - In `android/app/src/main/AndroidManifest.xml`: add `xmlns:tools="http://schemas.android.com/tools"` on `<manifest>` and `<uses-permission android:name="com.google.android.gms.permission.AD_ID" tools:node="remove" />`. Keep `INTERNET`.
  - Verify `npm run build`, `npm run typecheck`, `npx cap sync android`, and `e2e/smoke.spec.ts` pass.
- [ ] **T1b-3:** Install `@capacitor-community/sqlite@9.0.0` (no `jeep-sqlite`). Create `src/storage/sqliteBridge.ts` exporting a lazy, native-only helper (`isNativeSqliteAvailable()`, `openNativeDb(dbName)`, and a no-op `runPendingMigrations()` hook ready for `T4`) gated strictly behind `Capacitor.isNativePlatform()` so zero native code runs in web/Playwright. Run `npx cap sync android` and verify `npm run build`, `npm run typecheck`, and `e2e/smoke.spec.ts` pass.
- [ ] **T1b-4:** Create `scripts/verify-android-compliance.mjs` and add `"verify:android": "node scripts/verify-android-compliance.mjs"` to `package.json`. The script statically verifies: (1) `compileSdkVersion >= 36` and `targetSdkVersion >= 36` in `android/variables.gradle`, (2) `AD_ID` `tools:node="remove"` in `AndroidManifest.xml`, (3) `useLegacyPackaging = false` in `android/app/build.gradle`, and (4) `@capacitor-community/sqlite >= 7.0.1` in `package.json`. Run `npm run verify:android`, update `CONTEXT.md` (<= 3 bullets), and delete `PLAN_RESPONSE.md`.

## Execution Rules
- Never edit `.github/workflows/`.
- Keep `vite.config.ts` `base: './'` unchanged.
- Do not add SQLite tables, FTS5 seed data, haptics, TTS, or billing UI yet (those remain in `T2`, `T4`, `T5`, `T12`).
