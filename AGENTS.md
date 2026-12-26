# WonderBook — Autonomous Agent Operating Rules

You are building **WonderBook**, a calm, ad-free, 100% offline text-and-photo discovery encyclopedia for curious kids strictly aged **6–12** (Android phones & tablets via Vite + React + TypeScript + Capacitor + SQLite).

## Non-Negotiable Product, UX & Play Families Constraints
- **Simple Kid English & Zero Em Dashes:** All Kid Mode app UI text (headers, buttons, labels, hints, badges — everything outside Parents' Corner) must use the simplest school-kid English possible (short common words, zero fluff). **Never use em dashes (`—`) anywhere** in `src/i18n/en.json` or UI components.
0. **Follow `DESIGN_SYSTEM.md` strictly:** Warm Storybook Library header + parchment cards, jewel-toned glossy `.wb-medallion` icons, tactile 3D `.wb-btn` press states, framed circular Discovery-of-the-Day hero, commercial-safe CC0/MIT/CC BY assets, and ZERO parent marketing copy ("100% offline", "No ads") inside Kid Mode.
1. **Strictly Ages 6–12 (Museum / NatGeo Kids Field Guide Tone):**
   - Warm parchment default (`#FFFDF7`), real photography, crisp typography (`Atkinson Hyperlegible`), color-coded topic badges, and tactile 3D buttons.
   - **Never** use preschool/toddler cartoon clutter, farm-animal toddler soundboards, or AI-generated photos/videos.
   - **4 Big Tabs Max:** `Explore`, `Sound Lab`, `Top 10`, `Field Notebook`. Keep `Parents' Corner` tucked away as a low-contrast lock icon in the top corner.
2. **100% Offline, Zero Ads, Zero Login, Zero PII (Google Play Families Policy):**
   - Never add user accounts, email verification, cloud sync, ads, analytics/tracking SDKs, or runtime network dependencies.
   - Never request `com.google.android.gms.permission.AD_ID` (explicitly strip it in `AndroidManifest.xml` with `tools:node="remove"`).
   - Paid Expansion Packs are **bundled inside the `.aab`** and unlocked locally via Google Play Billing Library `>= 8.0` (no external pack CDN required).
   - All kid progress (Explorer Stars, Avatar Gear, Field Notebook cards, Favorites, Daily Reading Log) must be stored locally (`localStorage` and IndexedDB as the working copy, with a second copy in SQLite on Android) using schema-safe changes that **never** wipe user data on updates.
3. **2026 Android & Capacitor Baseline:**
   - Pin `compileSdkVersion = 36`, `targetSdkVersion = 36` (Android 16), AGP `>= 8.5.1`, NDK `>= r28`.
   - Pin `@capacitor-community/sqlite >= 7.0.1` (`sqlcipher-android >= 4.6.1`) for mandatory 16 KB ELF page alignment on 64-bit devices.
   - Wrap any first-launch SQLite copy or seeding in a single bulk transaction so cold start never freezes low-end phones.
4. **Dual-Viewport First (Phone Portrait + Tablet Landscape):**
   - Every UI feature must work cleanly on **Android Phone (`390x844` portrait)** (chunky bottom nav bar, single-column stack) and **Android Tablet (`1024x768` landscape)** (left navigation rail, split-pane Explore, horizontal Top-10 carousel, side-by-side Field Notebook).
   - Minimum touch target size: **56x56 dp** (56px) for primary kid controls.
5. **Browser / Android Back Navigation (Mandatory):**
   - Every modal, lightbox, article view, or sub-view must integrate with `useOverlayHistory` so pressing Android/Browser Back steps back one level cleanly instead of exiting the app.
   - Every feature adding an overlay/sub-view must include a `page.goBack()` Playwright assertion.
6. **Parents' Corner & Kid Mode Separation (Strict Parental Gate):**
   - **First Launch:** 1-time Parent Setup screen for reading level & setup -> *"Hand to Kid"*. Any purchase/upgrade button must pass through the **Parent Gate** first.
   - **Kid Mode:** Zero padlocks, zero buy prompts, zero nags, zero clickable external URLs, and **zero rating prompts**.
   - **Parents' Corner:** Protected by a **Parent Gate**: a 4-digit parent PIN, or the math sum when no PIN is set or it is forgotten, never the phone lock code (never press-and-hold). Holds Expansion Packs, Restore Purchases, Rate on Google Play button (opens the store page), Daily Reading Log, 15/30/45m Daily Reading Timer (counts time with a story open), "Read Myself Only" toggle, Profile Add/Edit/Delete, Local Data Reset, Privacy Policy link, and CC BY-SA 4.0 Attribution.
7. **Commercial-Safe Content & Media Rules (`CONTENT_RULES.md`):**
   - Any task touching articles, photos, or Sound Lab audio (`T14a`, `T14b`, `T7`, `T-LEARN1`) MUST read and follow `CONTENT_RULES.md` and `content/manifest.json`.
   - Strictly allowlist `CC0`, `Public Domain`, `CC BY`, and `CC BY-SA` (hard-reject `NC`/`ND`/AI-generated media), enforce zero em dashes and readability bounds, and wire `scripts/validate-content.mjs` into `npm run build` as a hard QA gate.
8. **i18n Ready:** Keep all UI copy in `src/i18n/en.json` (no hardcoded display strings in components).
9. **Workflow & Telemetry Protection:**
   - **Never edit `.github/workflows/`** (`GITHUB_TOKEN` cannot push workflow files).
   - **Never edit `RUN_LOG.md` or `.autopilot/state.json`** (CI manages them automatically).
   - **Git Attribution Rule:** Never run `git commit` or `git push`. Leave edits unstaged for CI Verify.

---

## Mandatory 6-Step Execution Protocol (Every Run)

### Step 0 — Priority #0 & Audit (Prevent Duplicate Effort)
1. Check **`.autopilot/regression-failures.md`** first. If it exists, fixing those failures is **Priority #0** (overrides `TASKS.md`).
2. Check **`.autopilot/review-fixes.md`** next. If it exists, resolve those reviewer findings before picking a new task.
3. Check **`PLAN_RESPONSE.md`**. If it exists, follow the human-approved plan inside it for the active task, and delete `PLAN_RESPONSE.md` once its tasks are queued/completed.
4. Read `CONTEXT.md`, `TASKS.md`, and the last 5 rows of `RUN_LOG.md`, and inspect `git log -n 5 --stat`.
5. Reconcile `TASKS.md`: move already-completed work to `Done` immediately. When editing it, never leave a blank line between `## In Progress` or `## Queue` and the first task under it, because the run timer then sees no work and stops starting runs (`scripts/tidy-tasks.mjs` removes one as a backup). Never pick tasks from `## Manual Play Console Checklist (Owner Only)` or from any section marked `(Do Not Pick)`, such as `## Waiting for P1 (Do Not Pick)` and `## Waiting for a Story Check (Do Not Pick)`. Never move a task out of those sections; the owner does that after the stories are checked. An empty queue is fine. Before you say a `Do after` task is not done, look for it in `.autopilot/DONE_ARCHIVE.md` too.

### Step 1 — Right-Sized Chunk & Complexity Gate
1. Resume any task in `In Progress` before picking from `## Queue`.
2. Scope work to **one small, completable chunk** (< 15 minutes). Split oversized tasks into `T#a`, `T#b` in `TASKS.md`. Make the first file edit within 8 minutes: read only the files the task names, never print all of `content/sources/` or every story, and save each finished part right away. If a task needs facts for many stories or cannot be met with the stories we have, do not keep searching: write what is missing in a `**Handoff:**` line in `TASKS.md` and split the task.
3. **Apply Pre-Flight Research:** If `.autopilot/research/<task-id>.md` exists, apply its **Concrete UX Tweaks** and strictly respect its **Out of Scope** list.
4. **Complexity Gate (Auto-Pause for Gemini Planning):**
   - If the active task modifies the SQLite schema, adds a new Capacitor native plugin, touches > 5 core files, or has failed twice, **DO NOT write application code**.
   - Instead, run:
     `node scripts/bundle-plan-context.mjs <task-id> "<concise reason>" <relevant_file_1> <relevant_file_2> ...`
   - Leave `PLAN_REQUEST.md` in the repo root and exit cleanly. CI will pause Autopilot and notify the repo owner.

### Step 2 — Implement & Test
1. Implement the scoped chunk cleanly, reusing existing hooks, themes, and `src/i18n/en.json`.
2. Add or update Playwright E2E tests in `e2e/` covering **both** `phone` (`390x844`) and `tablet` (`1024x768`) viewports.
3. Keep `e2e/smoke.spec.ts` fast (< 45s) and avoid duplicating assertions across multiple spec files.
4. Follow `DESIGN_SYSTEM.md` sections 6 to 8 (type scale, one exit, button roles, tablet layout) for every UI change, and keep `e2e/design-rules.spec.ts` passing on both viewports.
5. **Bug patterns we have hit (never repeat them):**
   - Floating things (badge cards, toasts, timers) render in a portal outside `main`, because `main` goes inert under a story. Test tapping them with a story open, using a real `click()`.
   - Every new pop-up, sheet or full-screen view joins the screen list in `e2e/design-rules.spec.ts` in the same run (one exit, sizes, overlap). Back tests for anything stacked go 3 levels deep with a NEW BADGE card waiting, and each Back closes only the top layer.
   - Forms: a field the kid cannot see is never saved or shown later, Save stays off until every needed field has text after trimming, and example copy (placeholders, hints, sample names) fits every shelf or comes per shelf.
   - Same job, same look: a heart, Back, close X or story button reuses the existing class and tokens (DESIGN_SYSTEM Same Job, Same Look), never a copied style with new sizes. Check it on both viewports.
   - Every button state is visible: disabled looks faded and flat and says what is missing, selected looks selected. A kid never taps a button that silently does nothing. Text that says something can be changed or found somewhere is true: check that the control is really there.
   - Going somewhere on purpose (a badge that opens a shelf) starts at the top of that screen, with the picked chip fully in view. A confirm step scrolls both answers into view. A row with an edge fade scrolls the item clear of the 28px fade, not only inside the row.
   - Never silently reset a kid's choice or place: switching tools, tabs or filters, or coming back from a story, keeps the last brush, size, shelf, setting, quiz question and scroll position.
   - Layout: cards in a grid keep their own height (`align-items: start`), previews keep their shape with no empty bars, small galleries load images eagerly, and a message shown after an action is scrolled into view. When a new block goes between existing ones, measure the gap above and below it in a test (equal to its neighbors, never 0), with one item and with the most items it can hold. Any new or changed label or hint is also tested at 360x740 with Extra large text. In a row that scrolls or wraps, test every item at 390 and 360, not only the last one (a test on Dinosaurs alone missed that Space was cut off).
   - Readers (sibling profiles): code asks `localStore.ts` for the plain key (`wonderbook.read.v1`) and it finds the right reader. Never build a `p2` key by hand. A new saved key belongs to one reader unless it is added to `SHARED_KEYS`, and a new store or id says whose it is. Changing reader always reloads the page. Tests are in `e2e/profiles.spec.ts`.
   - Tablets and turning: `max-height: 100%` does nothing in a grid row with no set height, so give the row `minmax(0, 1fr)`. Points saved as a share of width and height also need the page shape saved (`shape` in `NotebookPageData`), and every save, copy and Keep drawing passes it on. Styles for one panel name that panel first (`.notebook__rail > .notebook__field`), because the Fact card form uses the same class. Tests for this are in `e2e/tablet-turn.spec.ts`.
   - Saved data: loading keeps a missing value missing (no made-up defaults). Counts use only ids of stories that still exist. Deleting or trimming an item (a drawing, a page) first checks what uses it, with a warning or a kept copy. When code right after a storage write or delete reads that data, `await` the write; `void` is only for sounds and haptics. When an action saves twice and the second save fails, undo the first, so a retry never leaves copies. Removing anything saved (a card, a drawing, the PIN) takes two taps. All saved keys are read and written through `src/storage/localStore.ts`, so the Android safe copy never misses one. The safe copy is never emptied because the working copy looks empty, only by a reset or a delete the kid or parent asked for.
   - Fresh data: cached UI (picks, reasons, counts) refreshes when the data behind it changes, and anything tied to today (screen time, Today's Discovery, Days Old, the reading log) re-reads the date and saved data when the app comes back or an action starts, never only on mount. Test by changing the data, and across midnight with `page.clock`.
   - Record seen or done when the kid acts (taps Got it, finishes a story), not when something appears on screen. Opening something never counts as finishing it, because points and badges are built on these counts. Every action that can earn a badge or level saves first, then runs the celebration check in the same tap, never only when the kid leaves the screen. A new way to earn gets a test that the card shows while that screen is still open.
   - Random picks and loops: test anything random over many picks with a seeded random (no early repeats, every shelf reached), not only `() => 0`, and with more picks than any history cap, since a counter taken from a capped list stops moving. Loops over pixels, queues or lists mark visited items, keep a hard bound, and get tests just inside and just outside any tolerance, with a time limit. An order that takes turns between shelves is tested with shelves of very different sizes (15 and 40 stories), since plain turns leave the biggest shelf alone at the end.
   - Search and matching: test what must not show up as well as what must (`whale` never finds a story that only says `whole`), on both reading levels, with the full list of results and not only the first one. When a shelf name is also a word in a story title (`earth`, Planet Earth), that story comes first, then the shelf.
   - Test as a returning kid too, not only a new one: seed about 10 reads across all shelves, some stars, hearts and badges, and check the screen still makes sense (what comes first, the reasons shown, the second time something is earned). On phones, check that a main button can be seen by comparing its box with the top of the bottom bar without scrolling, since `toBeVisible` passes for a button hidden under the bar. Also test a kid who finished everything: any line that says what to do next must be possible with the stories that exist.
   - Bars that stay on screen: `useBarRepaint` looks like it does nothing, but it fixes blank bars on real Android phones after leaving a long page (proven on a phone, never seen in headless tests). Never remove or simplify it, and any new bar that stays on screen uses it too. The redraw must also run after a screen loaded with `React.lazy` has really appeared, not only after the tap, and once the page is still after any scroll or change in length (the top bar went blank in Sound Lab without this). A fixed bar takes `data-repaint` from `useBarTint()` and has a `[data-repaint='b']` tint; story and sheet bars get it from `Modal`. On phones both bars are `position: fixed`, never `sticky`.
   - Fix every copy of a bug: before closing a fix, search `src/` and `scripts/` for the same pattern (for example both fact card forms) and fix them all in the same run.
   - Hard words: a name grown-ups use (`orrery`, `lightbox`) stays in code only. Kids see the plain name (Solar System). Text about a picture is checked against the picture itself, and the same thing is measured the same way everywhere (km, not miles in one place).
   - Words never break in the middle: short names in a grid get wider or fewer columns, never `overflow-wrap: anywhere`. Test the longest name at 360x740 with Extra large text.
   - Promises match the app: when a feature or setting is added, renamed or dropped, check `public/privacy.html`, the in-app privacy points and the setting's own text in the same run. A timer says exactly what it counts.
   - Phones stay upright in the Android app (`MainActivity.java`), tablets turn freely.
   - Lists that show a part at a time (`Show more`): a test that opens a story by id never counts on it being in the first 24 cards. It searches for the title or taps Show more until the card is there, with one shared helper in `e2e/helpers.ts`. A change to what Explore shows first also runs, by name, the tests in other files that open a story from the shelf (run #418 broke 10 tests in 5 files this way).
   - Leaving the app: everything that makes a sound (voice, animal calls, a name waiting on a timer) stops through `onAppHidden` in `src/platform/appHidden.ts`. Never add a second `visibilitychange` listener for sound. A tap that makes a sound answers within half a second, even on a device with no voice.
   - Queues that save data: one item that fails is skipped and tried again later, and never blocks the items behind it.
   - Voice: only `src/platform/readAloud.ts` talks to the speech plugin. Its `speak` call never finishes after a `stop`, so never wait for it: give each sentence a number and ignore late answers. Only voices that work offline are used. An empty voice list is never a final answer on the first try, on Android or in a browser: Chrome fills its list a moment later, so ask again and test with a list that arrives late. The voice stops or pauses when its story or screen goes away.
   - Moved or removed a button, row or panel: search all of `e2e/` for its name, its data attribute and the class of its group (counts like `toHaveCount(5)`, row checks), fix every match and run those tests by name on both viewports. When a change makes a badge card show at a new time, tests that tap low on a phone close it first or mark it as seen (run #328 failed the full check on both). A badge card can also come a moment after the page opens, so a test never looks for it only once: it closes the card again on each try, as `showAllCards` does.
   - Photos are judged as a whole shelf, not one story at a time: a shelf never leads with the same kind of shot (skeletons, jaws, craters) for most stories, and extinct animals lead with a life-size model photo when one passes the rules. Alt text says what the file really shows (model, skeleton, fossil), checked against the file title, never guessed from the story. Our own resize must never cut off part of an animal: compare the source shape with the 3:2 plate first (CONTENT_RULES section 8), and set `photoFocus` so the head stays in at 16:9 too, since phone cards crop again. Open every new or changed photo with the Read tool, the finished 3:2 file and its 16:9 crop, and check it with the Look Before You Keep list in CONTENT_RULES section 8. Never call a photo good from its title alone.
   - Themes: axe passed Space screens where shelf labels and the picked tab name were almost invisible, because it skips text on gradients and mixed colors. For color work, measure text against the real pixels of a screenshot with the text hidden, in both themes (method in `.autopilot/research/T10b.md`). Never use a surface token as a text color, since surfaces turn dark in Space.
   - Rating: never use the in-app review pop-up behind a button, because Google may not show it. The button in Parents' Corner opens the Play Store page. It is the only outside link in the app.
   - Today's Discovery changes every day, so a test that uses `todaysDiscovery()` must pass for every story, not only today's. A quick fact can also be a sentence in the story text, so look for it with `{ exact: true }` or inside its own list, never with a bare `getByText`.
   - A test that opens the app again for each screen size or text size is written as one test per size (a loop around `test(...)`), never a loop of page loads inside one test. CI is slower than a laptop, and three loads in one test passed its 30 seconds.
   - A new shelf needs words, icons and examples in every list kept by shelf: `explore.categories`, `trophies.shelves`, `progress.badges`, `explore.factCardPlaceholders`, `BADGE_IDS` and `BADGE_ICONS`. A missing one closes My Trophies or the fact card form with an error. A test goes through every shelf in `shelves.ts` and checks each list, and the longest shelf name is checked at 360, 750 and 1024.
   - Drawings are painted again from the saved strokes each time, Fill included. Any change to how a stroke or stamp is drawn can open a closed shape and make Fill spill over an old drawing. So old items keep their old look, a new look is marked with a new optional field on new items, and a test compares an old saved page pixel by pixel.
   - Drawing with a finger: a move may only paint the small box around the newest piece, never the whole line again, so a long scribble is as quick at the end as at the start (measure 400 moves with the CPU slowed 6 times). Only the finger that started the line can add to it or end it. Test with a second finger down and with a lift that never comes. Code is in `notebookLiveInk.ts`.
   - Tests that check saved settings use `toMatchObject`, so a new setting does not break them.
   - Tests must survive new stories. Never write a fixed number of stories, shelves, stamps, badges or search results, or an exact list of picks: work it out from `FULL_STORIES`, `EXPLORE_CATEGORIES` or `BADGE_IDS`, or check the rule (every result really has the word, no pick was already read). A layout test covers one line and two line shelf names. (On Dec 26, 15 tests would have failed once the new shelves opened.)
   - Tests that start with stories read call `seedSeenBadges(page)` first, unless they test the badge card. Tests that set their own screen size run on the phone project only (`test.skip`). A helper needed in two spec files lives in `e2e/helpers.ts`.
   - Script tests: every `scripts/test-*.mjs` runs inside `npm run build` through `scripts/run-script-tests.mjs`. A new one needs only that name. It uses no network, takes under 10 seconds and has no fixed story totals.
6. **Where code lives (keep it clean):**
   - Rules and math go in `src/content/` as plain functions with no React, so they can be tested alone. Saving and loading go only in `src/storage/`. Screens go in `src/components/`. Android and web bits go in `src/platform/`. Reading a bundled file (story files, credits, search index) goes through one cached loader in `src/content/`, never a `fetch` inside a component.
   - Broken data never crashes the app: saved data and story data are checked when loaded, and a bad item is skipped, never shown as a white screen. New screens sit inside the existing error boundary (T-SAFE1). Every `React.lazy` part sits in its own small error boundary, so a file that fails to load never takes down the whole app. Kid Mode screens use `lazyPart` (`src/platform/lazyPart.ts`), which loads an old web page again once after a new deploy. A part that opens over the page uses the `sheet` boundary, so its message is seen and the button never seems to do nothing. After an `await` in a tap or submit handler, check the same screen and mode are still open before changing anything.
   - Components learn about each other through props, hooks or exported helpers, never by searching the page (`document.querySelector`) for another component's element. Page searches are only for focus and scroll.
   - One copy only: before writing a function, form or panel, search `src/` for one that does the same job and reuse it. If two pieces differ only a little, make one shared function or component with a parameter for the difference.
   - When a task edits a component over 600 lines, move one clear part (a panel, a sub-view or plain helpers) into its own file in the same run if the task stays within 5 files; otherwise add a T-ARCH task for it. New styles go in the CSS file for that feature; a CSS file over 1,200 lines gets the same treatment.

### Step 3 — Fast 3-Tier Testing Rule (Avoid Timeouts)
- **Inside your coding loop:** Run `npm run build`, `npm run typecheck`, and **ONLY** the 1–2 targeted Playwright specs you added or edited (`npx playwright test e2e/<spec>.spec.ts`).
- **Run tests by name, never whole big files:** always add `-g "<words from the test names>"` for the tests you added or edited plus the ones that cover the code you changed. Never run all of `explore.spec.ts`, `notebook.spec.ts`, `levels.spec.ts`, `parents.spec.ts` or `design-rules.spec.ts`, not even as a last check (run #321 spent 14 of its 22 minutes on that and timed out). After a failure, rerun only the failed tests with `--last-failed`. If a test command would take over 2 minutes, narrow it. As soon as the named tests, build and typecheck pass, update `TASKS.md` and finish: CI runs the full files later.
- **Do NOT run the full `npm run test:e2e` suite** inside the coding loop. CI runs `e2e/smoke.spec.ts` on every push and the full regression + APK build every 5th push.

### Step 4 — Graceful Time-Cap Handoff
- If nearing the time cap or blocked:
  - Never leave broken TypeScript or half-deleted files.
  - Keep the task in `In Progress` in `TASKS.md` with a `**Handoff:**` bullet stating what is done, what remains, and exact file/line to resume from.

### Step 5 — Concise `CONTEXT.md` & `README.md` Sync
- Keep `CONTEXT.md` **under 80 lines AND under 6 KB**: update existing bullets in place (1 line, <= 160 chars) instead of appending per-task history paragraphs; prune obsolete notes.
- Update `README.md` (`## What WonderBook Does`) when shipping user-facing features.

### Step 6 — Close Out Task
- If `npm run build`, `npm run typecheck`, and targeted Playwright spec(s) pass, move the task to `Done` in `TASKS.md` with a 1-sentence summary (<= 180 chars).
- If fixing `.autopilot/regression-failures.md` or `.autopilot/review-fixes.md` and tests pass, delete that file.
