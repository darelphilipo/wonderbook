# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-REVIEW10 (The Android App):** Review only, change nothing. Follow `.autopilot/review/README.md`. Read the code only, since no Android runs here. `android/app/src/main/AndroidManifest.xml`, `MainActivity.java`, `android/app/build.gradle`, `variables.gradle`, `capacitor.config.ts`, `src/platform/` and `src/hooks/useOverlayHistory.ts`. 1) Permissions: each one is needed, AD_ID is taken out, and nothing else comes in through a plugin. 2) No request to the internet: search the built `dist` files for addresses, and run the app with the network cut and every screen opened. 3) Android Back on every screen in `scripts/app-screens.mjs`, by `page.goBack()`: one level each time, and never out of the app from a deep page. 4) Coming back after hours in the background: date, timer, sound and Read Aloud. 5) Backup rules: what Android may copy to the cloud, and whether `public/privacy.html` says the same. 6) What `build-aab.yml` builds: version code grows, the release build has no debug setting, and target and compile SDK are 36.
- [ ] **T-REVIEW11 (Every Screen in Every Size):** Review only, change nothing. Follow `.autopilot/review/README.md`. Write one throwaway test that opens every screen in `scripts/app-screens.mjs` at 360x640, 360x740 with Extra large text, 844x390, 1024x768, 1200x640, 1500x940 and 950x1500, in Day and Space, with a 32px top and 64px bottom Android strip on tablets. Measure on each: 1) nothing wider than the page, 2) no button under 56px, 3) no two buttons over each other, 4) no button under a bar or outside the screen, 5) no word cut off or broken in the middle, 6) no text under 4.5:1, measured on real pixels as in `.autopilot/research/T10b.md`, 7) no photo box more than 1.5 times taller than wide on tablets. Use `CHECK` in `app-screens.mjs` where it already does this. Check each hit by looking at a screenshot before you call it Proven.
- [ ] **T-REVIEW12 (Words, Promises and Help for All):** Review only, change nothing. Follow `.autopilot/review/README.md`. 1) Read every word in `src/i18n/en.json`: hard words for a 6 year old, mistakes, em dashes, two names for one thing, a number next to a full stop and another number, one and many (`1 stories`). For each, say where a kid sees it. 2) Each promise in `public/privacy.html`, `README.md` and Parents' Corner is true in the code: what is saved, where, how to delete it, no ads, works offline. 3) Every photo, sound, font and library in the app has its credit in the credits page, with the right license: compare the files with the lists by a script. 4) A screen reader: every button has a name, pictures have fitting alt text, pop-ups say their title, and focus goes into a pop-up and returns after closing. Test on every screen with axe and the keyboard.

## Waiting for a Story Check (Do Not Pick)
> The owner moves the next one to `## Queue` after the stories before it are checked, with no blank line under that heading.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T16 [research]:** Build **World Explorer Map** (100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file. Before this is queued the owner decides if the map is free or a paid extra. If paid, it is one `extra` product in `src/content/store.ts`, kids see no trace of it until it is bought, and `Restore purchases` appears in Parents' Corner in the same run.

## Done

- [x] **T-REVIEW9 (Parents' Corner):** Report in `.autopilot/review/T-REVIEW9.md`.
- [x] **T-REVIEW8 (Readers and Saved Data):** Report in `.autopilot/review/T-REVIEW8.md`.
- [x] **T-REVIEW7 (Field Notebook):** Report in `.autopilot/review/T-REVIEW7.md`.
- [x] **T-REVIEW6 (Solar System and Days Old):** Report in `.autopilot/review/T-REVIEW6.md`.
- [x] **T-REVIEW5 (Sound Lab, Guess the Sound and Top 10):** Report in `.autopilot/review/T-REVIEW5.md`.
- [x] **T-REVIEW4 (Quiz, Points and Badges):** Report in `.autopilot/review/T-REVIEW4.md`.
- [x] **T-REVIEW3 (The Story Page):** Report in `.autopilot/review/T-REVIEW3.md`.
- [x] **T-REVIEW2 (Explore, Shelves and Search):** Report in `.autopilot/review/T-REVIEW2.md`.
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
