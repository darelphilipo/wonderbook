# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T12b (Support Card, Part 2: Google Play):** Do after T12a. The plan is approved, see `.autopilot/research/T12a.md`, so the new plugin needs no `PLAN_REQUEST.md`. Add `@capgo/native-purchases` pinned to exactly `8.11.2` (made for our Capacitor 8, uses Billing Library 9.1.0; version 9 needs Capacitor 9) and connect it in `src/platform/purchases.ts` only, loaded with a dynamic import when Parents' Corner is opened, never at app start. Support is bought as `isConsumable: true`, so a family can support again. When Parents' Corner opens, finish any support purchase left over from before. Check that the merged Android manifest has the billing permission and still no `AD_ID`. In the same run update section 3 and the Effective Date of `public/privacy.html`, the in-app privacy points, the licenses list (MPL-2.0) and README. Add a script test that the plugin is imported in that one file only. Offline, on the website and before the products exist in Play Console, the card stays hidden and nothing breaks.

## Waiting for a Story Check (Do Not Pick)
> The owner moves the next one to `## Queue` after the stories before it are checked, with no blank line under that heading.

## Waiting for P1 (Do Not Pick)
> When P1 is Done, move these to `## Queue` in this order, with no blank line under that heading.
- [ ] **T-INK3 (Edit Cards & Name Drawings, After Launch):** Pick only after P1 is Done. In My saves every drawing is called `Drawing`, and a Fact Card can only be deleted. Add `Edit` to a Fact Card, opening the same Fact Card form filled in, saving over the same card with its date and picture kept. Let the kid give a drawing a name (24 letters at most, default `Drawing`), saved with the page. Reuse the one shared form, no second copy. Tests on phone and tablet: edit a card and see the change after a reload; name a drawing; Back closes each view in one step.
- [ ] **T16 [research]:** Build **World Explorer Map** (100% offline using ISC/Public Domain `world-atlas` TopoJSON): continent filter pills, tap-a-country highlight, flag + capital/language/population card, and a Random Country button (Phone + Tablet). Load this screen with `React.lazy` so it stays out of the main JS file. Before this is queued the owner decides if the map is free or a paid extra. If paid, it is one `extra` product in `src/content/store.ts`, kids see no trace of it until it is bought, and `Restore purchases` appears in Parents' Corner in the same run.

## Done

- [x] **T-PICTURES (Fix Newest App Pictures):** Tablet story sheet stops above the floating bar; starred quiz answer keeps its reward and answers whole; readable disabled Save card; fine items logged.
- [x] **T12a (Support Card, Part 1: The Card and Its Rules):** Added `store.ts` rules, never-throwing `purchases.ts` adapter, hidden-until-priced `SupportCard` in Parents' Corner, copy, and phone/tablet tests.
- [x] **T-LAYOUT (Fix What the App Pictures Show):** Guess Sound is centered vertically; phone story text scrolls above the fixed bar; notebook swatch row is clear (8px gap) and recorded in `pictures-fine.txt`.
- [x] **T-TOPICS (Search: Topics to Tap):** Search shows `Or tap a topic` with 8 round chips that fill the box and show results from the top without opening the keyboard; phone and tablet tests pass.
- [x] **T-NEW29b (New Look: Clean the Rules):** Merged section 0 into DESIGN_SYSTEM.md, removed old-look and redesign process lines, synced AGENTS/CONTEXT/README, build passes.
- [x] **T-NEW29a (New Look: Clean the Styles):** Removed dead edge/lip/old-alias tokens, glossy medallion vars, unused classes (old buttons, header rests, reader scholar/fact-card) and zero-shadow lines; CSS stays 30.25 KB gzip, nothing changes visually.
- [x] **T-NEW28c (New Look: The Photo Viewer):** Photo viewer now has a black page, flat round white X and arrows, white caption on the dark fade and steady arrows on every photo.
- [x] **T-NEW28b (New Look: Time's Up and Who Is Reading?):** Time's Up is one calm flat color with sleepy Rex and a yellow next step; the reader picker has flat white tiles with each reader's round picture and level ring.
- [x] **T-CLEANUP:** Merged progress, quiz, recommend, trophies and days-old specs into `e2e/explore.spec.ts` (12 to 7 spec files); explore spec 157 pass on phone + tablet.

## Manual Play Console Checklist (Owner Only — Do Not Pick in Autopilot)
- [x] **P-CONTENT (Automated):** No manual review. Every 10 new stories get their own review run in T14a-4 that checks them against their source, and `npm run build` runs the validator and fact check on every run.
- [x] **P-QA1 (After T-POLISH3b is Done):** Apply patch 2 from `~/wonderbook-patches/2-design-rules-test.patch` to add `e2e/design-rules.spec.ts`, then commit and push it. Claude: remind the owner when T-POLISH3b is in Done.
- [ ] **P0a:** Create Play Console app listing (Target Audience: Ages 6–8 & 9–12), reserve package ID, enroll in Play App Signing, and configure release keystore secrets in GitHub (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
- [ ] **P0b:** Complete Play Console Payments Profile + India RBI **BillDesk KYC verification** so international IAPs are enabled.
- [ ] **P0c:** Link live Privacy Policy (`https://darelphilipo.github.io/wonderbook/privacy.html`) in Play Console Store Listing & Data Safety form (declare zero data collected/shared).
- [ ] **P1 (Right after T14a-5, T14a-5b, T11d and T-PHOTO1c):** Trigger `build-aab.yml`, upload first signed `.aab` to **Closed Testing**, and onboard **15–16 Android testers** (staying above the 12-tester floor for 14 consecutive days) while `T4` & `T7a` are built. Device check: open a story, then My Trophies, press hardware Back twice and the app stays open.
- [x] **P-PRICE (Decided Dec 30, 2026):** All 198 stories, both looks and every feature of the first release are free, with a support card in Parents' Corner. Only new things made later may be paid.
- [ ] **P2 (After T12b, needs P0b and one uploaded `.aab` that has T12b in it):** In Play Console create three one-time products with these exact ids: `support_small`, `support_medium` and `support_large` (for example $1.99, $4.99 and $9.99, with lower prices for India). Until they are active the app shows no card. Then add yourself as a License Tester and check on a real phone: buy, cancel, buy the same one again, and open Parents' Corner offline. In the store listing say `Every story in the app today is free`, never that everything will always be free, and check the Data safety form again.
- [ ] **P-SCALE (Before planning more than 60 stories or any Expansion Pack):** Decide the content source with Claude: keep fetching from Wikipedia with `scripts/fetch-starter-sources.mjs`, or switch to a Kiwix Simple Wikipedia download for text plus Commons for full-size photos and licenses. Signs it is time: a few hundred articles planned, slow fetches or Wikimedia rate limits, or a need to build content offline.
