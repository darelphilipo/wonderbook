# Approved Plan — Unblock Native Plugins (T1b-3 & T2)

Both native plugin installs below are explicitly pre-approved for Capacitor 8.4.0 (do NOT pause at the Complexity Gate for T1b-3 or T2):

1. **T1b-3 (SQLite plugin):**
   - Install `@capacitor-community/sqlite@8.1.1` (matches `@capacitor/core@8.4.0`, bundles 16 KB aligned `sqlcipher-android >= 4.6.1`; do NOT install `jeep-sqlite`).
   - Create `src/storage/sqliteBridge.ts` exporting lazy, native-only `isNativeSqliteAvailable()`, `openNativeDb(dbName)`, and a no-op `runPendingMigrations()` hook gated strictly behind `Capacitor.isNativePlatform()`.
   - Run `npx cap sync android`, `npm run verify:android`, `npm run build`, `npm run typecheck`, and `npx playwright test e2e/smoke.spec.ts`.

2. **T2 (Haptics + Mute + Back exit guard):**
   - Install `@capacitor/haptics@8.0.0` (or latest `8.x` matching `@capacitor/core@8.4.0`), wrapped behind a safe `Capacitor.isNativePlatform()` helper so web/Playwright is a clean no-op.
   - Add global 1-tap Mute toggle (persisted locally) and double-tap-to-exit guard on root Back press.
   - Delete `PLAN_RESPONSE.md` once both `T1b-3` and `T2` are moved to Done.
