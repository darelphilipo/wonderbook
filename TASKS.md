# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-POLISH22 (Same Look Clean-up):** Five small fixes. (1) `Read story` is uppercase on shelf cards and Picked cards but not on Discovery or Keep exploring. Use `Read story` everywhere: remove `text-transform: uppercase` and the extra letter spacing from `.shelf-card__more` and `.shelf-trail-card__more` in `src/styles/explore.css`. (2) Privacy Policy and Attribution & Licenses show both an X and a `Back to Parents' Corner` button, which breaks One Way Out. In `src/components/ParentsGate.tsx` keep only the X, always in view while the text scrolls, and remove the two bottom buttons and their copy. Add both pop-ups to the screen list in `e2e/design-rules.spec.ts` and update their two checks in `e2e/parents.spec.ts`. (3) In `src/i18n/en.json` the credits say `with zero em dashes`, which is a note for us and not for parents. End that sentence at `school English.` (4) In My saves, one Fact Card alone on tablet grows to the full width with a picture over 600px tall. In `src/styles/notebook.css` make `.entries__list` 1 column on phones and always 2 equal columns on tablet, also with one card. (5) In Days Old, the month is smaller than the day and year. In `src/styles/trophies.css` give all three the same size, one that fits `September` at 360px. Tests on both viewports: every `Read story` label has the same casing, one exit in both pop-ups, one saved card is as wide as one of two, and the three Days Old values share one font size.
- [ ] **T-PIN1a (Parent PIN Gate):** The gate asks sums like 23 x 17, which is annoying for grown-ups. Let them use their own 4-digit PIN. No native plugin and no phone lock code. (1) In `src/storage/gate.ts`, save the PIN under `wonderbook.pin.v1` as a salted SHA-256 hash (Web Crypto), never as plain digits. Bad or missing data means no PIN, so the sum shows and nobody is locked out. (2) With a PIN saved, the gate asks for it: one numeric field, digits hidden, 56px, with a `Forgot PIN?` button that shows the sum instead. A right sum opens Parents' Corner as today. With no PIN saved, the gate is the sum, exactly as now. (3) PIN and sum share the same 3 tries and 30 second rest, so switching between them never gives extra tries. An empty or short entry never counts as a try. (4) Inside Parents' Corner add `Set a PIN` (or `Change PIN` and `Remove PIN`). Setting one asks for it twice, and Save stays off until both match. Local Data Reset removes it. `ParentsGate.tsx` is over 600 lines, so move the gate form into its own `ParentGateForm.tsx` and the PIN settings into `ParentPinPanel.tsx`. Files: those three, `src/storage/gate.ts`, `src/i18n/en.json`, plus `parents.css` and `e2e/parents.spec.ts`. Tests on both viewports: set, right PIN, wrong PIN 3 times then the rest, Forgot PIN, change, remove, reset, broken saved PIN shows the sum, Back closes the gate, and the saved value never holds the plain digits.
- [ ] **T-PIN1b (Pick the PIN at Setup):** Do after T-PIN1a. On the first-launch Parent Setup screen, after the sound choice, add an optional `Parent PIN` part with the same two fields and rules as T-PIN1a (reuse them, one copy only) and one short line: `Keeps kids out of Parents' Corner. You can skip this.` Leaving both fields empty keeps the sum gate, and `Hand to Kid` works as before. If only one field is filled or they do not match, say so and do not hand over until it is fixed or cleared. Setup still scrolls cleanly at 360x740 with the keyboard open. Files: `src/components/ParentSetup.tsx`, the shared PIN fields, `src/App.tsx`, `src/i18n/en.json`, `src/styles/setup.css`, plus `e2e/parents.spec.ts`. Tests on both viewports: setup with a PIN then the gate asks for it, setup without one shows the sum, and a mismatch blocks with a clear message.
- [ ] **T-PHOTO3 (Photo Kind & Alt Checks):** Do after T-PHOTO2b. (1) In `scripts/pick-starter-photos.mjs`, give every chosen photo a `shot` kind (`alive`, `model`, `skeleton`, `fossil`, `place`, `object`, `space`) from its Commons title, categories and description, and save it in its `public/media/articles/attribution.json` entry; fill it in for every existing photo. (2) When ranking candidates that pass every rule, prefer a different kind when half or more of that shelf's main photos already share one kind (never a photo that fails a rule). (3) In `scripts/validate-content.mjs`, fail when a photo's file title says model, replica, reconstruction, statue, sculpture, skeleton, bones, skull or fossil and its `photoAlt` (or `more_photos` alt) does not say the same kind of thing, with the story id and both texts in the message. Today only microraptor would fail, and T-PHOTO2a fixes it. Tests: a small unit test for the kind detector and the alt check (model title with fossil alt fails, model title with model alt passes); `npm run build` passes.
- [ ] **T-PHOTO4a (Whole Animals, No White Bars):** Do after T-PHOTO3. Our own script damages good photos. (1) `renderModeFor` and the canvas step in `scripts/pick-starter-photos.mjs` cut the sides off wide photos: `spinosaurus-2` lost its head, and `velociraptor` lost its tail tip and touches its nose to the edge, while the originals show the whole animal. For animals and dinosaurs, any source wider than 1.6 is fitted whole and never side-cropped, for main and extra photos. (2) Fitted photos (except round space objects, which stay on black) get a filled background in place of the parchment bars: a blurred copy of the same photo (about 28px blur, 15% darker) behind the sharp whole photo. When the photo's own edges are one plain color, use that color with no blur. (3) Add a `--rerender --only <id>` option that uses the same source file again from `attribution.json`, with no new pick, and updates the photo, its thumb and its `notes` line. Run it for `tyrannosaurus-rex`, `stegosaurus`, `therizinosaurus`, `cats`, `viking-longships`, `amber-fossils`, `velociraptor`, `spinosaurus` (its extra photo `spinosaurus-2`), and any other animal or dinosaur photo whose source is wider than 1.6. (4) Phone cards crop to 16:9 and cut off the Brachiosaurus head: set its `photoFocus` to `40% 0%` in the pack data. (5) Fix two alts that say more than the photo shows: `ankylosaurus` to `Armored Ankylosaurus fossil in a museum case` and `therizinosaurus` to `Therizinosaurus arm bones in a museum`. Tests: a unit test for the render choice (ratio 1.5 crops, 1.82 and 3.11 fit whole, round space stays on black), and no photo outside space has flat parchment bars on both sides. `npm run build` passes.
- [ ] **T-PHOTO4b (Find & Swap Two Dinosaur Photos):** Do after T-PHOTO4a. (1) Commons text search is often too busy, so in `scripts/pick-starter-photos.mjs` add a category source that runs first for `--model` and `--extra`: list files with `generator=categorymembers` from `Category:<animal or topic name>` and one level of its subcategories (at most 8), with the same license, size and safety gates, the same cache and the same `retry-after` waits. Use text search only when categories give fewer than 5 passing files. A category that does not exist is not an error. (2) Swap two weak main photos: `ankylosaurus` (dark case, thick black bar across the fossil) and `stegosaurus` (another dinosaur's neck right behind its head). Download up to 8 passing candidates each to a temp folder, open each one with the Read tool, and pick by the Look Before You Keep list in CONTENT_RULES section 8. If none is clearly better, keep the old photo and say so in Done. Update the photo, thumb, credit, alt and `photoFocus`. Test the category step with saved sample data and no network: subcategories, missing category, bad license rejected, fallback to search. `npm run build` passes.
- [ ] **T-READER5 (Photos on Next Reads & a Photo Line):** Do after T-PHOTO3. (1) Keep exploring cards at the end of a story are text only. Add each story's small `-thumb.webp` photo to its card, using the same photo style as the shelf cards, with alt text left empty because the title is next to it. (2) Under the big story photo show one quiet line saying what the photo shows, from the checked `photoAlt`, at 14px and hidden from screen readers since the photo already has that text. Keep the 640px column and the order of the page. Tests on phone and tablet: both next cards show a loaded thumbnail; the photo line matches the photo's alt text; the whole story still passes `e2e/design-rules.spec.ts`.
- [ ] **T-PHOTO1c (Fetch Extra Photos, 10 Stories per Run):** Do after T-PHOTO4b. Run `node scripts/pick-starter-photos.mjs --extra --only <id>` for 10 stories per run, in pack order, skipping stories that already have 2 extras (a Dinosaurs story with its skeleton from T-PHOTO2b still gets 1 more), then `npm run build`. Open every new photo with the Read tool and check it with the Look Before You Keep list in CONTENT_RULES section 8. If it fails, reject that file with a reason and try the next one. A story may end with 1 or 0 extras when no photo passes every rights and safety rule; never lower the rules to fill the slots. Keep this task in In Progress with a Handoff line `Photos done: <count>/<all stories in the pack>. Next: <id>. Short: <ids with fewer than 2>` until every story in the pack is tried (69 now, with Dogs to Pirates), then move it to Done.
- [ ] **T9c-4b (Place Explorer Stamps):** Do after T-STAMP1. Kids expect to put the story stamps they earned on a drawing. Add a `Stamps` tool to the Notebook that shows only earned stamps to pick from (the full collection stays in My Trophies). Picking one goes back to the page, and tapping the page puts it down at one of 3 sizes (no two-finger resize). With no stamps yet the tool says `Read a story to get a stamp.` Undo removes it. Save a stamp as a new kind of item in the page (`{ stamp: storyId, x, y, size }`), so old pages open unchanged and a stamp whose story is gone is skipped. Stamps show after a reload, in the My saves preview and in a Fact Card picture. Tests on phone and tablet: put a stamp down, undo, reload, open an old page, and Back closes the stamp picker in one step.
- [ ] **T4:** Move kid progress from `localStorage` to `@capacitor-community/sqlite` on Android (IndexedDB on web): read stories, favorites, stars, quiz results, badges and their dates, the reading log, and Notebook pages, cards and stamps. Story text stays in the bundled pack JSON and search stays in MiniSearch (T-SEARCH1b), so no article tables and no FTS5. On first launch, copy the old `localStorage` data in one bulk transaction and keep the old keys until the copy is checked, so no kid ever loses progress. Schema-safe migrations that never wipe data. This changes the SQLite schema, so it goes through the Complexity Gate (`/plan`) first.
- [ ] **T5b-3a (Read Aloud Button):** Read `.autopilot/research/T5b-3.md` first. Add opt-in Android text to speech (`0.85x / 1.0x`) through a Capacitor speech plugin, with one 56px Read Aloud button in the reader bar that reads the whole story at the kid's reading level. The same button pauses it. Hide the button when no offline voice is installed. Back or closing the story stops the voice. Copy in `src/i18n/en.json`. **Complexity Gate:** the native plugin install needs `bundle-plan-context.mjs`. Playwright on phone and tablet with a fake voice: the button plays and pauses, Back stops the voice, no voice means no button.
- [ ] **T5b-3b (Read One Section):** Do after T5b-3a. When a story has `chunk_headings`, put a 56px play button beside each section heading that reads only that section, so a 6 year old can listen in short parts. Only one thing plays at a time: starting a section stops anything already playing, and the same button pauses it. The section being read gets a soft highlight. Stories without `chunk_headings` show only the bar button. Copy in `src/i18n/en.json`. Playwright on phone and tablet: each section button reads its own section, Back or closing the story stops the voice.
- [ ] **T7a (Sound Lab: Recordings):** Read `.autopilot/research/T7.md` and the sound rules in `CONTENT_RULES.md` first. Bundle real recordings for Blue Whale, Orca, Tiger, Cheetah, Howler Monkey, Cicada, Kookaburra and Owl (no toddler farm animals): 4 to 10 seconds each, same loudness, `.ogg` Opus, with a data file holding animal, habitat, photo, one sourced sound fact and the credit. Skip an animal when no recording passes the license rules, and never lower them. `scripts/validate-content.mjs` fails on a missing file, credit or allowed license. `npm run build` passes.
- [ ] **T7b (Sound Lab: Tab):** Do after T7a. Build the Sound Lab tab: tiles grouped by habitat with photo, name and fact. Tap plays the sound with an animated soundwave ring (still with reduced motion), tap again stops, one sound at a time, and leaving the tab stops all sound. When Read Aloud (T5b-3a) has a voice, say the animal's name before the call. Load the tab with `React.lazy` so it stays out of the main JS file. Sound credits show in Parents' Corner. Copy in `src/i18n/en.json`. Dual-viewport tests.
- [ ] **T7c (Sound Lab: Guess the Sound):** Do after T7b. A `Guess the Sound` game: play a sound, pick from 3 photo tiles, with a calm timer and no penalty for a wrong pick. Random picks follow the AGENTS random rule (no early repeats). Back closes the game first, then the tab as usual. Copy in `src/i18n/en.json`. Dual-viewport tests with a `page.goBack()` check.
- [ ] **T8 [research]:** Build **Top 10** Record-Breakers tab: 5 curated lists (*Fastest*, *Biggest*, *Deepest*, *Hottest*, *Strangest*) where every ranked card opens its full offline article (vertical stack on Phone, horizontal record carousel on Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.
- [ ] **T10a (Sibling Profiles):** Do after T4. Read `.autopilot/research/T10.md` first. Add local sibling profiles, 4 at most: kids switch on home, and Add, Edit and Delete stay locked in Parents' Corner. Each profile keeps its own reading level, progress and Notebook. The progress already saved becomes the first profile, with nothing lost, and T-QA3 still passes. **Complexity Gate:** this changes saved data tables, so ask for a plan and split it there.
- [ ] **T10b (2 Free Themes):** Do after T10a. Add 2 themes a kid can pick, free for everyone and saved per profile: **Storybook** (warm wood and parchment, the default) and **Space** (cosmic navy). Jungle and Ocean are held back for later: do not build them, name them or hint at them anywhere in the app. Themes only change color tokens in `theme.css` and the backdrop, and text contrast stays at the DESIGN_SYSTEM minimum in every theme. Keep the theme list in one place so more can be added later. Dual-viewport tests, with the contrast check run for each theme.
- [ ] **T11 [research]:** Remaining Parents' Corner extras after T11a/T11b/T11c: **"Read Myself Only"** toggle (hides Read Aloud once T5b-3a ships), Profile Manager (after T10a). (The text credits moved to T11d.)
- [ ] **T13b:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode). **Complexity Gate:** native plugin install needs `bundle-plan-context.mjs`.
- [ ] **T15 [research]:** Build **Interactive Solar System Orrery** (Space Pack centerpiece, 100% offline SVG/Canvas): animated orbiting planets with Play/Pause and speed toggle; tapping any planet opens its NASA photo, structured stats (e.g. Earths-inside scale), and full WonderBook story (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.
- [ ] **T-READER4 (Guess First, After Launch):** Pick only after P1 is Done. Before the story text, show a `Guess first!` card with `guess.question` and 3 choice buttons (56px). Picking one only marks it: no right or wrong, no stars, no score. When the kid taps `I read it` (or reaches the end of the story), show `You guessed X. The answer is Y!` with a happy note either way. A `Just read` button hides the card. Save the pick per story locally so a reopened story does not ask again. Hide the card when a story has no `guess`. Copy in `src/i18n/en.json`. Playwright on phone and tablet, including Back closing the story as before.
- [ ] **T-SCHOLAR2a (Harder Scholar Question: Format & Checks, After Launch):** Pick only after P1 is Done. Scholar kids now get the same 3 questions as Explorer kids. Add an optional `scholar_quiz_swap: { index, question: { prompt, choices, answer, because } }` pack field. Check it in `scripts/validate-content.mjs` (index 0 to 2, 3 choices, answer 0 to 2, a why or how prompt, different from every quiz and guess question) and in `scripts/check-grounding.mjs` (numbers in the source). Make `mapStoryBody` in `src/content/storyLoader.ts` build `scholarQuiz` by swapping that one question in. Write the swap for `blue-whale` only, and change the e2e test `Scholar kids and Try-the-Scholar use the same quiz...` back to checking the harder question for a story that has a swap; never skip or delete a test.
- [ ] **T-SCHOLAR2b (Harder Scholar Question, 10 Stories per Run, After Launch):** Do after T-SCHOLAR2a. Each run writes the swap for the next 10 stories in pack order, grounded only in `content/sources/<id>.txt` and following the Story quality and Answer spots rules used for the Starter stories, then runs `npm run build`. Keep this task In Progress with a Handoff (`N of 60 done. Next: <id>`) until all 60 have a swap, then move it to Done.
- [ ] **T-INK1 (Smooth Notebook Ink, After Launch):** Pick only after P1 is Done. Field Notebook strokes are drawn as straight lines between touch points (`paintStroke` in `src/components/FieldNotebook.tsx`), so fast lines look jagged. Use `perfect-freehand` (MIT, about 2 KB) to turn the same points into a smooth filled shape (`getStroke` with thinning about 0.5, smoothing 0.5, streamline 0.5, size from the chosen pen width) and fill it with `Path2D`. Keep the saved stroke format exactly as it is, so pages saved before this change still open and look right. Eraser, Undo, New page, fact card images and saving keep working. Keep under the T-PERF1 size budget. Tests on phone and tablet: a drawn stroke still saves and reloads, an old saved page from before the change still opens, Undo removes the last stroke.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T-ENGAGE2 (This Week Row):** Pick only after P1 is Done. Add 7 day circles (Monday to Sunday) to the My Trophies stats, from `wonderbook.days.v1` (T-FIX27). A day with reading gets a filled circle with a check, and today gets a ring. Line below: `You explored 3 days this week!`, or `Read a story to light up today!` when the week is empty. No flame, no streak count, no `keep it going`, no marks for missed days, nothing red. The row starts fresh each Monday without saying anything was lost. Use the device's local date. Playwright on phone and tablet, with a mocked clock for the Monday reset.
- [ ] **T-ENGAGE3a (Rex Grows With You, replaces T6c):** Pick only after P1 is Done. Rex earns gear as the kid levels up (T-LEVEL1a): backpack at Level 5, explorer hat at Level 15, compass at Level 30 (progress only goes up). Gear is simple original SVG, or CC0 / CC BY 3.0 Game-icons.net motifs credited in Parents' Corner, laid over the existing Rex WebP poses with an anchor per pose. No new Rex drawings and no AI art. Show Rex in his current gear at the top of My Trophies with `Rex grows when you read. Next: explorer hat at Level 15.` New gear plays the existing badge celebration card once. Save earned gear in `wonderbook.rex.v1`. Playwright on phone and tablet.
- [ ] **T-ENGAGE3b (Name Your Rex and Pick His Gear):** Do after T-ENGAGE3a. In My Trophies, the kid can rename Rex (letters and spaces only, 12 at most, default `Rex`, saved in `wonderbook.rex.v1`, one per profile once T10 is Done) and pick which earned gear he wears in a Back-aware sheet. Gear not earned yet shows a dashed outline with `Read 10 more stories`, never a padlock. Rex's name appears in My Trophies and in gear celebration lines. Copy in `src/i18n/en.json`. Playwright on phone and tablet, with a `page.goBack()` check.
- [ ] **T-CU0 (Content Update 1: Topics & Rules):** Pick only after P1 is Done and T-SCALE1 to T-SCALE5 are Done. Read `.autopilot/research/T-CU0.md`. (1) Refresh the four `planned_expansion_packs` in `content/manifest.json` from its topic lists (topics only, no facts yet). (2) Add to `CONTENT_RULES.md`: Human Body safety (no reproduction or puberty, no illness close-ups, surgery or medical advice; gross-but-fun is fine: sneezes, burps, germs; photos are models, skeletons, diagrams or microscope images, never injuries), Kids Around the World respect rules (today's real daily life from sources, no stereotypes, no ranking of countries, religions described only as what people celebrate, photos of places, food, crafts and festivals with no identifiable people), and an invention myth rule (when an origin story is a legend, say so, as in `People say...`). (3) Require for the new packs: a `Why?` or `How?` question hook, `size_it_up` whenever a real number exists, Still a mystery! only from sources, and an `If you were a kid in ...` part for Kids Around the World and new History stories. Add matching checks to `scripts/validate-content.mjs` for the hook and the kid part. `npm run build` passes.
- [ ] **T-SCALE6 (More Topic Tags & Fair Ties):** Do after T-CU0. With 190 stories and only 28 tags, many stories tie in `src/content/recommend.ts` and ties go to whoever is first in the list. (1) Grow the shared tag list in `content/manifest.json` to about 80 sub-topics that cover the new shelves (for example `senses`, `weather`, `gems`, `kid-inventors`, `homes`), 3 to 6 tags per story, each tag used by at least 3 stories; retag the 60 Starter stories in the same run only where a new tag fits better. (2) Break score ties with a seeded random, and keep the top 3 picks from at least 2 shelves when the scores allow. Tests: a seeded run of 50 trails never returns the same top 3 every time, and picks stay from read and liked topics.
- [ ] **T-SCALE7 (Explore With 8 Shelves):** Do after T-SCALE6. (1) Explore shows the first 24 cards of the picked shelf (or of All) with a 56px `Show more` button that adds 24 more and keeps the scroll place; Back from a story keeps how many are shown. (2) The shelf chip row fits 8 shelves: one swipeable row on phone (the picked chip scrolls into view) and two rows at most on tablet. Tests on phone and tablet with 8 seeded shelves: 24 cards then 48 after Show more, Back from a story keeps 48 and the scroll place, every chip is reachable and 56px.
- [ ] **T-CU1 (Four New Shelves):** Do after T-SCALE7. Add `body`, `earth`, `machines` and `world` to `src/content/shelves.ts` with labels `My Body`, `Wild Earth`, `How It Works` and `Kids Around the World` in `src/i18n/en.json`, one new jewel color token each (add them to DESIGN_SYSTEM section 2 with a contrast check), and a Phosphor duotone icon each. A shelf stays hidden until it has at least 10 stories, so a kid never sees an empty shelf. Badges and the level system pick the new shelves up from the shelf list. Add a check to `npm run build` that fails when `dist` is over 150 MB (Play allows 200 MB). Tests: a hidden shelf has no chip, a seeded shelf with 10 stories shows its chip, card badge color and badge.
- [ ] **T-CU2a (Write: My Body, 30 Stories):** Do after T-CU1. Follow `CONTENT_RULES.md` and the T-CU0 rules exactly as the Starter stories were made (manifest topic, fetched sources in `content/sources/`, structured story, `scripts/check-grounding.mjs`, photo picker with sections 4, 8 and 9). Up to 3 stories per run, in manifest order, then `npm run build`. Keep this task in In Progress with a Handoff line `Stories done: <n>/30. Next: <topic>.` until all 30 pass, then move it to Done.
- [ ] **T-CU2b (Write: Wild Earth, 30 Stories):** Do after T-CU2a. Same steps and Handoff line as T-CU2a, for `earth-wild-weather`. Skip any topic already covered by a Starter story, and link the new stories to related Starter stories (for example volcanoes to Olympus Mons).
- [ ] **T-CU2c (Write: How It Works, 30 Stories):** Do after T-CU2b. Same steps and Handoff line as T-CU2a, for `mega-machines`. Accidental invention and kid inventor stories must say plainly which parts are legend.
- [ ] **T-CU2d (Write: Kids Around the World, 40 Stories):** Do after T-CU2c. Same steps and Handoff line as T-CU2a (with `/40`), for `world-wonders-countries`, following the T-CU0 respect and photo rules. Every country story has its `If you were a kid in ...` part.
- [ ] **T12 [research]:** Do after T-CU2d, so there are packs to sell. Never lock a story that was already free in a released version. Build **Offline Expansion Pack Store** inside Parents' Corner: integrate a Capacitor Billing plugin on **Google Play Billing Library 8.0+ / 9.0** (`PendingPurchasesParams` enabled for one-time products, real purchase acknowledgment & restore flow), unlock **bundled-in-AAB** expansion packs locally (100% offline, zero CDN), show pack cards with exact article counts, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T16 [research]:** Do after T-CU2d, which writes the country stories. Build **World Explorer Map** (World Countries Pack centerpiece, 100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file.

## Done

- [x] **T-KID2:** Earned badges sort newest first with jewel colors, not-yet closest first, lone last badge centers at normal width; My saves adds Start drawing and Days Old adds the hold hint; tests pass.
- [x] **T-POLISH21:** Story parts keep 18px gaps around More photos, 2 photos split the row and 1 fills 420px, search says Search, and phone Saved sits in the Color row; tests pass.
- [x] **T-KID1:** Explore orders All and shelves round-robin unread-first once per app start (Blue Whale first, no jumps) and phones keep My favorites last until a start with a heart; dual-viewport tests pass.
- [x] **T-FIX61:** Trail reasons only name same-shelf or related stories, and Keep exploring cards list related picks as `Goes well with this story`; dual-viewport tests pass.
- [x] **T-STAMP2:** The `You read it!` line now shows the story's round photo stamp and name, lands it with one move/fade and soft sound, and keeps it still on reopen; dual-viewport tests pass.
- [x] **T-STAMP1:** Moved stamps into My Trophies (card + StoryStamps page); every stamp opens its story through the reading-limit request; Notebook button removed; dual-viewport tests pass.
- [x] **T-FIX60:** On phones Undo + New page sit in one row above a shorter 35vh page, so page, colors and sizes/tools clear the tab bar; old drawings keep their shape; tests pass.
- [x] **T-FIX59:** First Drawing and First Fact Card now show on the Notebook right after saving, the saved note waits for the card, and other badge/level cards still wait for Explore; dual-viewport tests pass.
- [x] **T-FIX58:** `I read it!` saves the read list then checks progress, so new badge, level and header updates show over the open story; dual-viewport tests pass.
- [x] **T-FIX57:** Closed celebration cards always leave the queue, each new level plays its sound once, and a bad extra photo is skipped on load; dual-viewport tests pass.
- [x] **T-FIX56:** Fixed Priority #0: compact narrow Discovery card so first story title clears the bar at 360, updated stale search/pick expectations and quiz scroll tolerance; tests pass.
- [x] **T-PHOTO2a:** Added `--model` dinosaur model picker with photo gates; T. rex uses an NHM model with its skeleton first in `More photos`; microraptor alt says model.
- [x] **T-PHOTO2b:** Finished all 12 skeleton stories: megalodon, woolly mammoth and saber-toothed cat got calm museum model heroes (skeletons in More photos); 3 kept skeletons; test passes.
- [x] **T-PHOTO1b:** Added `More photos` strip after part 2 plus lightbox arrows, 1x swipe, count and per-photo credit; credits list extras by file; tests pass.
- [x] **T-PHOTO1a-2:** Added `--extra` picker with different-view picks, rights/safety gates and cache; blue-whale and platypus now have 2 extra plates, credits and `more_photos`; build passes.
- [x] **T-MORE1b:** Finished 9 Everyday Favorites stories (Dogs, Cats, Elephants, Dolphins, Lions, Giant Pandas, The Sun, Planet Earth, Pirates) with grounded text, photos, both levels and passing search tests.
- [x] **T-PHOTO1a-1:** Added optional `more_photos` type, loader mapping, validator rules with 3 bad fixtures + credit checks, and CONTENT_RULES section 8; build and typecheck pass.
- [x] **T-MORE1a-2:** Explore and levels e2e specs derive story counts, labels, loops and all-story level from pack data; 61-story trial and targeted specs pass.
- [x] **T-MORE1a-1:** Starter rule is `at least 15 stories per shelf`; build-story-files and search-index tests now derive all counts from pack data; build and 61-story trial pass.
- [x] **T-SCALE4b:** My stamps groups stamps by shelf with count, first shelf photos eager and later shelves lazy; notebook and design-rules tests pass.
- [x] **T-JOY1:** Badge and level cards play one lazy-loaded jewel-tone canvas-confetti burst (48 pieces, gone in 1.6s, pointer-events none, off with reduced motion); 34 dual-viewport tests pass.
- [x] **T-LEVEL1d:** Not-yet badges are 56px arrow buttons that open their shelf, Explore All, or Notebook via App props; earned badges stay plain; 28 levels tests pass.
- [x] **T-LEVEL1c:** Level-up card shows once for the highest level, queues with badges, saves `celebrated` on close, legacy progress stays quiet, header star shows level; 30 tests pass.
- [x] **T-LEVEL1b:** Replaced Star Chart with `LevelCard.tsx` (level medallion, title, XP bar with short or reduced-motion-off animation, stories to next); phone/tablet tests pass.
- [x] **T-LEVEL1a:** Added `levels.ts` XP curve/10 titles, `storage/levels.ts` `wonderbook.level.v1` highest/celebrated floor, and dual-viewport level model tests (14 pass).
- [x] **T-SCALE4a:** Shelf badges ask for 10 stories (or all on shelves under 10), added 100/250 story tiers that wait for enough stories, updated copy, 354 dual-viewport tests pass.
- [x] **T-QA4:** Added shared 360x740 main-screen checks and balanced-grid/uncut-label checks at 390, 360 and 1024; dual-viewport design-rules pass.
- [x] **T-QA3:** Added saved-data fixture (all localStorage keys + 2 Notebook pages) and dual-viewport parents test checking old progress shows and no key is lost or emptied.
- [x] **T-POLISH20c:** Quiz keyed by question content so shorter/longer story swaps keep question 2 and answers; dual-viewport explore tests pass.
- [x] **T-POLISH20b:** Picked shelf chip scrolls fully into view inside its row on open/shelf change without moving the page; Picked for you shares `useScrollFade` edge fade and hidden scroll bar; dual-viewport explore tests pass (282).
- [x] **T-POLISH20a:** Below 360px Explore hides the name and shows a 56px icon-only Surprise me; at 360px+ both words fit with a 6px header gap; 345x740 test passes.
- [x] **T-POLISH20d:** Fact Card form preview and My saves card picture now paint tall-drawing letterbox sides in the drawing's own paper color; dual-viewport notebook tests pass.
- [x] **T-FIX54c:** Days Old steppers repeat faster on hold, stop on release/leave/edge, and a tap still moves one step; dual-viewport tests pass.
- [x] **T-FIX54b:** Phone Saved note now pins just above the tab bar for 6 seconds after New page; dual-viewport notebook tests pass.
- [x] **T-SCALE5b:** Story cards, Picked for you, search picks and stamps now load 400x267 `-thumb.webp` plates via `articleThumbSrc`; reader hero and photo zoom keep the full photo; dual-viewport tests pass.
- [x] **T-SCALE5a:** Added `scripts/make-thumbs.mjs` (sharp) writing 60 400x267 `-thumb.webp` plates <=20 KB, picker writes thumbs on save, validator fails missing/oversize thumbs.
- [x] **T-FIX54a:** Badge checks run right after a story quiz or story Fact Card save; cards show over the story one at a time and Back closes only the card; explore 277 pass.
- [x] **T-ARCH6:** Moved quiz to quiz.css, lightbox to lightbox.css and Explore shelf grid to explore.css; reader.css now 943 lines; design-rules 31 pass.
- [x] **T-ARCH8:** Split ArticleReader into ReaderSizeControl, ReaderExtras and ReaderNextReads (now 543 lines); same markup/Back; explore reader + design-rules pass.
- [x] **T-ARCH9:** Moved Today's Discovery hero out of `App.tsx` into `DiscoveryHero.tsx` (App now 598 lines); same copy, markup and taps; smoke and design-rules pass.
- [x] **T-FIX55:** Bars repaint after tab switches and screen return via useBarRepaint; hidden one-step tint keeps layout, focus and scroll; smoke passes both viewports.
- [x] **T-FIX53:** Body/fact/glossary-only search cards show a bold-word story sentence (first 10, hook while loading); dual-viewport explore tests pass.
- [x] **T-FIX52:** Discovery photo/title/hook open the story once, Surprise Me skips Discovery until last, and next-read reasons say `Goes well with this story`; dual-viewport tests pass.
- [x] **T-FIX51:** Longer story now has top and end `Read the shorter story` buttons that swap back and scroll top; longer read counts only on its own `I read it!`.
- [x] **T-POLISH19:** Quiz Next scrolls above the phone tab bar, blue whale copy uses possessives, and three Dinosaur shelf stories say they were not dinosaurs at both levels.
- [x] **T-POLISH18:** Notebook two action rows, 1-line labels, colors 6/390 and 3/360+tablet; tablet Saved centered; lone last badge fills row; 1-count + long story copy; tests pass.
- [x] **T-POLISH17:** Phone Explore puts Surprise Me beside search, My favorites chip after All, hides count, 16:9 cards, edge fade, full name at 360px; dual-viewport tests pass.
- [x] **T-FIX50:** Empty gate submits ignored; reset clears drawings first and stops on error; midnight first taps open stories; CreditsPanel lazy; parents spec 60 pass.
- [x] **T-FIX49:** Explore keeps shelf, My favorites and search words across tab switch; restore waits for match sentences; Surprise Me keeps shown ids; tests pass.
- [x] **T-ARCH7:** Split Welcome card and Explore search/empty help into `WelcomeCard.tsx` and `ExploreSearch.tsx`; ExploreShelf now 754 lines; smoke and explore pass.
- [x] **T-FIX48:** Card limit 300 and drawing limit 200 refuse new saves with a short full note and never trim; failed card save removes its new drawing; notebook spec passes.
- [x] **T-FIX47:** Keep drawing now saves the canvas first, writes the draft, keeps card-used pages and stops on error; New page is off when empty; blocked storage says not saved.
- [x] **T-FIX46:** Typo search limited to title/search words/tags via `fuzzyFields`; Welcome card refreshes after a story; sheet X 8px gap; empty message says Space.
- [x] **T-SCALE3b:** Shelf chips, cards, trail cards and reader badges get their colors from `shelfColorStyle` in `shelves.ts`; dual-viewport color test passes.
- [x] **T-SCALE3a:** Added `shelves.ts` one shelf list for Explore, search, chips, badges and progress; 5th test shelf adds one badge and progress row; build, typecheck and explore 245 tests pass.
- [x] **T-SCALE2b-4:** JS size limit now 190 KB gzipped; build script rejects blue-whale body text in built JS; no `articles.json` reads in `src/`.
- [x] **T-SCALE2b-3d:** Explore now reads `index.json` only; Discovery and `recommend.ts` use `StoryIndexEntry`; build, typecheck and 275 explore/smoke tests pass.
- [x] **T-SCALE2b-3c:** Search index loads on first focus with title/hook/tag fallback, no empty flash and retry after 404; build, typecheck, 243 explore tests pass.
- [x] **T-SCALE2b-3b:** Added `useStory` loading block and story error screen in `ArticleReader`, preloads Discovery and next reads; build, typecheck and 237 explore tests pass.
- [x] **T-SCALE2b-3a:** Added `FULL_STORIES` and `injectStories` in `e2e/helpers.ts`; explore, smoke and parents tests read text from full stories and injected stories answer story files.
- [x] **T-SCALE2b-2:** Added `build-search-index.mjs` (shared `searchOptions.json`), cached `loadStorySearch`, validator index/id checks; build, typecheck and 6-query parity test pass.
- [x] **T-SCALE2b-1:** Split explore types into index/body; added cached `storyLoader.ts` with validation, retry and shared mapper; build, typecheck and 229 explore tests pass.
- [x] **T-FIX45:** Discovery reader tests now expect the first fact after size_it_up repeats are removed, so smoke and explore pass on any day's pick.
- [x] **T-SCALE2a:** Added `scripts/build-story-files.mjs` (runs before vite build) writing `starter/index.json` + 60 `stories/<id>.json`; test rebuilds every story deep-equal.
- [x] **T-SCALE1:** Added `content/shipped-ids.json` (60 ids); validator fails on missing/renamed shipped ids or unlisted pack ids; 3 shipped-id test cases + build pass.
- [x] **T-CONTENT3:** Added a cross-shelf link to the 27 same-shelf stories; validator now needs one cross-shelf `related_ids` link; fixture + Keep exploring tests pass.
- [x] **T-CONTENT2b-2:** Added US spelling + dictionary word check (`nspell`/`dictionary-en`, `words-ok`/`words-scholar`), fixed 4 UK spellings, fixtures + build green.

- [x] **T-CONTENT2b-1:** `word_to_know` now allows 1-3 taught terms, six hard words explained in stories, rules updated, 4-term fixture fails, build green.

- [x] **T-CONTENT2a:** `countSyllables` now uses `syllable` (dev dep); 15 stories rewritten with shorter sentences to pass the stricter readability gate; grounding + fixture tests green.

- [x] **T-ARCH4:** Added jscpd (<1% src) + madge circular (`.madgerc` skips type-only) to build; smoke checks line caps and no fetch; moved ExploreTrail out (ExploreShelf 920).

- [x] **T-ARCH5:** BadgeCelebration now reads Modal's `hasBlockingOverlay()` via the overlay store instead of querying dialogs; dual-viewport badge and Back tests pass.

- [x] **T-ARCH3d:** Split explore.css into explore, reader, notebook and trophies files imported in order; computed styles identical on phone + tablet; design-rules 30 pass.

- [x] **T-ARCH3c:** Split Parents' Corner into `ReadingLogPanel`, `ScreenTimePanel` and `CreditsPanel`; shared cached `loadAttribution()` for Credits and PhotoLightbox; parents 52 + photo zoom 2 pass.

- [x] **T-ARCH3b:** Split ExploreShelf (1972 to 1019 lines) into ArticleReader, QuickQuiz and articleText helpers; same copy/markup; explore spec 221 pass.

- [x] **T-ARCH3a:** Split `FieldNotebook.tsx` (1001 to 671 lines) into plain `notebookCanvas.ts` draw/fill/thumbnail helpers and `NotebookTools.tsx` tool rail; same markup; notebook spec 79 pass.

- [x] **T-FIX44:** Fixed regressions: 0s reduced-motion transitions, preventScroll focus, single lightbox double-tap, layout-effect history, story error resetKey; build + touched specs pass.

- [x] **T-ARCH2:** Added shared `FactCardForm.tsx` for story and notebook fact card sheets (`variant` keeps all `data-*` hooks); notebook, fact card and design-rules specs pass.

- [x] **T-ARCH1b:** Moved notebook draft I/O to `src/storage/notebookDraft.ts`, Local Data Reset to `src/storage/reset.ts` (awaits drawings); smoke guards storage APIs.

- [x] **T-ARCH1a:** Moved explore, Trail, welcome and badge storage I/O into `src/storage/kidProgress.ts` with shared `loadIdList`/`saveIdList`; same keys and shapes; build + typecheck pass.

- [x] **T-STYLE1c:** Added `scripts/check-css-tokens.mjs` to build; raw font-size/hex/px radius fail unless tokenized or `token-ok`; leftovers tokenized; test + design-rules pass.

- [x] **T-STYLE1b:** Parents' Corner and setup font sizes now use `--text-*` tokens (14px floor); raw white/brass colors use theme tokens; design-rules and parents specs pass.

- [x] **T-MOTION1:** Added `@formkit/auto-animate` 220ms card glide only on Explore favorites grid (empty search, reduced-motion safe) and My saves deletes; suite defaults to reduced motion; phone + tablet glide test pass, main JS 248.72 KB gzipped.

- [x] **T-STYLE1a:** Added `--icon-sm/md/lg` tokens, one 22px circle heart on cards and reader, 16px story buttons, gold uppercase notebook/entries labels and pill Back; design-rules pass phone + tablet.

- [x] **T-SEARCH1b:** Swapped the hand-made matcher in `filterArticles` for a MiniSearch index per reading level (`src/content/storySearch.ts`, boosts 3/2/1.5/1, prefix 3+, fuzzy 0.2 4+), keeping shelf-name/starts-first results and filters; `explore.spec.ts` 111 phone + 107 tablet pass, main JS 244.45 KB gzipped.

- [x] **T-QA2:** Added tap, close X overlap, disabled-flat and one-exit guards on phone + tablet (26 pass); fixed Days Old disabled shadow.

- [x] **T-FIX43:** Added one native Android `backButton` listener in `appExit.ts` (exported handler) that steps WebView history or runs the double-press hint/exit; smoke passes phone + tablet.

- [x] **T-SEARCH1a:** Added `search_words` to explore types/mapper, validator (4-8 unique lowercase, no digits/em dashes) with 2 bad fixtures, plus content rules; build + explore pass.

- [x] **T-FIX32b:** Surprise Me picks from the active shelf (or 2+ favorites) with the same cycle rules; explore spec passes phone + tablet.

- [x] **T-TIDY1:** Removed unused Discovery Earth photo, credit entry and loader; added `--danger-ink` tokens with no fallback in explore.css; parents and notebook delete tests pass.

- [x] **T-FIX32a:** Surprise Me picks at random from the whole pool with a full cycle, saved tap count, legacy array support, and 8 distinct taps on phone and tablet.

- [x] **T-SAFE1:** Added shared ErrorBoundary with calm parchment app card (reloads at Explore, keeps saved data) and Back-aware story error screen; design-rules 20 pass.

- [x] **T-FIX38c:** Added dual-viewport Back guards with a waiting badge; new badge cards now wait while a blocking dialog is open. Explore, notebook and parents specs pass.

- [x] **T-FIX33:** Empty shelf or My favorites search says why, keeps shelf try picks, adds 56px Search all stories; un-heart clears stale liked reasons. Explore 10 + design-rules 16 pass.

- [x] **T-FIX38b:** Explore keeps scroll across tab switches and restores the opened story card height after Keep exploring chains when Picked for you changes; explore spec 201 pass phone + tablet.

- [x] **T-FIX38a:** Removed both fact card cancel buttons, kept X + Back, dropped unused copy keys, added both sheets to design-rules one-exit check; 16 design-rules + 75 notebook pass.

- [x] **T-FIX37b:** Fact cards show saved date, My saves cards keep own height, stamps eager-load, drawing viewer uses page paper; notebook spec 75 pass phone + tablet.

- [x] **T-FIX37a:** Shared flat disabled `.wb-btn` look; Notebook fact card needs name and fun fact with a missing hint; saved line scrolls into view; color keeps last brush; notebook spec 67 pass.

- [x] **T-FIX41b:** Card-linked drawing pages survive the 60-page trim; deleting a linked drawing warns first and clears the card picture; notebook spec 61 pass phone + tablet.

- [x] **T-FIX36b:** Both fact card sheets now pin the close X in its own top row above a scrolling form body, so the X never covers photo/switch/fields; explore + notebook pass phone + tablet.

- [x] **T-FIX36:** Fact cards save Speed only for Animals/Dinosaurs, need name and fun fact, use shelf placeholders; My saves hides missing or legacy Space-History Speed.

- [x] **T-PERF1:** Added dev-only `size-limit` + `@size-limit/file` and `.size-limit.json` gating main JS gzip <= 250 KB and CSS gzip <= 21 KB; `npm run build` now fails when over.

- [x] **T-FIX31:** validate-content now fails 5+ digit numbers with no commas and 4 digit numbers before a unit; years stay; fixed Europa `3,000 kilometers`; tests pass.

- [x] **T-FIX40:** Screen time re-reads the saved day on reading start, resume and forceTimeUp; reset awaits drawing clear; badge marked celebrated in `dismissBadge`; parents + explore specs pass.
- [x] **T-FIX41a:** Star count and header star now ignore star ids for stories not bundled on the device, matching the star chart; 54 targeted explore checks pass on phone + tablet.

- [x] **T-TEST1:** Added `reloadSettled` helper waiting for overlay history trims, replaced all 39 bare reloads, CI uses 4 workers; full suite 335 passed, 0 failed.

- [x] **T-FIX42:** Notebook draws one new stroke on top of the canvas instead of replaying fills; Undo, paper, resize and saved pages still replay; notebook spec 55 pass on phone + tablet.

- [x] **T-FIX39:** Fill bucket now uses an exported `fillRegion` (`src/components/floodFill.ts`) with a visited list; close colors fill 900x1200 in under 0.3 s, stops at lines, notebook spec 51 pass phone + tablet.

- [x] **T-FIX35:** Badge card portals to body above stories and below dialogs; Got it works over a story, next badge queues, and Back still closes the story; explore spec passes.
- [x] **T-POLISH16b-b:** Parents' Gate X now sits fully inside the panel with even 16px top/right gaps; Field Notebook tool groups show 14px Color, Size, Tools and Paper labels; parents and notebook specs pass on phone + tablet.
- [x] **T-POLISH16b-a:** Typing a search hides Today's Discovery + Welcome back until cleared; every subject chip shows the same `N of M` read count once anything is read; explore spec 189 pass.
- [x] **T-POLISH16a:** Reader cards share tablet height with Read story pinned, Quick facts drops repeated sizes, unpicked quiz picks fade at 4.5:1; explore spec passes.
- [x] **T14a-5b:** Added the teal Dinosaurs shelf with its 15 stories; all 60 stories now drive badges and the full Star Chart.

- [x] **T14a-5:** Explore reads 45 Starter stories from the bundled pack; shelf pill fits both fonts and closing a story never re-opens the Time's Up card.

- [x] **T-READER3b:** Added the 56px `Weird but true!` tap card after Quick facts (reduced-motion safe) and 2-line question hooks on Keep exploring cards; explore spec 183 pass.

- [x] **T14a-4:** Reviewed final 5 Starter stories (megalodon, woolly-mammoth, saber-toothed-cat, chicxulub-asteroid, amber-fossils); all 60 now reviewed, build and grounding checks pass.

- [x] **T-FIX30:** Added 60 plain `<80 KB` wiki snapshots in `content/sources/`; check-grounding reads them offline (cache fallback) and runs in `npm run build`; build passes.

- [x] **T-FIX29:** validate-content.mjs now fails all-same quiz slots, 10+ pack 50% quiz/guess slot caps, imperial units, repeated guess/quiz questions, and unmatched numeric answers; 9 fixtures + spread test pass, build green.

- [x] **T14a-4a:** Fixed first 5 starter stories (metric, size comparisons, weird facts, mysteries, choices); quiz slots 5/5/5 and guess 1/2/2; build + check:grounding pass.

- [x] **T-READER3a:** Reader shows 19px bold chunk headings above each paragraph and a ruler `size_it_up` first row in Quick facts only when present; explore spec 181 pass phone + tablet.

- [x] **T14a-3b:** Added check-grounding.mjs (`check:grounding`) for cached-source numbers, terms, guess and quiz; validate-content now needs 2-3 quiz questions; 5 bad fixtures + test pass.

- [x] **T14a-2:** Added pick-starter-photos.mjs for all 60 licensed 800x533 WebP plates (Penguin replaced), attribution.json, cache notes and starter-photos.html.

- [x] **T14a-3c:** Added 4 starter story parts (`chunk_headings`, `size_it_up`, `weird_but_true`, `guess`) to CONTENT_RULES.md and validate-content.mjs with 4 bad fixtures + test; build passes.

- [x] **T11d:** Parents' Corner credits accordion now adds a `Story text` group listing all 60 manifest stories with their wiki article and one CC BY-SA 4.0 line; parents spec 44 pass phone + tablet.

- [x] **T-READER2:** Added the Back-aware 640px `Still a mystery!` card (jewel question-mark medallion, 16px+ text) after Word to know and before Quick quiz, hidden without `mystery`; explore spec 179 pass phone + tablet.

- [x] **T-FIX28:** Days Old steppers now show `+` on top and `-` below in all three columns with a balanced title; dual-viewport Days Old tests 10 pass.

- [x] **T-FIX26b:** Badge card is held while the Field Notebook is open and shows once on leaving (Explore/My Trophies unchanged); notebook + explore specs pass phone + tablet.

- [x] **T-POLISH15:** Trophies tablet row + 4-across badges, CalendarCheck Two Weeks icon, 25/50 story badges hidden, named next badge, new Deep Diver praise; 219 pass.

- [x] **T-FIX27:** `Days explored` and the 3/7/14 day badges now come from a permanent `wonderbook.days.v1` list that seeds from the reading log and never trims; explore spec passes phone + tablet.

- [x] **T-FIX26:** Badge card is fixed above the phone bar and bottom-center on tablet, and Notebook drawing/card saves check badges on the spot; explore spec 171 pass phone + tablet.

- [x] **T-POLISH14:** Wrong quiz picks show a `Your pick` icon tag; fact cards show Speed only for Animals/Dinosaurs and `N left` at 30 or fewer; explore spec passes phone + tablet.

- [x] **T-FIX24:** Each Keep exploring hop adds a Back step (walks earlier stories, 4th Back returns to Explore at same scroll) and skips the story just left; explore spec passes.

- [x] **T-POLISH13:** `New page` now shows a 4s `Saved to My saves` note on the fresh canvas with a 56px `Open` button into My saves; notebook spec 42 pass phone + tablet.

- [x] **T-FIX25:** Reader `Aa` panel uses `useOverlayHistory`; Back closes only the panel with focus on `Aa`, and tap/outside/Escape leave no extra step; explore spec passes phone + tablet.

- [x] **T-POLISH12:** Story hero shows the whole 3:2 photo centered, uncropped and ≤45vh; drawing tiles in My saves match the page paper; explore + notebook specs 212 pass phone + tablet.

- [x] **T-FIX23:** Shared `visibleBadges()` feeds My Trophies and Parents Corner so both show the same `X of 16`; parents spec 42 pass phone + tablet.

- [x] **T-FIX22:** Header star updates the moment a quiz star is saved (while the story stays open) and uses `1 quiz star` singular copy; explore spec 163 pass phone + tablet.

- [x] **T-FIX21:** Turning on My favorites resets the shelf to All and picking a shelf turns favorites off, so every saved story shows; explore spec 161 pass phone + tablet.

- [x] **T-FIX20:** Story pages keep topbar and tabs live (only page content inert), never set `aria-modal`, and tab taps close the story via history; explore spec 158 pass.

- [x] **T9c-4a:** Notebook `Stamps` button opens Back-aware My stamps: 12 round story-photo stamps from read.v1, unearned dashed outlines with hint, never padlocks; notebook spec 40 pass phone + tablet.

- [x] **T-CLEANUP:** Merged progress, quiz, recommend, trophies and days-old specs into `e2e/explore.spec.ts` (12 to 7 spec files); explore spec 157 pass on phone + tablet.
- [x] **T-POLISH11:** Read cards keep full colour with a green `Read` stamp on photo bottom-left plus sr-only `, read`; progress, smoke and explore specs pass.
- [x] **T-COPY1b-b:** Shortened kid copy in My Trophies, badges, Days Old and Time up, removed unused keys, updated specs, and added 360x740 fit checks.
- [x] **T-COPY1b-a:** Notebook copy: My saves list/chip/status, Name/Home card fields, Pencil brush, two intro lines removed, 360x740 fit test; notebook spec 36 pass.
- [x] **T-COPY1a:** Shortened Explore + Story kid copy (`{count} stories` / `1 story`, merged empty-search line, `Find a story`, shorter quiz/reader/fact-card/`Surprise me` labels) and updated explore/progress specs.
- [x] **T-FIX18:** Re-cropped Emperor Penguin (top-anchored) and Petra (landscape Argenberg CC BY 4.0) plates so heads and facade top stay in frame; attribution updated; build passes.
- [x] **T9c-3b:** Story fact card form previews the story photo with a 56px default-on `Use the story photo` switch, saves it without touching older cards, and My entries shows it above the stats; explore + notebook specs pass phone + tablet.
- [x] **T-FIX19:** Picked for you keeps its three cards while the kid stays on Explore (hearting one no longer swaps the row), and re-picks only on reopen, shelf/search/filter change or story return; recommend + explore specs pass phone + tablet.
- [x] **T-POLISH10:** Phone Picked cards wrap full titles (no `...`) with plain 14px reasons; shelf reasons read `More animals`; recommend + explore specs pass.
- [x] **T-POLISH9:** Shelf chips now snap between subjects (only the press animates), so at the next frame only the tapped chip carries active styling; explore spec 72 pass phone + tablet.
- [x] **T-POLISH8b:** Picked for you waits for a first read/heart, skips Today's Discovery, shows real reasons only, and tablet grid is 3 across; explore + recommend specs 86 pass.
- [x] **T-POLISH8a:** Phone shelf chips scroll in one 56px row, favorites + Surprise Me share a row, new kids see `5 stories` with no header 0, and <380px hides the app name; explore + progress specs pass.
- [x] **T-FIX17:** Search now shows whole shelves by name (`animal`/`animals`, `space`, `history`), forgives one-letter typos in titles/tags (`wale`, `pengin`), and empty results show 3 story picks plus Surprise Me, all Back-aware on phone + tablet.
- [x] **T-FIX16:** Today's Discovery opens the full Explore reader (`I read it!`, quiz, heart) and counts toward shelves; DiscoveryStory removed; explore + smoke specs pass.
- [x] **T-FIX14:** Phone Trail cards are now 86px photo-thumb rows with inline hearts; the first story card peeks 70px above the tab bar on 390x844; explore + recommend specs 77 pass.
- [x] **T9c-3a:** Every story ends with a 56px `Make a fact card` button opening a Back-aware dialog prefilled with title, habitat and first fact plus 3 fact chips, Speed/Size bars and local card save; explore spec passes phone + tablet.
- [x] **T-RECO2:** Explore adds a 3-card `Picked for you` row (phone scroll, tablet row); Surprise Me and Keep exploring show Trail reason lines; recommend 16 pass.
- [x] **T-RECO1:** Added src/content/recommend.ts local scoring, iconic cold start, 4th-pick least-explored shelf, 5-pick history and reason copy; recommend 12 pass.
- [x] **T-SCHOLAR1b:** Scholar quizzes swap one recall question for a harder why/how question per story; Scholar reads save to `wonderbook.scholar.v1` for the new Deep Diver badge; quiz + progress specs 42 pass.
- [x] **T-SCHOLAR1a:** Explorer kids can tap a 56px `Try the Scholar version` button after finishing a story to swap the reader to `scholarBody` at the top, keeping their saved level; explore spec 59 pass phone + tablet.
- [x] **T-PROG4b:** Time's Up card shows today's stories and stars in plain words (no streaks); Parents' Corner Daily Reading Log adds read-only badges and stats summary; parents spec 40 pass on phone + tablet.
- [x] **T14a-3:** Added scripts/validate-content.mjs into npm run build: license allowlist, attribution, em dashes, links, readability, related_ids/tags, kid-safety scan; current content passes.
- [x] **T-PROG4a:** Explore now shows a once-a-day Welcome Back card with stories read and the next badge, hides on first open or zero stories, and dismisses with one 56px tap; progress spec 32 pass on phone + tablet.
- [x] **T14a-1:** scripts/fetch-starter-sources.mjs caches batched wiki text, images + Commons licenses in .content-cache/ (--offline, short-page report; 2 simple_wiki null).
- [x] **T6b:** My Trophies now shows a 4-constellation Star Chart that lights one star per finished Quiz on its shelf and unlocks the central Wonder Star when all stars are lit; trophies/progress specs pass on phone + tablet.
- [x] **T-POLISH7:** Notebook now hides its page heading (keeps sr-only h1), fills the tablet screen, uses equal 22px bold action icons with Books for My entries, and shows a one-line `Notebook` tab label with `Field Notebook` aria-label; notebook spec 34 pass on phone + tablet.
- [x] **T-READER1b:** Today's Discovery now opens as a no-backdrop `page` Modal with its 120px framed photo in a 640px column below header/rail; explore + smoke specs pass on phone + tablet.
- [x] **T-READER1a:** Explore story reader now opens as a full page (`Modal` `page`): below header on phone, beside rail on tablet, no backdrop, wide hero, 640px column; specs 74 pass.
- [x] **T-POLISH6:** Removed Explore's `Try this` card and added an `All about me` card at the top of My Trophies with a 56px Days Old button that is Back-aware; trophies, days-old, explore and design-rules specs pass on phone + tablet.
- [x] **T-FIX13:** Removed auto read check and stamp; story now ends with 56px gold `I read it!` button that becomes `You read this story!` badge and marks `read.v1` once; progress spec 24 pass.
- [x] **T-POLISH5:** Header now 64px tall (`--topbar-height`) with a 44px medallion, one-line name, no tagline, and 56px controls; explore and design-rules specs pass on phone + tablet.
- [x] **T-FIX12:** `.content` pads every layout with `calc(24px + var(--wb-safe-bottom))`; full-screen views clear the gesture bar too; design-rules 12 pass on phone + tablet.
- [x] **T-PROG3c:** New badges show a non-blocking celebration card with celebrating Rex, specific praise and the celebration earcon once per badge in `wonderbook.badges.v1`; progress spec 24 pass.
- [x] **T-FIX11:** Stories count as read only after 20s at the visible stamp or a first quiz answer; `read.v1` only grows and Surprise Me uses `wonderbook.surprise.v1`; progress spec 18 pass.
- [x] **T-PROG3b:** Explore shelf tiles now show `2 of 6` read progress under each subject label from `wonderbook.read.v1`; progress spec 14 pass on phone + tablet.
- [x] **T-PROG3a:** Every story ends with a calm `Story read!` stamp (40px forest check mark, ink text on a dashed parchment tag) above the quiz; progress spec 12 pass on phone + tablet, smoke AA 24 pass.
- [x] **T-PROG2:** Added a 56px gold header star count that opens a Back-aware `MyTrophies.tsx` with stats, shelf progress bars and a 16-badge shelf; trophies spec 6 pass.
- [x] **T-PROG1:** Added `src/content/progress.ts` counts + 16 `en.json` badges, `nextBadge()` hints and saved dates in `wonderbook.badges.v1`; dual-viewport progress spec 10 pass.
- [x] **T9c-2:** Fact Card form previews the current drawing with a default-on `Use my drawing` switch, saves optional `pageId`, and My entries shows the picture above stats or a soft medallion; notebook spec 32 pass.
- [x] **T9c-1:** `New page` saves drawings (600px WebP/JPEG thumbs) to IndexedDB max 60 and migrates the old page; My entries mixes drawings + cards with a Back-aware viewer, Keep drawing and two-tap delete; notebook spec 30 pass.
- [x] **T-FIX10:** Screen-time now treats a stored future `dateKey` as a fresh today, so a fixed device clock never leaves the kid locked out every day; parents spec 34 pass on phone + tablet.
- [x] **T-FIX9:** Notebook now flushes pending saves on unmount/pagehide/hidden, keeps all strokes with compact rounded points, and only warns on full storage; notebook spec 22 pass.
- [x] **T-POLISH4c:** Wrapped all 7 `:hover` rules in theme/shell CSS under `@media (hover: hover) and (pointer: fine)` so taps keep only the 3D `:active` press; dual-viewport smoke/sound/explore specs 85 pass.
- [x] **T-POLISH4b:** Reader and Discovery story blocks share one centered 640px column; phone glossary definitions run full width below Rex; explore spec 57 pass with tablet left-edge test.
- [x] **T-POLISH3b:** Phone notebook canvas now 56vh (>55% screen) with compact one-row actions, named paper swatches and a 260px tablet rail so all 4 papers sit in one row; notebook spec 18 pass.
- [x] **T-POLISH4a:** Phone Discovery stacks text over a full-width Read story beside the 80px photo, hides the header tagline and zero favorites count; dual-viewport tests pass at 360x740, 390x844 and tablet.
- [x] **T-POLISH3a:** Removed parent privacy lines from Kid Mode copy (notebook, quiz, Days Old) and set notebook hint to "Draw with your finger"; dual-viewport specs pass.
- [x] **T-POLISH2e:** Explore buttons share gold primary + cream ghost secondary styles; Days Old moved to a compact Try this card; favorites + Surprise Me left-aligned 10px; card Read story links pinned; dual-viewport spec passes.
- [x] **T-POLISH2d:** Tablet walnut header now spans full width above the left rail, sound toggle uses calm brass, gold buttons brighten for dark-ink contrast, search clear is 56px; explore, smoke and tablet-wide specs pass on phone + tablet (also refreshed a stale Blue Whale focus assertion).
- [x] **T-POLISH2c:** Full-screen views now show only a left `<- Back` exit (X and bottom close removed); locked gate keeps only the 56px X; explore, parents, smoke, sound and days-old specs 115 pass on phone + tablet.
- [x] **T-SOUND1b:** `RexMascot` now plays the bundled `rex-pop` earcon on pop-in (silent under reduced motion); dual-viewport sound spec 4 pass.
- [x] **T-POLISH2b:** Capped reader prose/facts/glossary at 640px centered, matched facts weight to body, one Rex per story, added `photoFocus` for Blue Whale, thin modal scrollbar, 3-across quiz on tablet; explore + quiz specs pass on phone + tablet.
- [x] **T-POLISH2a:** Added 5-step Kid Mode type tokens (`14/16/19/24/32px`, 14px floor), switched shell/explore/theme CSS to them, Explorer reader body 19px; explore + parents dual-viewport specs pass.
- [x] **T-MASCOT1c:** Quick Quiz star unlock now pops in the `celebrating` Rex beside the earned-star lines and plays the `celebration` earcon; quiz spec 6 pass on phone + tablet.
- [x] **T6a:** Reader now ends with a 3-question Quick Quiz per Starter story with gentle why lines, shuffled free retry and `wonderbook.stars.v1` star saved on pick 3; quiz spec 6 pass.
- [x] **T-QA1c:** Added `npm run audit:lighthouse` (`scripts/audit-lighthouse.mjs`) serving `dist/` and auditing phone + tablet for Performance >=90, A11y >=95, CLS <0.1; both pass 100/100/0.003.
- [x] **T-QA1a:** Added `@axe-core/playwright` WCAG 2.x AA gates (contrast, headings, alt) to smoke on phone/tablet and tablet-wide 1280px; fixed 3 badge contrast tokens; 25 pass.
- [x] **T-QA1b:** Added `scripts/check-android-artifacts.mjs` (`npm run verify:artifacts`) to check `.so` STORED 16 KB zip/ELF alignment and `<30 MB` APK / `<180 MB` AAB budgets.
- [x] **T13a:** Parents' Corner now has a Back-aware *Attribution & Licenses* dialog covering Wikipedia CC BY-SA 4.0 text, photo licenses, font and icons; parents dual-viewport 30 pass.
- [x] **T-A11Y1:** Nested Modals now keep `aria-modal` only on the top dialog and mark covered overlays `inert` + `aria-hidden`; parents 28, smoke 38, notebook 16 and explore lightbox pass.
- [x] **T11c:** Parents' Corner now has a Back-aware, in-app Privacy Policy summary with no external links; parents dual-viewport 28 pass.
- [x] **T11b:** Parents' Corner now shows a 7-day Daily Reading Log and 15/30/45m Screen-Time Timer with a friendly Back-aware Time's Up card; parents dual-viewport pass.
- [x] **T11a:** Parents' Corner now has a two-step Reset local data control that clears every `wonderbook.*` key and returns to first-launch setup; parents dual-viewport 22 pass.
- [x] **T9b-2:** Field Notebook now has a Back-aware My entries list of saved Fact Cards (newest first) with a two-tap delete on every card; notebook spec 16 pass on phone + tablet.
- [x] **T9b-1:** Field Notebook now has a fill bucket and Back-aware Fact Card form (title, Speed/Size bars, habitat, fun fact) saved under `wonderbook.cards.v1`; notebook spec 14 pass.
- [x] **T9a:** Shipped live Field Notebook drawing page with 6 colors, sketch pencil, 3 brushes, eraser, 4 papers, Undo, autosave and Back-aware New card; notebook spec 10 pass plus smoke 20.
- [x] **T17:** Added offline Days Old activity with 56px month/day/year steppers, local calendar math, next birthday countdown, date fact, zero saving, dual-viewport Back tests.
- [x] **T-MASCOT1b:** Word-to-know card now shows the decorative peeking Rex in its own side column on phone and tablet, with geometry, one-shot pop-in and Back tests; explore spec 52 pass.
- [x] **T5b-2:** Reader hero tap opens a Back-aware photo lightbox with double-tap/pinch zoom (max 4x), clamped pan, parchment caption strip, small bundled credit, 56px X; explore spec 49 pass.
- [x] **T-FIX8:** `openNativeDb` now always creates/reuses its SQLite connection idempotently before open, and overlays close on backdrop only when pointer-down and pointer-up both land there; parents dual-viewport 20 pass.
- [x] **T-LEARN1d:** Added a 56px Surprise Me button next to My favorites that opens a random unread story, tracks reads locally, and passes dual-viewport Back tests.
- [x] **T-FIX7b-2:** Today's Discovery now refreshes on `visibilitychange`/focus past local midnight, and `README.md` clearly splits Shipped Now vs Roadmap; dual-viewport test added.
- [x] **T-FIX7b-1:** Search now matches word starts only in the active reading level body plus title/hook/facts/glossary, and cards, shelf filter and reader share one Heart favorite icon; explore spec 41 pass on phone + tablet.
- [x] **T-FIX7a:** Parent gate now asks 16-29 × 12-19 and persists `{ wrongAttempts, lockedUntil }` in `wonderbook.gate.v1` so close/reopen and cold start cannot skip the 30s rest.
- [x] **T-LEARN1c:** Reader now ends with two stable *Keep exploring* next-read cards (shelf fallback via `relatedStories`) that swap the story at scrollTop 0 and stay Back-aware.
- [x] **T-LEARN1b:** Today's Discovery now rotates daily by local date across Earth + 12 bundled stories with matching photo/text/facts and dual-viewport Back test.
- [x] **T-LEARN1a:** Added `glossary` (2 kid-simple words) to all 12 Starter stories, a flat Word to know reader card, glossary-aware search, and a dual-viewport explore test with Back.
- [x] **T-FIX6b:** Kid Mode ergonomics polish wrapped: compact phone Discovery banner, Back/heart/Aa reader bar, empty-search story idea chips, and flat read-only preview pills with beveled tappable controls only.
- [x] **T-FIX6b-11:** Read-only preview pills (feature chips, dots, preview cards, shelf badges/counts) are now flat with no 3D bevels while tappable controls keep their bottom lip; explore dual-viewport spec 31 pass with Back close.
- [x] **T-FIX6b-12:** Empty search now shows four 56px "Try these stories" chips (Whale/Moon/Bees/Volcano) that fill the search box and show real stories; explore dual-viewport spec passes with Back close.
- [x] **T-FIX6b-10:** Reader bar now has a 56px `← Back` on the left plus a favorite heart and `Aa` size popover on the right; explore dual-viewport 27 pass, Back asserted.
- [x] **T-POLISH1b-2b:** Parent Setup adds a 2-up Sound effects On/Off choice wired to `wonderbook.sound.v1` + `<html data-sound>`; parents dual-viewport 18 pass.
- [x] **T-POLISH1b-2a:** `loadSoundMuted()` now caches the saved mute flag in memory (updated by `saveSoundMuted()`), so taps never re-read `localStorage`; sound spec asserts one boot read + zero tap reads on phone + tablet.
- [x] **T-POLISH1b-1:** `Modal` now portals to `body` and marks `.app-shell` inert with stable `onClose` ref; sound button has static label + correct `aria-pressed`; reader text is primary ink; explore/sound/smoke pass.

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
