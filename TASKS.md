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
- [ ] **T12 [research]:** Do after T-CU2d, so there are packs to sell. Never lock a story that was already free in a released version. Build **Offline Expansion Pack Store** inside Parents' Corner: integrate a Capacitor Billing plugin on **Google Play Billing Library 8.0+ / 9.0** (`PendingPurchasesParams` enabled for one-time products, real purchase acknowledgment & restore flow), unlock **bundled-in-AAB** expansion packs locally (100% offline, zero CDN), show pack cards with exact article counts, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T16 [research]:** Do after T-CU2d, which writes the country stories. Build **World Explorer Map** (World Countries Pack centerpiece, 100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.

## Done

- [x] **T-TOPICS (Search: Topics to Tap):** Search shows `Or tap a topic` with 8 round chips that fill the box and show results from the top without opening the keyboard; phone and tablet tests pass.
- [x] **T-NEW29b (New Look: Clean the Rules):** Merged section 0 into DESIGN_SYSTEM.md, removed old-look and redesign process lines, synced AGENTS/CONTEXT/README, build passes.
- [x] **T-NEW29a (New Look: Clean the Styles):** Removed dead edge/lip/old-alias tokens, glossy medallion vars, unused classes (old buttons, header rests, reader scholar/fact-card) and zero-shadow lines; CSS stays 30.25 KB gzip, nothing changes visually.
- [x] **T-NEW28c (New Look: The Photo Viewer):** Photo viewer now has a black page, flat round white X and arrows, white caption on the dark fade and steady arrows on every photo.
- [x] **T-NEW28b (New Look: Time's Up and Who Is Reading?):** Time's Up is one calm flat color with sleepy Rex and a yellow next step; the reader picker has flat white tiles with each reader's round picture and level ring.
- [x] **T-NEW28a (New Look: First Setup and the Parent Gate):** Parent Setup and the Parent Gate use the flat white look with round switches, a pinned Hand to Kid button and Rex waving.
- [x] **T-NEW27c (New Look: Parents' Corner Rows, Part 2):** Reading log, Privacy and photo credits, Rate on Google Play and red Reset this device now open as rows/pages, with `ParentsGate.tsx` under 400 lines.
- [x] **T-NEW27b (New Look: Parents' Corner Rows, Part 1):** Readers, text/sound/voice and Parent PIN open in shared rows with live setting lines and Back-aware full pages.
- [x] **T-CLEANUP:** Merged progress, quiz, recommend, trophies and days-old specs into `e2e/explore.spec.ts` (12 to 7 spec files); explore spec 157 pass on phone + tablet.

## Manual Play Console Checklist (Owner Only — Do Not Pick in Autopilot)
- [x] **P-CONTENT (Automated):** No manual review. Every 10 new stories get their own review run in T14a-4 that checks them against their source, and `npm run build` runs the validator and fact check on every run.
- [x] **P-QA1 (After T-POLISH3b is Done):** Apply patch 2 from `~/wonderbook-patches/2-design-rules-test.patch` to add `e2e/design-rules.spec.ts`, then commit and push it. Claude: remind the owner when T-POLISH3b is in Done.
- [ ] **P0a:** Create Play Console app listing (Target Audience: Ages 6–8 & 9–12), reserve package ID, enroll in Play App Signing, and configure release keystore secrets in GitHub (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
- [ ] **P0b:** Complete Play Console Payments Profile + India RBI **BillDesk KYC verification** so international IAPs are enabled.
- [ ] **P0c:** Link live Privacy Policy (`https://darelphilipo.github.io/wonderbook/privacy.html`) in Play Console Store Listing & Data Safety form (declare zero data collected/shared).
- [ ] **P1 (Right after T14a-5, T14a-5b, T11d and T-PHOTO1c):** Trigger `build-aab.yml`, upload first signed `.aab` to **Closed Testing**, and onboard **15–16 Android testers** (staying above the 12-tester floor for 14 consecutive days) while `T4` & `T7a` are built. Device check: open a story, then My Trophies, press hardware Back twice and the app stays open.
- [ ] **P-PRICE (Before the first release that has the new shelves):** Decide which of the four new shelves (My Body, Wild Earth, How It Works, Kids Around the World) are free and which are paid packs.
- [ ] **P2 (After T12):** Create real one-time IAP SKUs in Play Console and test purchase + restore on a real Android device via **Internal Testing** with License Testers.
- [ ] **P-SCALE (Before planning more than 60 stories or any Expansion Pack):** Decide the content source with Claude: keep fetching from Wikipedia with `scripts/fetch-starter-sources.mjs`, or switch to a Kiwix Simple Wikipedia download for text plus Commons for full-size photos and licenses. Signs it is time: a few hundred articles planned, slow fetches or Wikimedia rate limits, or a need to build content offline.
