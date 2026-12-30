# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-NEW28c (New Look: The Photo Viewer):** After T-NEW28b. `PhotoLightbox.tsx` and `lightbox.css`: a black page, a round X and round arrows as elsewhere, and the caption in white on the dark fade. Room for the caption is kept from the start, so the arrows never jump when it arrives. Zoom, swipe and credits stay. Every feature, word, `data-` name, handler and saved value stays unless this task says so. Colors, sizes and moves come from tokens, in both looks. Tests: arrows stay in the same place on every photo of a story, first and last photo, a tall photo is never cut, 390x844, 1200x640 and turning, and Back closes only the viewer.
- [ ] **T-NEW29a (New Look: Clean the Styles):** After T-NEW28c. Nothing looks different after this task. Delete tokens, classes and CSS lines nothing uses any more (gold edges, `--lip-*`, `--edge*` at 0, glossy medallion parts, old header rests). Look for each name in `src/` and `e2e/` before it goes, one CSS file at a time, and save after each. Stop when time runs short and write what is left in the Handoff line. Then set the CSS limit in `.size-limit.json` to the real size plus 1 KB, never higher than today. Every feature, word, `data-` name, handler and saved value stays unless this task says so. Colors, sizes and moves come from tokens, in both looks. Tests: take pictures of Explore, a story, My Trophies, Sound Lab, Top 10 and the Notebook at 390x844 and 1024x768 before and after, in both looks, and compare them: no difference.
- [ ] **T-NEW29b (New Look: Clean the Rules):** After T-NEW29a. Words only, no app code. DESIGN_SYSTEM.md says how the app looks now: join section 0 with the rest, delete lines about the old look, keep every lesson paid for on a real phone or tablet, and keep it shorter than today. In AGENTS.md drop the lines that only spoke about doing the redesign (T-NEW, T-PREP and T-SFX) and fix places that moved. CONTEXT.md loses `Moved so far` and `Still old` and stays under 80 lines and 6 KB. Check that README.md tells the truth. `npm run build` passes.

## Waiting for a Story Check (Do Not Pick)
> The owner moves the next one to `## Queue` after the stories before it are checked, with no blank line under that heading.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T12 [research]:** Do after T-CU2d, so there are packs to sell. Never lock a story that was already free in a released version. Build **Offline Expansion Pack Store** inside Parents' Corner: integrate a Capacitor Billing plugin on **Google Play Billing Library 8.0+ / 9.0** (`PendingPurchasesParams` enabled for one-time products, real purchase acknowledgment & restore flow), unlock **bundled-in-AAB** expansion packs locally (100% offline, zero CDN), show pack cards with exact article counts, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T16 [research]:** Do after T-CU2d, which writes the country stories. Build **World Explorer Map** (World Countries Pack centerpiece, 100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.

## Done

- [x] **T-NEW28b (New Look: Time's Up and Who Is Reading?):** Time's Up is one calm flat color with sleepy Rex and a yellow next step; the reader picker has flat white tiles with each reader's round picture and level ring.
- [x] **T-NEW28a (New Look: First Setup and the Parent Gate):** Parent Setup and the Parent Gate use the flat white look with round switches, a pinned Hand to Kid button and Rex waving.
- [x] **T-NEW27c (New Look: Parents' Corner Rows, Part 2):** Reading log, Privacy and photo credits, Rate on Google Play and red Reset this device now open as rows/pages, with `ParentsGate.tsx` under 400 lines.
- [x] **T-NEW27b (New Look: Parents' Corner Rows, Part 1):** Readers, text/sound/voice and Parent PIN open in shared rows with live setting lines and Back-aware full pages.
- [x] **T-NEW27a (New Look: The Top of Parents' Corner):** Week chart shared with the reading log, plus reading level and timer as wide round switches with a dark blue picked part.
- [x] **T-NEW26b (New Look: Fact Cards and My Saves):** Fact card form, My saves (`DrawingViewer` split out) and stamp picker now use the flat white look with rounded photos, round choices and drawing mascot.
- [x] **T-NEW26a (New Look: The Notebook on Tablets):** Tablet tools now fill one dark blue panel beside the page, all groups open, round buttons and fixed actions.
- [x] **T-NEW25b (New Look: Tools and Their Choices):** Phone Notebook now has six round tool tabs in the dark box with a yellow picked tool, one white choice row showing only that tool's colors, brush sizes behind a size button, papers or stamp plus Change, keeping last choices and size checks.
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
