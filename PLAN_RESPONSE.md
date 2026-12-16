# Human / Gemini Approved Plan (Issue #11)

Approved plan for T-FIX5 (Native Double-Back Exit & allowBackup=false):
1. Set `android:allowBackup="false"` in `android/app/src/main/AndroidManifest.xml` (keep `INTERNET` for Play Billing and keep `AD_ID` `tools:node="remove"`).
2. Install `@capacitor/app@^8.0.0` and run `npx cap sync android`.
3. Add `src/platform/appExit.ts` that checks `Capacitor.isNativePlatform()` and dynamically imports `@capacitor/app` to call `App.exitApp()` on native Android (no-op on web). Also set a testable attribute or callback hook (e.g. `document.documentElement.dataset.exitRequested = 'true'` or test hook) only when exit is requested so Playwright can verify the 2nd-press exit path.
4. Wire `requestAppExit()` into `useBackExitGuard` `onExit` in `src/App.tsx` so the 1st root Back press shows the hint and the 2nd root Back press within `BACK_HINT_MS` exits immediately (not 3rd). Harden `useOverlayHistory.ts` cleanup so rapid open/close never leaves `programmaticBacks` or `overlayStack` unbalanced.
5. Verify `npm run verify:android`, `npm run typecheck`, `npm run build`, and dual-viewport Playwright tests (`phone` + `tablet`), then mark T-FIX5 Done in `TASKS.md`.
