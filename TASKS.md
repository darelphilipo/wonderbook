# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-FIX32 (Surprise Me Shows Every Story):** Bug: in a 40-tap test a new kid saw only 8 of the 60 stories, over and over. Causes in `src/content/recommend.ts`: `pickSurpriseRecommendation` only picks from the top 3 scored stories (`TRAIL_PICK_LIMIT`), history keeps just 5 ids (`SURPRISE_HISTORY_LIMIT`), cold start limits picks to iconic stories, and `pickIndex` comes from the 5-id history so the every 4th tap rule stops after tap 5. Fix: (1) Surprise Me picks at random from the whole pool, not the top 3. The pool is every story the kid has on the device (Starter now, plus any unlocked pack later), never a hard-coded 60, and saved ids for stories that are gone are dropped. (2) Keep a full cycle in `wonderbook.surprise.v1`: unread stories not yet shown come first, then any story not yet shown; when every story has been shown, start a new cycle, and the first pick of the new cycle is never the story shown last. Old saved lists of 5 ids keep working (no data wipe). (3) Keep every 4th tap from the least-explored shelf, using a tap count saved in the same key (or a small `wonderbook.surprise.count.v1`), still random inside that shelf. (4) Drop the iconic-only cold start limit, keep the reason line under the title. (5) Remove the unused `pickSurpriseStory`/`pickUnreadArticle` in `src/content/explore.ts` if nothing else uses them, and update their tests. Tests: update the `SURPRISE_HISTORY_LIMIT` and every 4th tests in `e2e/explore.spec.ts`; add a unit test that N picks (N = pool size) with a seeded random give N different stories and pick N+1 is not pick N; add a phone and tablet test that 8 taps of Surprise Me open 8 different stories, with `page.goBack()` back to Explore. (6) When a shelf is on (for example Space), Surprise Me picks from that shelf only, using the same cycle rules; when My favorites is on and the kid has 2 or more favorites, it picks from favorites. Add one test for each.
- [ ] **T-FIX33 (Empty Search Help & Fresh Pick Reasons):** (1) When a search finds nothing because a shelf or My favorites is on, but the same words match stories on All, say why and offer a way out: show `No "{query}" stories in {shelf}.` (or `None of your favorites match "{query}".`) and a `Search all stories` button that turns the shelf and favorites off and keeps the words. Keep the 3 try cards, but take them from the active shelf when one is on. All copy in `src/i18n/en.json`. (2) Bug: un-hearting a story on the Explore grid leaves `Because you liked <that story>` under Picked for you (seen with The Rose-Red City). When a heart is turned off and any shown pick names that story as its reason, work out the picks again (call `nextPickRound`). Tests on phone and tablet: Space on + search `whale` shows the note and the button, the button shows whale stories on All; un-heart the liked story and the old reason is gone.
- [ ] **T-FIX31 (Number Commas Check):** In `scripts/validate-content.mjs`, fail any pack text with a number of 5 or more digits without commas, and any 4 digit number right before a unit (`km`, `m`, `mm`, `kg`, `g`, `sq`), for example `4800 km` must be `4,800 km`. Years (like 1969 or 2061) stay as they are. `check-grounding.mjs` already accepts commas. Add a case to `scripts/test-check-grounding.mjs` or the validator test if one exists. All 60 stories already pass this rule.
- [ ] **T9c-4b (Place Explorer Stamps):** Tap a stamp in My stamps to place it on the Field Notebook page; keep it dragged and resized with two fingers, saved with the page strokes and loaded back with the drawing. Dual-viewport tests.
- [ ] **T4:** Build offline local storage layer (`@capacitor-community/sqlite` with IndexedDB fallback on web) supporting FTS5 article search, single bulk-transaction seeding (preventing cold-start ANRs on low-end phones), schema-safe migrations (never wiping stars/drawings), Starter seed data (25+ rich sample articles across Animals, Science & Space, World History), and local profile/stars tables.
- [ ] **T5b-3 [research]:** Add opt-in Android TTS Read Aloud (`0.85x / 1.0x`) via a Capacitor speech plugin with graceful fallback when offline voice data is unavailable — **Complexity Gate:** native plugin install needs `bundle-plan-context.mjs`. **Section play buttons:** keep the one Read Aloud button in the reader bar (reads the whole story), and when a story has `chunk_headings` (from T14a-3c) also put a 56px play button beside each section heading that reads only that section, so a 6 year old can listen in short parts. Only one thing plays at a time: starting a section stops anything already playing, and the same button pauses it. The section being read gets a soft highlight. Stories without `chunk_headings` show only the bar button. Copy in `src/i18n/en.json`. Playwright on phone and tablet: each section button reads its own section, Back or closing the story stops the voice.
- [ ] **T11 [research]:** Remaining Parents' Corner extras after T11a/T11b/T11c: **"Read Myself Only"** toggle (hides Read Aloud once T5b-3 ships), Profile Manager (after T10). (The text credits moved to T11d.)
- [ ] **T7 [research]:** Build **Wild Sound Lab** tab: exotic/extreme wildlife soundboard (Blue Whale, Orca, Tiger, Cheetah, Howler Monkey, Cicada, Kookaburra, Owl — no toddler farm animals), real photo + acoustic fact, TTS animal name before call, animated soundwave ring, and timed **Guess the Sound** challenge (verify `.ogg` Opus playback in WebView).
- [ ] **T12 [research]:** Build **Offline Expansion Pack Store** inside Parents' Corner: integrate a Capacitor Billing plugin on **Google Play Billing Library 8.0+ / 9.0** (`PendingPurchasesParams` enabled for one-time products, real purchase acknowledgment & restore flow), unlock **bundled-in-AAB** expansion packs locally (100% offline, zero CDN), show pack cards with exact article counts, prominent **Restore Purchases** button, and Family Link troubleshooting tip.
- [ ] **T8 [research]:** Build **Top 10** Record-Breakers tab: 5 curated lists (*Fastest*, *Biggest*, *Deepest*, *Hottest*, *Strangest*) where every ranked card opens its full offline article (vertical stack on Phone, horizontal record carousel on Tablet).
- [ ] **T10:** Add **Local Sibling Profiles** (kid-switchable on home; Add/Edit/Delete locked in Parents' Corner) + 4 selectable Evergreen Themes with distinct atmospheric backdrops (**Storybook** warm wood/parchment, **Space** cosmic navy, **Jungle** safari sunset, **Ocean** deep reef).
- [ ] **T13b:** Wire native Google Play In-App Review prompt (**strictly triggered inside Parents' Corner behind the parental gate**, never in Kid Mode). **Complexity Gate:** native plugin install needs `bundle-plan-context.mjs`.
- [ ] **T14b:** Scale content pipeline (`scripts/build-expansion-packs.mjs`) to bundle 300–500 Explorer/Scholar articles across Starter + paid bundled Expansion Packs while keeping total `.aab` size safely under Play Store's 200 MB base limit. Strictly follow `CONTENT_RULES.md`, `content/manifest.json` (`planned_expansion_packs`), and pass `scripts/validate-content.mjs`.
- [ ] **T15 [research]:** Build **Interactive Solar System Orrery** (Space Pack centerpiece, 100% offline SVG/Canvas): animated orbiting planets with Play/Pause and speed toggle; tapping any planet opens its NASA photo, structured stats (e.g. Earths-inside scale), and full WonderBook story (Phone + Tablet).
- [ ] **T16 [research]:** Build **World Explorer Map** (World Countries Pack centerpiece, 100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet).
- [ ] **T-READER4 (Guess First, After Launch):** Pick this only after T14a-5 and T11d are Done. Before the story text, show a `Guess first!` card with `guess.question` and 3 choice buttons (56px). Picking one only marks it: no right or wrong, no stars, no score. When the kid taps `I read it` (or reaches the end of the story), show `You guessed X. The answer is Y!` with a happy note either way. A `Just read` button hides the card. Save the pick per story locally so a reopened story does not ask again. Hide the card when a story has no `guess`. Copy in `src/i18n/en.json`. Playwright on phone and tablet, including Back closing the story as before.
- [ ] **T-SCHOLAR2 (Harder Scholar Question, 10 Stories per Run, After Launch):** Pick only after P1 is Done. T14a-5 dropped the old hand-written `scholarQuiz` swaps, so Scholar kids now get the same 3 questions as Explorer kids. Bring back one harder why or how question per story: (1) In the first run, add an optional `scholar_quiz_swap: { index, question: { prompt, choices, answer, because } }` field to the pack format, check it in `scripts/validate-content.mjs` (index 0 to 2, 3 choices, answer 0 to 2, a why or how prompt, different from every quiz and guess question) and in `scripts/check-grounding.mjs` (numbers in the source), and make the mapper in `src/content/explore.ts` build `scholarQuiz` by swapping that one question in. Change the e2e test `Scholar kids and Try-the-Scholar use the same quiz...` back to checking the harder question for a story that has a swap; never skip or delete a test. (2) Each run writes the swap for the next 10 stories in pack order, grounded only in `content/sources/<id>.txt` and following the Story quality and Answer spots rules in T14a-4, then runs `npm run build`. Keep this task In Progress with a Handoff (`N of 60 done. Next: <id>`) until all 60 have a swap.
- [ ] **T-ENGAGE1 (Wonder Collection in My Trophies):** Pick only after T14a-5, T11d and T12 are Done (after launch). Add a `My collection` section to `MyTrophies.tsx`: a grid of every story's round photo stamp (reuse the T9c-4a stamp), with `12 of 60 found` counting all stories in the app. A stamp not found yet shows a dashed outline with its shelf medallion and a `?`, never a padlock and never the photo. Tap a found stamp to open that story (Back returns to My Trophies); tap a `?` to show a hint like `Read an Animals story to find it.` Stamps come only from reading, never at random. 4 across on phone, 6 across on tablet, copy in `src/i18n/en.json`. Playwright on phone and tablet, with a `page.goBack()` check.
- [ ] **T-ENGAGE2 (This Week Row):** Pick only after T14a-5, T11d and T12 are Done (after launch). Add 7 day circles (Monday to Sunday) to the My Trophies stats, from `wonderbook.days.v1` (T-FIX27). A day with reading gets a filled circle with a check, and today gets a ring. Line below: `You explored 3 days this week!`, or `Read a story to light up today!` when the week is empty. No flame, no streak count, no `keep it going`, no marks for missed days, nothing red. The row starts fresh each Monday without saying anything was lost. Use the device's local date. Playwright on phone and tablet, with a mocked clock for the Monday reset.
- [ ] **T-ENGAGE3a (Rex Grows With You, replaces T6c):** Pick only after T14a-5, T11d and T12 are Done (after launch). Rex earns gear as the kid reads: backpack at 5 stories, explorer hat at 15, compass at 30 (progress only goes up). Gear is simple original SVG, or CC0 / CC BY 3.0 Game-icons.net motifs credited in Parents' Corner, laid over the existing Rex WebP poses with an anchor per pose. No new Rex drawings and no AI art. Show Rex in his current gear at the top of My Trophies with `Rex grows when you read. Next: explorer hat at 15 stories.` New gear plays the existing badge celebration card once. Save earned gear in `wonderbook.rex.v1`. Playwright on phone and tablet.
- [ ] **T-ENGAGE3b (Name Your Rex and Pick His Gear):** Do after T-ENGAGE3a. In My Trophies, the kid can rename Rex (letters and spaces only, 12 at most, default `Rex`, saved in `wonderbook.rex.v1`, one per profile once T10 is Done) and pick which earned gear he wears in a Back-aware sheet. Gear not earned yet shows a dashed outline with `Read 10 more stories`, never a padlock. Rex's name appears in My Trophies and in gear celebration lines. Copy in `src/i18n/en.json`. Playwright on phone and tablet, with a `page.goBack()` check.

## Done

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
- [ ] **P1 (Right after T14a-5, T14a-5b and T11d):** Trigger `build-aab.yml`, upload first signed `.aab` to **Closed Testing**, and onboard **15–16 Android testers** (staying above the 12-tester floor for 14 consecutive days) while `T7` & `T12` are built.
- [ ] **P2 (After T12):** Create real one-time IAP SKUs in Play Console and test purchase + restore on a real Android device via **Internal Testing** with License Testers.
- [ ] **P-SCALE (Before planning more than 60 stories or any Expansion Pack):** Decide the content source with Claude: keep fetching from Wikipedia with `scripts/fetch-starter-sources.mjs`, or switch to a Kiwix Simple Wikipedia download for text plus Commons for full-size photos and licenses. Signs it is time: a few hundred articles planned, slow fetches or Wikimedia rate limits, or a need to build content offline.
