# T-REVIEW10: The Android App

## Findings

### 1. The manifest asks for the INTERNET permission although the app never uses the network
- **How bad:** Small
- **Sure:** Proven
- **Where:** `android/app/src/main/AndroidManifest.xml:41`, all screens, both viewports
- **Steps:** 1. Read the manifest permission list. 2. Open every screen in `scripts/app-screens.mjs` while aborting every request that is not to `127.0.0.1` (network cut). 3. Watch blocked requests and console errors.
- **Happens:** The manifest declares `android.permission.INTERNET`. The network-cut run over all 32 screens (SCREENS and MORE_SCREENS) made zero requests to any outside address, blocked=[] and console errors=[]. A source search finds only attribution URLs stored as text in JSON and the Play Store page address in `src/platform/rateApp.ts`. No runtime code fetches a remote URL.
- **Should:** A 100% offline app should not request the network capability unless a native dependency really needs it. Remove the INTERNET permission (or document the exact dependency that requires it). The Play Families gate in `.github/workflows/build-aab.yml` also never checks for extra permissions, so it would not catch this or a future plugin permission.
- **Proof:** `grep uses-permission android/app/src/main/AndroidManifest.xml` shows INTERNET and BILLING. Throwaway `e2e/zz-review.spec.ts` cut test: `blocked=[] failed=[] console=[] errors=[]` after opening every screen.
- **Likely cause:** Capacitor's default Android manifest includes INTERNET for the development server, and it was kept for release.

### 2. Backup rules do not exclude local data from Android 12+ device-to-device transfer, while the privacy policy says data never leaves the device
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** `android/app/src/main/AndroidManifest.xml:5-11`, `public/privacy.html:95-98`
- **Steps:** 1. Read the `<application>` tag in the manifest. 2. Check `android/app/src/main/res/xml/` for backup rules. 3. Compare with the privacy policy.
- **Happens:** The app sets only `android:allowBackup="false"`. There is no `android:dataExtractionRules` and no `android:fullBackupContent` file. Target SDK is 36 (`android/variables.gradle:4`). On Android 12 and newer, `allowBackup="false"` stops cloud backup but does not stop device-to-device transfer, so the local SQLite database copy and WebView localStorage (nickname, PIN hash, drawings, reading log) can be copied to a new phone. `public/privacy.html:95-98` says "None of this local data ever leaves your device."
- **Should:** Add `android:dataExtractionRules="@xml/data_extraction_rules"` with both `<cloud-backup>` and `<device-transfer>` excluded (for example domain root and database), or change the privacy policy to say Android device-to-device transfer may copy local data. AGENTS.md says promises match the app and all progress is stored locally.
- **Proof:** Manifest has `android:allowBackup="false"` only; `ls android/app/src/main/res/xml` shows only `file_paths.xml`; no `dataExtractionRules` or `fullBackupContent` appears anywhere in `android/`.
- **Likely cause:** Capacitor generated the manifest with `allowBackup="false"` before Android 12 introduced separate data extraction rules.

### 3. Date and reading timer listen only to WebView visibility, unlike sound and Read Aloud which also listen to native app state
- **How bad:** Wrong or confusing
- **Sure:** Not proven
- **Where:** `src/hooks/useReadingTime.ts:142-170`, `src/App.tsx:526-536`, compare `src/platform/appHidden.ts:1-35`
- **Steps:** 1. Read how sound and Read Aloud learn that the app left the screen. 2. Read how the reading timer and Today's Discovery learn the same thing. 3. Note the comment in `appHidden.ts` that Android can miss the page event.
- **Happens:** Sound (`sound.ts`, `soundLab.ts`, `soundLabName.ts`) and Read Aloud (`readAloud.ts`) use `onAppHidden`, which listens to both `visibilitychange` and the native `appStateChange` event. The reading timer and Today's Discovery refresh only listen to `document.visibilitychange` (and window `focus`). If Android misses the WebView page event after hours in the background, the timer can count a capped 30 second background step on return and Today's Discovery can keep yesterday's pick, because neither gets the native wake/sleep signal.
- **Should:** Date refresh and timer pause/resume should use the same `onAppHidden` plus a return-from-background signal (native `appStateChange` isActive true), so they behave like sound and Read Aloud after a long background stay. The existing T-FIX40/T-FIX50 fixes cover date rollover when visibility fires.
- **Proof:** No Android device runs here, so this is from code comparison only. `appHidden.ts:4` says "Android can miss the page event, so the native app state is used too."
- **Likely cause:** Sound and Read Aloud were moved to `appHidden.ts` later, while the timer and discovery refresh kept their older `visibilitychange` listeners.

## Checked and fine
- Permissions and plugins: manifest declares INTERNET, BILLING, and `AD_ID` with `tools:node="remove"`; plugin manifests add only `android.permission.VIBRATE` from `@capacitor/haptics` and a `TTS_SERVICE` query from text-to-speech; app, sqlite and native-purchases add no permissions. BILLING is needed for the support card. AD_ID is stripped. (INTERNET is finding 1.)
- No internet request: source search found no runtime remote fetch; all 32 screens opened under a full network cut with zero blocked external requests, zero console errors and zero screen errors. Attribution URLs in `public/media/**/attribution.json` are text only. Built `dist` URL scan was not run because `dist` is not in the repo and no production build was made in this review.
- Android Back on every screen in `scripts/app-screens.mjs`: ran a throwaway phone test over all 32 screens in SCREENS and MORE_SCREENS calling `page.goBack()` once after opening. URL stayed on `http://127.0.0.1:4173/` and the app stayed rendered on all 32 (never left the app). One layer closed each time: shelf closed to Explore, story closed to Explore, quiz closed to story, photo lightbox closed to story, Trophies closed, Parents' Corner closed to the Trophies panel underneath, Solar System closed to its shelf, Guess the Sound closed to Sound Lab, My Saves and Fact Card closed to Notebook. Home Back stayed on Explore via the root guard. Tablet Back was not repeated, the overlay history code has no viewport branch.
- Coming back after hours, sound and Read Aloud: `onAppHidden` stops win sounds and Solar System opening (`sound.ts`), Sound Lab clips (`soundLab.ts`), Sound Lab animal name timers (`soundLabName.ts`), and pauses Read Aloud (`readAloud.ts` pauseIfPlaying). The reading timer flushes, clears its anchor and stops ticking on hidden, then re-anchors and re-reads the saved day on visible/focus (`useReadingTime.ts`). Today's Discovery refreshes on visible/focus (`App.tsx`). Days Old and Time's Up midnight issues were already reported in T-REVIEW6 and T-REVIEW9 and were not repeated. (The visibility-only gap is finding 3.)
- Backup: `allowBackup="false"` is set, so cloud backup is off; no backup XML is needed for cloud backup. The Android 12+ device-to-device gap is finding 2.
- AAB build: `compileSdkVersion = 36` and `targetSdkVersion = 36` in `android/variables.gradle`; AGP 8.13.0; `jniLibs.useLegacyPackaging = false` for 16 KB; release build type has no `debuggable` true and no debug signing config, `minifyEnabled false` with default proguard files; `versionCode` comes from `-PversionCode=${github.run_number}` which increases on each workflow run; the `sed` line in `build-aab.yml` matches nothing because `versionCode` is an expression, but the `-PversionCode` property already sets the growing number, so the result is correct; the gate checks no AD_ID, target SDK >= 36, Billing >= 8 and 16 KB alignment; upload keystore is removed in an always step.

## Not checked
- Built `dist` URL scan: `dist` is not checked in and a production build was not run within the time cap; source scan plus runtime network-cut test were used instead.
- Real Android behavior for backup transfer, native appStateChange timing and `gradlew bundleRelease`: no Android SDK or emulator runs here, so these were reviewed from configuration and code only.
- Read Aloud audio and Android system bar drawing: fonts and audio cannot be heard here and Android bars cannot be drawn here.

## Finished
