# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-FIX68 (Audio Leaks Over Overlays, `Aa` Popover Double-Tap Race, & Read Aloud During Quiz):** Fix three state/audio/overlay UX bugs across Sound Lab and the Story Reader. **Required file changes:** (1) **Sound Lab audio & spoken-name leak (`src/App.tsx`, `src/platform/soundLab.ts`, `src/platform/soundLabName.ts`):** Call `stopSoundLab()` inside `openTrophies` (`App.tsx:376`), `openParents` (`App.tsx:362`), and `openReaders` (`App.tsx:368`) so Sound Lab stops whenever an overlay opens over it. In `src/platform/soundLab.ts`, add a lightweight `onStopSoundLab(listener)` hook invoked inside `stopSoundLab()`, and register `clearPendingName(true)` from `src/platform/soundLabName.ts`—this guarantees any call to `stopSoundLab()` (including mute, tab switch, overlay open, and `ReaderSwitcher.tsx:112`) also cancels a spoken animal name and its 3-second fallback timer while keeping `soundLabName.ts` out of the main JS bundle. (2) **`Aa` text-size popover outside-tap double-action & history race (`src/components/ReaderSizeControl.tsx:33-45`):** Replace the bare `document` `pointerdown` close with a transparent dismiss backdrop (or absorb the outside-tap click when dismissing `Aa`) so tapping `← Back`, `Quick Quiz`, `Make a fact card`, or a photo while `Aa` is open only closes `Aa` first instead of firing both `window.history.back()` and the button underneath in one tap. Keep Escape and hardware Back behavior intact (`T-FIX25`). (3) **Read Aloud talking over Quick Quiz (`src/hooks/useStorySpeech.ts:115-119`, `src/components/ArticleReader.tsx`):** Pass `quizOpen` into `useStorySpeech` and stop Read Aloud when `quizOpen` becomes `true` (matching the existing `factCardOpen` effect), while leaving photo lightbox behavior unchanged. (4) **Tests (`e2e/sound-lab.spec.ts`, `e2e/story.spec.ts`, `e2e/read-aloud.spec.ts`, phone + tablet):** Verify that (a) opening My Trophies or Parents' Corner from Sound Lab immediately stops active sound playback and any pending spoken animal name; (b) tapping `← Back` or `Quick Quiz` while the `Aa` popover is open closes only `Aa` and keeps the story open with clean Back history; and (c) opening Quick Quiz while Read Aloud is playing stops the narration.


## Waiting for a Story Check (Do Not Pick)
> The owner moves the next one to `## Queue` after the stories before it are checked, with no blank line under that heading.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T16 [research]:** Build **World Explorer Map** (100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file. Before this is queued the owner decides if the map is free or a paid extra. If paid, it is one `extra` product in `src/content/store.ts`, kids see no trace of it until it is bought, and `Restore purchases` appears in Parents' Corner in the same run.

## Done

- [x] **T-FIX67 (Stop Celebration Popup & Confetti Re-Firing):** Drawing dismisses an open Notebook card first; confetti plays once per card; fill and stamp taps dismiss too; tests pass.
- [x] **T-LAYOUT (Fix What the App Pictures Show):** Cleared saved stars/badges between picture screens; large-tablet starred quiz measured fine, test added.
- [x] **T-REVIEW12 (Words, Promises and Help for All):** Report in `.autopilot/review/T-REVIEW12.md`.
- [x] **T-REVIEW11 (Every Screen in Every Size):** Report in `.autopilot/review/T-REVIEW11.md`.
- [x] **T-REVIEW10 (The Android App):** Report in `.autopilot/review/T-REVIEW10.md`.
- [x] **T-REVIEW9 (Parents' Corner):** Report in `.autopilot/review/T-REVIEW9.md`.
- [x] **T-REVIEW8 (Readers and Saved Data):** Report in `.autopilot/review/T-REVIEW8.md`.
- [x] **T-REVIEW7 (Field Notebook):** Report in `.autopilot/review/T-REVIEW7.md`.
- [x] **T-CLEANUP:** Merged progress, quiz, recommend, trophies and days-old specs into `e2e/explore.spec.ts` (12 to 7 spec files); explore spec 157 pass on phone + tablet.

## Manual Play Console Checklist (Owner Only — Do Not Pick in Autopilot)
- [x] **P-CONTENT (Automated):** No manual review. Every 10 new stories get their own review run in T14a-4 that checks them against their source, and `npm run build` runs the validator and fact check on every run.
- [x] **P-QA1 (After T-POLISH3b is Done):** Apply patch 2 from `~/wonderbook-patches/2-design-rules-test.patch` to add `e2e/design-rules.spec.ts`, then commit and push it. Claude: remind the owner when T-POLISH3b is in Done.
- [ ] **P0a:** Create Play Console app listing (Target Audience: Ages 6–8 & 9–12), reserve package ID, enroll in Play App Signing, and configure release keystore secrets in GitHub (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
- [ ] **P0b:** Complete Play Console Payments Profile + India RBI **BillDesk KYC verification** so international IAPs are enabled.
- [ ] **P0c:** Link live Privacy Policy (`https://darelphilipo.github.io/wonderbook/privacy.html`) in Play Console Store Listing & Data Safety form (declare zero data collected/shared).
- [ ] **P1 (Right after T14a-5, T14a-5b, T11d and T-PHOTO1c):** Trigger `build-aab.yml`, upload first signed `.aab` to **Closed Testing**, and onboard **15–16 Android testers** (staying above the 12-tester floor for 14 consecutive days) while `T4` & `T7a` are built. Device check: open a story, then My Trophies, press hardware Back twice and the app stays open.
- [x] **P-PRICE (Decided Dec 30, 2026):** All 198 stories, both looks and every feature of the first release are free, with a support card in Parents' Corner. Only new things made later may be paid.
- [ ] **P2 (After T12b, needs P0b and one uploaded `.aab` that has T12b in it):** In Play Console create three one-time products with these exact ids: `support_small`, `support_medium` and `support_large` (for example $1.99, $4.99 and $9.99, with lower prices for India). Until they are active the app shows no card. The card also needs a reader with 10 stories read, so read 10 first when you test it. Then add yourself as a License Tester and check on a real phone: buy, cancel, buy the same one again, and open Parents' Corner offline. In the store listing say `Every story in the app today is free`, never that everything will always be free, and check the Data safety form again.
- [ ] **P-SCALE (Before planning more than 60 stories or any Expansion Pack):** Decide the content source with Claude: keep fetching from Wikipedia with `scripts/fetch-starter-sources.mjs`, or switch to a Kiwix Simple Wikipedia download for text plus Commons for full-size photos and licenses. Signs it is time: a few hundred articles planned, slow fetches or Wikimedia rate limits, or a need to build content offline.
