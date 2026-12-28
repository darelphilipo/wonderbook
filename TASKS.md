# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-PREP3a (Get Ready: Split the Explore List):** After T-PREP5b. Nothing a kid sees, hears or taps may change: every class, `data-` name, label, tab order, saved key and effect order stays, and no new behavior is added. `ExploreShelf.tsx` is over 850 lines. Move the list rules to `src/hooks/useExploreList.ts`: the search index, the filtered results, the matching sentences for the first 10 text matches, and how many cards show. The hook gets the query, shelf, favorites and reading level and gives back the shown results, the total, the matching lines, whether it is still loading, and a Show more function. Scroll keeping, story opening and history stay in `ExploreShelf.tsx`, untouched. Tests by name on both viewports (narrow with `-g`): `Show more`, `matching`, and one test that comes back from a story to the same scroll place. Then `node scripts/affected-tests.mjs`: its first list must be empty.
- [ ] **T-PREP3b (Get Ready: Split the Explore Grid):** After T-PREP3a. Nothing a kid sees, hears or taps may change: every class, `data-` name, label, tab order, saved key and effect order stays, and no new behavior is added. Move the story grid (the `shelf__grid` list, its gliding My favorites motion and the Show more button) from `ExploreShelf.tsx` to `StoryGrid.tsx`. It gets what it needs through props and uses the shared `StoryCard`. The layout effect that turns the motion off before the list swaps moves with it. Do not move any styles in this run. Tests by name on both viewports (narrow with `-g`): `Show more`, `heart`, and the My favorites motion test. Then `node scripts/affected-tests.mjs`: its first list must be empty.
- [ ] **T-PREP4a (Get Ready: Split Read Aloud Out of the Story):** After T-PREP3b. Nothing a kid sees, hears or taps may change: every class, `data-` name, label, tab order, saved key and effect order stays, and no new behavior is added. `ArticleReader.tsx` is over 870 lines. Move read aloud to `src/hooks/useStorySpeech.ts`: the speech items, the state that follows the voice, following the sentence on the page, the sound notice, and `toggleReadAloud`. Only `src/platform/readAloud.ts` still talks to the speech plugin, and the voice still stops when the story closes or changes, when the longer story opens and when the app is left. `I read it!` and the stamp stay where they are. Tests by name on both viewports (narrow with `-g`): the Read Aloud tests that play, pause, follow a sentence and close the story. Then `node scripts/affected-tests.mjs`: its first list must be empty.
- [ ] **T-PREP4b (Get Ready: Split the Story Top):** After T-PREP4a. Nothing a kid sees, hears or taps may change: every class, `data-` name, label, tab order, saved key and effect order stays, and no new behavior is added. Move the bar of `ArticleReader.tsx` (Back, Read Aloud, the heart, text size) to `StoryTools.tsx`, and the facts part (Quick facts and Size It Up) to `StoryFacts.tsx`. Plain props, no state moves. Everything about finishing a story stays in `ArticleReader.tsx`. Tests by name on both viewports (narrow with `-g`): `I read it`, and the reader bar tests on Back, the heart and text size. Then `node scripts/affected-tests.mjs`: its first list must be empty.
- [ ] **T-SOUND2b (My Body Sounds):** After T-PREP4b. If Wikimedia keeps answering that it is too busy, do not wait: leave a Handoff line, move this task to the end of the Queue and finish. Add 5 to 6 real recordings with `shelf: "body"` and the `story` id they fit, such as a heartbeat, a sneeze, a yawn, laughing and breathing. Follow CONTENT_RULES section 4 Audio. Skip a sound with no good free recording and name it in the summary, never use a stand-in that is something else. Set `alike` for any two that are hard to tell apart. List the new clips in the Done line, because the owner listens to every one. If the 22 minutes run short, finish the clips you have and leave a Handoff line.
- [ ] **T-SOUND2c (Wild Earth Sounds):** After T-SOUND2b, same way, 5 to 6 sounds with `shelf: "earth"`, such as thunder, rain, wind, a geyser and a volcano.
- [ ] **T-SOUND2d (How It Works Sounds):** After T-SOUND2c, same way, 5 to 6 sounds with `shelf: "machines"`, such as a rocket launch, a clock, a train and a wind turbine. Then check Sound Lab with all groups on phone and tablet.

## New Look, Later Steps (Do Not Pick)
> The owner looks at the app on a real phone at each STOP in `design/redesign/PLAN.md`, then moves the next group to `## Queue` with its full task text.
- **STOP 1**, after T-SFX1b: phone check, above all the bars, and listen to the sounds.
- **T-PREP3, T-PREP4 and T-PREP5** (each in two parts) are already in the Queue, because they change nothing a kid can see.
- **Group B, Explore:** T-NEW6 to T-NEW11.
- **Group C, Stories:** T-NEW12 to T-NEW17.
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

- [x] **T-PREP5b:** Moved Days Old and My stamps styles into `days-old.css` and `stamps.css` unchanged, imported after `trophies.css`; build, typecheck, named and affected tests pass.
- [x] **T-PREP5a:** Split `MyTrophies.tsx` into `TrophyLooks` and `TrophyBadges` with plain props; build, typecheck, named tests on both viewports and affected-tests pass.
- [x] **T-SFX1b:** Added `back` on Back/close, `space-open`/`planet` in Solar System with stop-on-close/mute/planet, quiet reading/Sound Lab rules and sound.spec tests; build, typecheck and tests pass.
- [x] **T-SFX1a:** Copied 15 new sfx, added 3-tap rotation, tab/right/star/badge/level-up sounds, win stop rules and credits copy; build and tests pass.
- [x] **T-FIX69:** Fixed 3 Priority #0 tests after T-NEW5 photo cards: hero CTA scope, trail fade with snap off, facts scoped to list; build, typecheck and named tests pass.
- [x] **T-NEW5:** Made shared `StoryCard` a 4:3+ photo card with fade text, white heart circle pop, yellow Read mark and no Read story link; updated docs and tests on both viewports.
- [x] **T-NEW4:** Rebuilt bottom bar and rail as flat card bars with bold/filled icons and a 64x34 phone or 68x44 rail yellow pill that grows in 200ms; build, typecheck and named tests pass.
- [x] **T-NEW3:** Ran step3-buttons for zero edges, scale press, round `.wb-btn` pills and flat medallions; checked both looks and updated DESIGN_SYSTEM 1/3/7; named tests pass.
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
