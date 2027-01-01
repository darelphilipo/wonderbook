# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-LAYOUT (Fix What the App Pictures Show):** The plan is approved. Fix every real problem in `.autopilot/picture-problems.md`, on phone and tablet. The screens and the measuring are in `scripts/app-screens.mjs`, and `npx playwright test e2e/all-layouts.spec.ts --project=phone -g "<size>"` measures them all without an emulator. A layout that breaks gets a line in `CHECK` or a named test, so it cannot come back. `DeepSeek sees` lines are guesses: measure first, and a wrong one goes to `.autopilot/pictures-fine.txt`.

## Waiting for a Story Check (Do Not Pick)
> The owner moves the next one to `## Queue` after the stories before it are checked, with no blank line under that heading.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T16 [research]:** Build **World Explorer Map** (100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file. Before this is queued the owner decides if the map is free or a paid extra. If paid, it is one `extra` product in `src/content/store.ts`, kids see no trace of it until it is bought, and `Restore purchases` appears in Parents' Corner in the same run.

## Done

- [x] **T-FIX68 (Sounds Under My Trophies, One Tap One Job, Quiz Stops the Voice):** My Trophies stops Sound Lab; a tap outside `Aa` only closes it; the quiz stops Read Aloud; tests added.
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
