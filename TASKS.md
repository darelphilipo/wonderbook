# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-NEW15a (New Look: The Quiz Opens as Its Own Page):** After T-NEW14c. Mockup `story.html` (`Quick quiz`). In the story, the quiz becomes one yellow box (`--accent-gold` with `--ink-on-gold` words): the heading `Quick quiz`, the line `3 questions. Win a star.` (the number comes from the story) and a dark blue `Start` button at least 56px high. A kid who has the star sees the star line kept today and the button says `Play again`. The button opens `QuickQuiz` in a `Modal` (`fullscreen`) with one round close button. This task moves the quiz and keeps its look inside. The question a kid is on, the answers and the order live above the page, so closing it, Back, or switching between the shorter and longer story keeps the place. The star is still saved on the last answer, before anything moves. `I read it!` stays in the story too. Back closes only the quiz, then the story. Change `e2e/quiz.spec.ts` with one helper `openQuiz(page)` in `e2e/helpers.ts` first. New full page rules: it joins the list in `e2e/design-rules.spec.ts`, gets its own Back test with a NEW BADGE card waiting, and nothing hides behind the bars or the badge card. Update the quiz lines in DESIGN_SYSTEM.md. If the time is short, finish the app part, write the Handoff line and leave the tests for the next run.
- [ ] **T-NEW15b (New Look: The Quiz Page):** After T-NEW15a. Mockup `quiz.html`. The page takes the dark color of the shelf. At the top: the round white close button, one bar for each question (yellow when reached) and a star. Below: the story photo in a circle, the question in white, centered, then the answers as white boxes at least 72px high and `--radius-lg`, with Rex thinking (`RexMascot`) below when there is room. After an answer a white sheet with a round top comes up from the bottom with the answer, the reason and `Next`. It never covers the right answer or the kid's pick: the page scrolls them clear of it. The right answer pops once (`--move`), a wrong one never shakes, and reduced motion means neither. Never show right or wrong by color alone, keep the marks used today. At 1200x640 and at 360x740 with Extra large text everything can be reached, with no words cut. On tablets the answers and the photo sit side by side. The last sheet has the star, `I read it!` when the story is not read yet, and `Play again`. Tests on both viewports: right, wrong, last answer, Play again, the longest question and answers, both looks with contrast 4.5 to 1 on the pixels.

## New Look, Later Steps (Do Not Pick)
> The owner looks at the app on a real phone at each STOP in `design/redesign/PLAN.md`, then moves the next group to `## Queue` with its full task text.
- **STOP 1** passed on the tablet. Still open on the phone: the clock in Parents' Corner, the sounds and the largest text size. Group B, Explore (T-NEW6 to T-NEW11) is in the Queue.
- **STOP 2**, after T-NEW11: phone and tablet check. The owner let T-NEW14 and T-NEW15 go first (December 28, 2026), because they change only parts inside a story.
- **Group C, Stories:** T-NEW12, T-NEW13, T-NEW16 and T-NEW17 wait for STOP 2.
- **Group D, My Trophies and the header:** T-NEW18 to T-NEW21.
- **Group E, the other tabs:** T-NEW22 to T-NEW26.
- **Group F, grown-ups and cleaning:** T-NEW27 to T-NEW29, then closed testing.

## Waiting for a Story Check (Do Not Pick)
> The owner moves the next one to `## Queue` after the stories before it are checked, with no blank line under that heading.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T12 [research]:** Do after T-CU2d, so there are packs to sell. Never lock a story that was already free in a released version. Build **Offline Expansion Pack Store** inside Parents' Corner: integrate a Capacitor Billing plugin on **Google Play Billing Library 8.0+ / 9.0** (`PendingPurchasesParams` enabled for one-time products, real purchase acknowledgment & restore flow), unlock **bundled-in-AAB** expansion packs locally (100% offline, zero CDN), show pack cards with exact article counts, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T16 [research]:** Do after T-CU2d, which writes the country stories. Build **World Explorer Map** (World Countries Pack centerpiece, 100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.

## Done

- [x] **T-NEW14c:** Keep exploring uses 3 heart-free shelf photo cards, sentence-case heading, phone wide + 2 beside, large text 1 per row, tablet 3 across; tests pass.
- [x] **T-NEW14b (New Look: Quick Facts and Photos in a Story):** Size it up is a shelf-dark box, Quick facts are soft boxes two across on tablets, More photos has a sentence-case heading and rounded corners; tests pass both views.
- [x] **T-NEW14a (New Look: Color Boxes in a Story):** Made Weird but true, Still a mystery and Word to know flat 22px color boxes with heading labels, no icons; pixel contrast, equal gaps and long-text tests pass on both viewports.
- [x] **T-SOUND3 (The Train Sound Matches Its Picture):** Renamed Train to Steam Train with a public-domain steam locomotive photo, removed its Maglev story link; clip tests pass on both viewports.
- [x] **T-NEW11 (New Look: Explore on Tablets):** Added tablet two-sided sticky Explore with 3 round actions, 2-across tiles/picks and 3-across shelf pages; tests pass.
- [x] **T-NEW10b (New Look: Search Results):** Search results are tall rows with photo, shelf ink, match line and no heart, two across on tablets; empty search ends in the yellow card; tests pass.
- [x] **T-NEW10a (New Look: The Search Page):** Added round Search stories button on Discovery opening its own search page with focused box, yellow card, Back and kept words, Show more and place.
- [x] **T-NEW9b (New Look: The Cannot Pick Card and the Order):** Added yellow `SurpriseCard` with Rex peeking, full-width search, home order with equal gaps; build, typecheck and both-viewport tests pass.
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
