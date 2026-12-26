# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-WHY1 (Quick Facts and Quiz Answers That Teach):** In many older stories the Quick facts only say a story sentence again, and the quiz `Why:` lines only say the answer again. Work through `content/repeat-todo.txt` from the top, 10 stories per run, finishing one story before the next. For each story: (1) rewrite only the `facts` that `factOnlyRepeats` in `scripts/validate-content.mjs` finds, following **Facts Add Something New** in `CONTENT_RULES.md`: one short sentence in Explorer words with something true from that story's file in `content/sources/` that is not in `body`, `size_it_up` or `weird_but_true`. Search that one file for a few words, never print all of it. (2) Rewrite only the `because` lines that `whyOnlyRepeats` finds, following **Why Means Why**: a how, a why or a detail from `body`. (3) Check that every quiz answer can still be found in `body` or `facts`. Then take the story id out of the list. No em dashes, and change nothing else in a story. Run `npm run build` at the end. Keep this task in In Progress with a Handoff line `Stories left: <n>.` until the list is empty, then move it to Done in the same run.

## Waiting for a Story Check (Do Not Pick)
> The owner moves the next one to `## Queue` after the stories before it are checked, with no blank line under that heading.
- [ ] **T-CU2a-REST (Four My Body Stories Without a Photo):** `smell`, `digestion`, `laughing` and `growing-taller` have saved facts but no good main photo yet. The owner names a photo for each before this moves to the Queue.
- [ ] **T-CU2c (Write: How It Works, 30 Stories):** Do after T-CU2b. Same steps and Handoff line as T-CU2b, for `mega-machines`. Accidental invention and kid inventor stories must say plainly which parts are legend.
- [ ] **T-CU2d (Write: Kids Around the World, 40 Stories):** Do after T-CU2c. Same steps and Handoff line as T-CU2b (with `/40`), for `world-wonders-countries`, following the T-CU0 respect and photo rules. Every country story has its `If you were a kid in ...` part.
- [ ] **T-SOUND2 (Grow Sound Lab to 24 to 30 Sounds):** Do after the My Body, Wild Earth and How It Works stories are checked. Sound Lab has 8 animal calls. Add real recordings that fit stories we have, in parts, one part per run, writing a Handoff line after each. Part a, no new clips: `sounds.json` and `src/content/sounds.ts` only know `animal` and a habitat, so let a sound also belong to `My Body`, `Wild Earth` or `How It Works` (labels from `shelves.ts`, shown under the habitat groups, a group with no sounds is hidden), and let it carry an optional `story` id that opens its story. Change every text that says animal when a sound may not be one (`soundsLab`, `soundsGame`, Parents' Corner sound credits and privacy points in `src/i18n/en.json`), keep the 8 old sounds and their ids as they are, and make the validator check the new fields. Part b: 5 to 6 My Body sounds, such as a heartbeat, a sneeze, a yawn, laughing and breathing. Part c: 5 to 6 Wild Earth sounds, such as thunder, a geyser and a volcano. Part d: 5 to 6 How It Works sounds, such as a rocket launch, a clock and a wind turbine. Follow CONTENT_RULES section 4 Audio. Skip a sound with no good free recording and name it in the Handoff line, never use a stand-in that is something else. Guess the Sound picks its 3 choices all from the animals or all from one new shelf, so a kid never chooses between a tiger and a sneeze, and two sounds that are hard to tell apart are never choices together. End each part by listing the new clips in the Handoff line, because the owner listens to every one before release. Tests on both viewports: each group shows and plays, the game with every group, Back from a story opened here returns to the same sound, and the old sounds still work.
- [ ] **T-TOP2 (More Top 10 Lists):** Do after the My Body, Wild Earth and How It Works stories are checked. First look again at the 5 lists in `src/content/records.json`: when a new story has a number in its saved source that beats an entry, put it in the right place. Then add up to 4 lists: `10 Hot and Cold Things` (hottest to coldest, in °C), `10 Deep Things` (km or m), `10 Big Body Numbers` (counts only, so they can be ranked, such as bones or hairs) and `10 Inventions, Oldest First` (ranked by age in years, since the validator wants the biggest number first; show the year). Every record needs its own story and a number that is in that story's saved source, copied in `from`. Rank only things measured the same way. A list that cannot reach 10 true records is left out and named in the Handoff line, never filled with weak or guessed ones. Never rank countries, people or cultures. Titles do not say these are the 10 most in the whole world, because they only cover our stories. The validator and `records.ts` expect 5 lists: allow 5 to 9. One list per run. Tests on both viewports: the list buttons fit or scroll at 360x740 with Extra large text with no word cut, every list opens, and coming back from a story keeps the same list and place.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T12 [research]:** Do after T-CU2d, so there are packs to sell. Never lock a story that was already free in a released version. Build **Offline Expansion Pack Store** inside Parents' Corner: integrate a Capacitor Billing plugin on **Google Play Billing Library 8.0+ / 9.0** (`PendingPurchasesParams` enabled for one-time products, real purchase acknowledgment & restore flow), unlock **bundled-in-AAB** expansion packs locally (100% offline, zero CDN), show pack cards with exact article counts, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T16 [research]:** Do after T-CU2d, which writes the country stories. Build **World Explorer Map** (World Countries Pack centerpiece, 100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.

## Done

- [x] **T-CU2b (Write: Wild Earth, 30 Stories):** Added final 3 Wild Earth stories (quicksand, rogue-waves, salt-flats) with photos and credits; all listed earth-wild-weather topics are done and build passes.
- [x] **T-FIX67:** Last-story read test marks the final level already celebrated so its Back step closes the story on phone and tablet; regression file cleared.
- [x] **T-BODY-PHOTO:** Added hand-on-white skin, fruit taste and cave-hand first extra photos with credits, alts and review sheet; build and typecheck pass.
- [x] **T-CU2a (Write: My Body):** 26 of 30 stories are written and checked; the other 4 wait for a photo in T-CU2a-REST.
- [x] **T-CU2a:** Added 26 My Body stories with owned photos and credits; 4 topics skipped for no valid main photo and named in Handoff.
- [x] **T-CU2a-2:** Added final 3 My Body Starter stories (`bones-and-skeleton`, `muscles`, `skin`) with owned photos, credits and review sheet; build and typecheck pass.
- [x] **T-INK1:** Notebook ink draws smooth shared curves with `smooth: true` on new strokes; old pages stay straight; dual-viewport tests pass.
- [x] **T-CU2a-1:** Added first 3 My Body Starter stories (`your-brain`, `beating-heart`, `sneezes`) with verified photos, credits and review sheet; build and typecheck pass.
- [x] **T-FETCH1a:** Added 4m prefetch of next T-CU2 pack photos and picker serial Retry-After/1920px requests with safe wait text; script tests pass.
- [x] **T-CU1b:** Tablet shelf names wrap to 2 lines with equal row height; Discovery turns shelves; per-shelf trail reasons; photo/drawing line matched in privacy; README lists new shelves.
- [x] **T-CU1:** Added 4 shelves hidden until 10 stories everywhere, jewel colors, icons, badges, fact examples, 150 MB dist build gate, and tests.
- [x] **T-FIX66:** Explore regression tests now reveal Show more cards before checking seeded read/heart progress; dual-viewport tests and build pass.
- [x] **T-SCALE7:** Explore shows 24 cards plus a 56px Show more (24 more, keeps scroll and Back count); 8-shelf chips fit phone swipe and tablet two rows; tests pass.
- [x] **T-SCALE6:** Expanded shared tags to 82 (3-6 per story, used tags on 3+ stories), added seeded tie breaks and top-three shelf variety; build and tests pass.
- [x] **T-CU0:** Refreshed four planned packs with 130 topics, added new-pack safety/respect/myth rules, and added hook + kid-part validator checks; build passes.
- [x] **T15:** Added lazy Space shelf Solar System Orrery with 11 orbiting bodies, Play/speeds, 56px taps, and Back-aware planet cards with NASA photo, 3 stats and story; tests pass.
- [x] **T-ARCH11:** Moved attribution and privacy sections and dialogs into shared `ParentsNotices.tsx`; copy, data attributes and Back unchanged; build and dual-viewport tests pass.
- [x] **T13b:** Parents' Corner on Android now shows a Rate WonderBook section whose Open Google Play button opens the Play Store page, with no in-app review pop-up and no Kid Mode prompt; dual-viewport tests pass.
- [x] **T11:** Parents' Corner Read Myself Only toggle hides story Read Aloud controls for that reader and saves the choice; dual-viewport tests pass.
- [x] **T10a-3:** Parents' Corner Readers panel adds, edits and deletes up to 4 readers with two-tap delete, active-reader guard and reader-named settings/log; phone/tablet tests pass.
- [x] **T10a-2:** With 2+ readers the header book becomes the reader's picture and opens a Back-aware "Who is reading?" pop-up that reloads onto their own look, text size and saved work; tests pass.
- [x] **T10a-1:** Each reader has separate progress, settings and drawings; the first one keeps all old data. Storage only, no screen yet.
- [x] **T10b-2:** Added Storybook/Space theme list, saved preferences theme with pre-paint apply and Pick a look row; phone/tablet tests pass.
- [x] **T10b-1:** Applied Space theme tokens/patch, lifted colored text, fixed fav count and voice contrast, and added real-pixel Space tests on phone/tablet; checks pass.
- [x] **T5b-3b:** Added 56px Read this part buttons beside each section heading with pause/resume, single-player coordination, quiet finish and Back stop; tests pass.
- [x] **T5b-3a-3:** Saved Read Aloud speed/voice settings and Parents' Corner panel; Sound Lab says animal names first, never in Guess; tests pass.
- [x] **T5b-3a-2:** Split story body into `ReaderBody.tsx`; added offline-voice Read Aloud button, sentence highlight/follow, end/fail/sound-off lines and fake-voice tests.
- [x] **T5b-3a-1:** Added text-to-speech 8.0.2, Android sync, `speechText.ts` rules with a 69-story Node test and shared `readAloud.ts` player; build and Android checks pass.
- [x] **T4c:** Notebook drawings now copy to SQLite one at a time (`kind = 'page'`), lost pages come back with the same id, My saves reloads, and compare stops before reset; tests pass.
- [x] **T4b:** Added lazy SQLite `saved` table safe copy with 500ms batched writes, start restore, reset flag clearing and `scripts/test-saved-copy.mjs`; tests pass.
- [x] **T4a:** Routed every saved key through `storage/localStore.ts` with `savedKeys`/`onSavedChange` and tightened the smoke guard; tests pass.
- [x] **T8c:** Tablets now show Top 10 as one sideways row of large cards with the shared edge fade, swipe, full keyboard reach and 3+ whole cards at 1024x768; phones stay stacked and tests pass.
- [x] **T8b:** Built lazy Top 10 tab (5 list buttons, 10 ranked photo cards, 1 col phone/2 tablet), same list + scroll on story close, 3-level Back, 4 tabs fit at 360 xlarge; tests pass.
- [x] **T8a:** Added `records.ts` loader that skips broken or missing-story rows and a validator gate for 5x10 lists, order, proof text and no em dashes; tests pass.
- [x] **T-FIX65:** Notebook colors and swipe shelves keep rings/lips inside their row; 375-389px Size and Tools stay in one row; tests pass.
- [x] **T-FIX64:** Phone top bar is now fixed with shell top padding; both bars repaint again when lazy tabs appear and overlays close; tests pass.
- [x] **T7c:** Added the `Guess the Sound` game to Sound Lab (play a call, pick from 3 photo tiles, calm timer, forgiving wrong picks, no early repeats); tests pass.
- [x] **T7b:** Built the lazy Sound Lab tab with 4 habitat groups of animal-call cards, one-clip audio, stop on mute/leave, wave ring, Parents' sound credits; tests pass.
- [x] **T7a:** Bundled 8 real licensed animal recordings (4-10s Ogg Opus, same loudness, under 90 KB) with photos, facts, credits and a validator gate; build passes.
- [x] **T-INK4:** Added yellow/brown colors (phone swipe row with fade, tablet 2x4, dark yellow outline) and memory-only Redo beside Undo; dual-viewport tests pass.
- [x] **T-POLISH27c:** Fact Card Speed and Size bars now label their ends Slow/Fast and Small/Huge (14px floor), fitting at 360x740 with Extra large text on phone and tablet; tests pass.
- [x] **T-POLISH27b:** Header level button now uses Medal (number/size/label kept), Star Collector badge has unique ShootingStar icon, header split to `AppHeader`; dual-viewport tests pass.
- [x] **T-POLISH27a:** Quiz end now shows gold `I read it!` above `Play again`, scrolls clear of the phone tab bar, stamps both places, hides when already read; tests pass.
- [x] **T-PHOTO6:** Swapped saber-toothed-cat-3 to Smilodon art, dogs-2 to a full-frame Dalmatian, rejected scimitar cat, marked artwork, added same-animal rule; build passes.
- [x] **T-LEVEL2:** Level card counts real learning left (stars/longer ways or all done with full bar); Parents' Corner now has Sound effects On/Off matching the header; tests pass.
- [x] **T-ARCH10:** Split `FieldNotebook` into `NotebookBoard.tsx`, `useNotebookCard` and a `stampAtPoint` helper; 572 lines, same markup/Back; build, typecheck and notebook tests pass.
- [x] **T9c-4b-3:** Added Stamps Notebook tool and picker (earned only, Small/Medium/Big, edge clamp, Undo, reload, Rex empty state, Back); dual-viewport tests pass.
- [x] **T9c-4b-2:** Save and draw round story photo stamps in `strokes` (0.16/0.24/0.34 width), preload pictures before paint and previews; dual-viewport tests pass.
- [x] **T-FIX63:** My favorites sole active chip, scrolls into view; failed Keep drawing rolls back copy; Word to know snippets show; longer read taps; badge self-hides; tests pass.
- [x] **T-FIX62:** Lazy parts (Credits, Notebook) fail to a calm line; slow PIN checks stop after Forgot/close; PIN hints and two-tap Remove PIN; tests pass.
- [x] **T-POLISH26:** Setup PIN collapses behind a 56px button (closed saves nothing; tablet CTA fits), dialog titles clear pinned X, phone stats center lone last; tests pass.
- [x] **T-POLISH25b:** My stamps card shows 4 newest stamps in one row at 390 and 360 with sr-only names, and See all at the right of the heading above the count; tests pass.
- [x] **T-POLISH25a:** Scroll resets to 0 after Hand to Kid and reset; shelf chips stay in view (no chip snap); header logo 19px below 390px; quiz says Play again; tests pass.
- [x] **T9c-4b-1:** Split the Notebook into a lazy-loaded component plus `useSavedNotice` and `useNotebookCanvas` hooks; behavior unchanged, tests pass.
- [x] **T-POLISH24:** Applied research text fixes; validator enforces 18-word body sentences, straight quotes, spelled units and fair quiz lengths; build passes.
- [x] **T-POLISH23:** `size_it_up` now shows as a plain first Quick fact with no ruler icon, and 26 hooks plus 12 size lines, 3 weird facts and 2 Jupiter lines are updated; tests pass.
- [x] **T-PHOTO1c:** Finished extra photos for all 69 Starter stories (dolphins, lions, giant pandas, Sun, Earth, pirates added; bad photos rejected); build and tests pass.
- [x] **T-PHOTO4b:** Category source (subcats/cache/gates; search only under 5 passes) + offline test; swapped ankylosaurus and stegosaurus to better model photos; build passes.
- [x] **T-READER5:** Keep exploring cards show story thumbnail photos and the reader hero has a quiet 14px aria-hidden photo caption matching its alt; dual-viewport tests pass.
- [x] **T-PHOTO4a:** Wide animal/dinosaur plates fit whole over blurred or plain edge fill, round space stays black, `--rerender --only` re-renders from attribution, Brachiosaurus focus and two alts fixed; tests pass.
- [x] **T-PHOTO3:** Added seven shot kinds to all attribution photos, shelf picker prefers varied kinds, alt check fails kind mismatches; test + build pass.
- [x] **T-PIN1b:** Added optional 4-digit Parent PIN to setup with shared PIN fields, blocking partial or mismatched pairs; dual-viewport tests pass.
- [x] **T-PIN1a:** Added a salted SHA-256 parent PIN gate with Forgot PIN, shared tries/rest, PIN settings in Parents' Corner, split gate form/panel components; dual-viewport tests pass.
- [x] **T-POLISH22:** Plain `Read story` casing, one pinned X on both policy pop-ups, kid-simple credits copy, 1/2-column My saves and equal 16px Days Old values; dual-viewport tests pass.
- [x] **T-KID2:** Earned badges sort newest first with jewel colors, not-yet closest first, lone last badge centers at normal width; My saves adds Start drawing and Days Old adds the hold hint; tests pass.
- [x] **T-POLISH21:** Story parts keep 18px gaps around More photos, 2 photos split the row and 1 fills 420px, search says Search, and phone Saved sits in the Color row; tests pass.
- [x] **T-KID1:** Explore orders All and shelves round-robin unread-first once per app start (Blue Whale first, no jumps) and phones keep My favorites last until a start with a heart; dual-viewport tests pass.
- [x] **T-FIX61:** Trail reasons only name same-shelf or related stories, and Keep exploring cards list related picks as `Goes well with this story`; dual-viewport tests pass.
- [x] **T-STAMP2:** The `You read it!` line now shows the story's round photo stamp and name, lands it with one move/fade and soft sound, and keeps it still on reopen; dual-viewport tests pass.
- [x] **T-STAMP1:** Moved stamps into My Trophies (card + StoryStamps page); every stamp opens its story through the reading-limit request; Notebook button removed; dual-viewport tests pass.
- [x] **T-FIX60:** On phones Undo + New page sit in one row above a shorter 35vh page, so page, colors and sizes/tools clear the tab bar; old drawings keep their shape; tests pass.
- [x] **T-FIX59:** First Drawing and First Fact Card now show on the Notebook right after saving, the saved note waits for the card, and other badge/level cards still wait for Explore; dual-viewport tests pass.
- [x] **T-PHOTO2b:** Finished all 12 skeleton stories: megalodon, woolly mammoth and saber-toothed cat got calm museum model heroes (skeletons in More photos); 3 kept skeletons; test passes.
- [x] **T-LEVEL1a:** Added `levels.ts` XP curve/10 titles, `storage/levels.ts` `wonderbook.level.v1` highest/celebrated floor, and dual-viewport level model tests (14 pass).
- [x] **T-QA3:** Added saved-data fixture (all localStorage keys + 2 Notebook pages) and dual-viewport parents test checking old progress shows and no key is lost or emptied.
- [x] **T-SCALE1:** Added `content/shipped-ids.json` (60 ids); validator fails on missing/renamed shipped ids or unlisted pack ids; 3 shipped-id test cases + build pass.
- [x] **T-SEARCH1b:** Swapped the hand-made matcher in `filterArticles` for a MiniSearch index per reading level (`src/content/storySearch.ts`, boosts 3/2/1.5/1, prefix 3+, fuzzy 0.2 4+), keeping shelf-name/starts-first results and filters; `explore.spec.ts` 111 phone + 107 tablet pass, main JS 244.45 KB gzipped.
- [x] **T-PERF1:** Added dev-only `size-limit` + `@size-limit/file` and `.size-limit.json` gating main JS gzip <= 250 KB and CSS gzip <= 21 KB; `npm run build` now fails when over.
- [x] **T14a-5b:** Added the teal Dinosaurs shelf with its 15 stories; all 60 stories now drive badges and the full Star Chart.
- [x] **T14a-5:** Explore reads 45 Starter stories from the bundled pack; shelf pill fits both fonts and closing a story never re-opens the Time's Up card.
- [x] **T11d:** Parents' Corner credits accordion now adds a `Story text` group listing all 60 manifest stories with their wiki article and one CC BY-SA 4.0 line; parents spec 44 pass phone + tablet.
- [x] **T-FIX27:** `Days explored` and the 3/7/14 day badges now come from a permanent `wonderbook.days.v1` list that seeds from the reading log and never trims; explore spec passes phone + tablet.
- [x] **T-CLEANUP:** Merged progress, quiz, recommend, trophies and days-old specs into `e2e/explore.spec.ts` (12 to 7 spec files); explore spec 157 pass on phone + tablet.
- [x] **T11c:** Parents' Corner now has a Back-aware, in-app Privacy Policy summary with no external links; parents dual-viewport 28 pass.
- [x] **T11b:** Parents' Corner now shows a 7-day Daily Reading Log and 15/30/45m Screen-Time Timer with a friendly Back-aware Time's Up card; parents dual-viewport pass.
- [x] **T11a:** Parents' Corner now has a two-step Reset local data control that clears every `wonderbook.*` key and returns to first-launch setup; parents dual-viewport 22 pass.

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
