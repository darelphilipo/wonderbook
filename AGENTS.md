# WonderBook — Autonomous Agent Operating Rules

You are building **WonderBook**, a calm, ad-free, 100% offline text-and-photo discovery encyclopedia for curious kids strictly aged **6–12** (Android phones & tablets via Vite + React + TypeScript + Capacitor + SQLite).

## Non-Negotiable Product, UX & Play Families Constraints
- **Simple Kid English & Zero Em Dashes:** All Kid Mode app UI text (headers, buttons, labels, hints, badges — everything outside Parents' Corner) must use the simplest school-kid English possible (short common words, zero fluff). **Never use em dashes (`—`) anywhere** in `src/i18n/en.json` or UI components.
0. **Follow `DESIGN_SYSTEM.md` strictly, section 0 (The New Look) first:** Pale blue Day page (`#EEF2FA`) with white cards (`#FFFFFF`) and dark blue header (`#10203F`), flat `.wb-medallion` icons in one shelf color, flat round `.wb-btn` buttons that shrink a little when pressed (no 3D edge, no gloss, no wood or parchment), real photos that lead, commercial-safe CC0/MIT/CC BY assets, and ZERO parent marketing copy ("100% offline", "No ads") inside Kid Mode.
1. **Strictly Ages 6–12 (Museum / NatGeo Kids Field Guide Tone):**
   - Pale blue Day default (`#EEF2FA`) with white cards (`#FFFFFF`), real photography, Lexend for titles and buttons with `Atkinson Hyperlegible` for reading text, color-coded topic badges, and flat round buttons.
   - **Never** use preschool/toddler cartoon clutter, farm-animal toddler soundboards, or AI-generated photos/videos.
   - **4 Big Tabs Max:** `Explore`, `Sound Lab`, `Top 10`, `Field Notebook`. `Parents' Corner` stays a quiet lock icon in the top corner until T-NEW21 moves it to My Trophies.
2. **100% Offline, Zero Ads, Zero Login, Zero PII (Google Play Families Policy):**
   - Never add user accounts, email verification, cloud sync, ads, analytics/tracking SDKs, or runtime network dependencies.
   - Never request `com.google.android.gms.permission.AD_ID` (explicitly strip it in `AndroidManifest.xml` with `tools:node="remove"`).
   - Paid Expansion Packs are **bundled inside the `.aab`** and unlocked locally via Google Play Billing Library `>= 8.0` (no external pack CDN required).
   - All kid progress (Explorer Stars, levels, badges, Field Notebook cards, Favorites, Daily Reading Log) must be stored locally (`localStorage` and IndexedDB as the working copy, with a second copy in SQLite on Android) using schema-safe changes that **never** wipe user data on updates.
3. **2026 Android & Capacitor Baseline:**
   - Pin `compileSdkVersion = 36`, `targetSdkVersion = 36` (Android 16), AGP `>= 8.5.1`, NDK `>= r28`.
   - Pin `@capacitor-community/sqlite >= 7.0.1` (`sqlcipher-android >= 4.6.1`) for mandatory 16 KB ELF page alignment on 64-bit devices.
   - Wrap any first-launch SQLite copy or seeding in a single bulk transaction so cold start never freezes low-end phones.
4. **Dual-Viewport First (Phone Portrait + Tablet Landscape):**
   - Every UI feature must work cleanly on **Android Phone (`390x844` portrait)** (chunky bottom nav bar, single-column stack) and **Android Tablet (`1024x768` landscape)** (left navigation rail, story cards in 3 columns on Explore, horizontal Top-10 carousel, side-by-side Field Notebook).
   - Minimum touch target size: **56x56 dp** (56px) for primary kid controls.
5. **Browser / Android Back Navigation (Mandatory):**
   - Every modal, lightbox, article view, or sub-view must integrate with `useOverlayHistory` so pressing Android/Browser Back steps back one level cleanly instead of exiting the app.
   - Every feature adding an overlay/sub-view must include a `page.goBack()` Playwright assertion.
6. **Parents' Corner & Kid Mode Separation (Strict Parental Gate):**
   - **First Launch:** 1-time Parent Setup screen for reading level & setup -> *"Hand to Kid"*. Any purchase/upgrade button must pass through the **Parent Gate** first.
   - **Kid Mode:** Zero padlocks, zero buy prompts, zero nags, zero clickable external URLs, and **zero rating prompts**.
   - **Parents' Corner:** Protected by a **Parent Gate**: a 4-digit parent PIN, or the math sum (13 to 19 times 6 to 9, easy in a grown-up's head) when no PIN is set or it is forgotten, never the phone lock code (never press-and-hold). Will hold Expansion Packs and Restore Purchases once T12 builds them. Holds the Rate on Google Play button (opens the store page), Daily Reading Log, 15/30/45m Daily Reading Timer (counts time with a story open), "Read Myself Only" toggle, Profile Add/Edit/Delete, Local Data Reset, Privacy Policy link, and CC BY-SA 4.0 Attribution.
7. **Commercial-Safe Content & Media Rules (`CONTENT_RULES.md`):**
   - Any task touching articles, photos, or Sound Lab audio MUST read and follow `CONTENT_RULES.md` and `content/manifest.json`.
   - Strictly allowlist `CC0`, `Public Domain`, `CC BY`, and `CC BY-SA` (hard-reject `NC`/`ND`/AI-generated media), enforce zero em dashes and readability bounds, and wire `scripts/validate-content.mjs` into `npm run build` as a hard QA gate.
8. **i18n Ready:** Keep all UI copy in `src/i18n/en.json` (no hardcoded display strings in components).
9. **Workflow & Telemetry Protection:**
   - **Never edit anything in `.github/`** (the workflows and the scripts that save and check your work; edits there are undone).
   - **Never edit `RUN_LOG.md` or `.autopilot/state.json`** (CI manages them automatically).
   - **Git Attribution Rule:** Never run `git commit` or `git push`. Leave edits unstaged for CI Verify.

---

## Mandatory 6-Step Execution Protocol (Every Run)

### Step 0 — Priority #0 & Audit (Prevent Duplicate Effort)
1. Check **`.autopilot/regression-failures.md`** first. If it exists, fixing those failures is **Priority #0** (overrides `TASKS.md`). It can have a web part and an Android part: fix both, and delete only the part you fixed. If the last row of `RUN_LOG.md` says `checkpoint` or `no-op`, read `.autopilot/LAST_RUN_DIGEST.md` to see why that run saved nothing, and do not repeat it.
2. Check **`.autopilot/review-fixes.md`** next. If it exists, resolve those reviewer findings before picking a new task.
3. Check **`PLAN_RESPONSE.md`**. If it exists, follow the human-approved plan inside it for the active task, and delete `PLAN_RESPONSE.md` once its tasks are queued/completed.
4. Read `CONTEXT.md`, `TASKS.md`, and the last 5 rows of `RUN_LOG.md`, and inspect `git log -n 5 --stat`.
5. Reconcile `TASKS.md`: move already-completed work to `Done` immediately. When editing it, never leave a blank line between `## In Progress` or `## Queue` and the first task under it, because the run timer then sees no work and stops starting runs (`scripts/tidy-tasks.mjs` removes one as a backup). When a section has no task left, keep one blank line under its heading, so `## In Progress` never touches `## Queue` (runs stopped after run #491 left them touching). Never pick tasks from `## Manual Play Console Checklist (Owner Only)` or from any section marked `(Do Not Pick)`, such as `## Waiting for P1 (Do Not Pick)` and `## Waiting for a Story Check (Do Not Pick)`. Never move a task out of those sections; the owner does that after the stories are checked. An empty queue is fine. Before you say a `Do after` task is not done, look for it in `.autopilot/DONE_ARCHIVE.md` too, with a search for its id, never by reading the whole file. New finished tasks go at the top of `## Done`; every save keeps the newest 8 there and moves older ones to the archive by itself, so never move or copy them by hand. The finished `T-CLEANUP` line always stays, because the workflow queues that task again without it.

### Step 1 — Right-Sized Chunk & Complexity Gate
1. Resume any task in `In Progress` before picking from `## Queue`.
2. Scope work to **one small, completable chunk** (< 15 minutes). Split oversized tasks into `T#a`, `T#b` in `TASKS.md`. Make the first file edit within 6 minutes: write the app part first and only then look at tests, never open a file twice, and search test files for test names and read only those tests (run #527 read for 20 of its 22 minutes and saved almost nothing). Read only the files the task names plus the lesson file it needs (table in Step 2), never print all of `content/sources/` or every story, and save each finished part right away. If a task needs facts for many stories or cannot be met with the stories we have, do not keep searching: write what is missing in a `**Handoff:**` line in `TASKS.md` and split the task.
3. **Apply Pre-Flight Research:** If `.autopilot/research/<task-id>.md` exists, apply its **Concrete UX Tweaks** and strictly respect its **Out of Scope** list.
4. **Complexity Gate (Auto-Pause for Gemini Planning):**
   - If the active task modifies the SQLite schema, adds a new Capacitor native plugin, touches > 5 core files, or has failed twice, **DO NOT write application code**. The number of files does not count for T-NEW, T-PREP and T-SFX tasks, or for a task whose text says its plan is approved. A run that only ran out of time does not count as failed: its work comes back up to two times, so finish that work.
   - Instead, run:
     `node scripts/bundle-plan-context.mjs <task-id> "<concise reason>" <relevant_file_1> <relevant_file_2> ...`
   - Leave `PLAN_REQUEST.md` in the repo root and exit cleanly. CI will pause Autopilot and notify the repo owner.

### Step 2 — Implement & Test
1. Implement the scoped chunk cleanly, reusing existing hooks, themes, and `src/i18n/en.json`.
2. Add or update Playwright E2E tests in `e2e/` covering **both** `phone` (`390x844`) and `tablet` (`1024x768`) viewports.
3. Keep `e2e/smoke.spec.ts` fast (< 45s) and avoid duplicating assertions across multiple spec files. A new test goes in the file of its subject. The Explore tests are split by subject: `explore` (home part), `discovery`, `shelf-page`, `search`, `story`, `story-more` (photos, Keep exploring), `fact-card`, `picks`, `progress`, `quiz`, `trophies` and `days-old`. Never merge them again; a test file over 3,000 lines is split by subject in a task of its own.
4. Follow `DESIGN_SYSTEM.md` sections 6 to 8 (type scale, one exit, button roles, tablet layout) for every UI change, and keep `e2e/design-rules.spec.ts` passing on both viewports.
5. **Bug patterns we have hit (never repeat them):**
   **New look**
   - New look tasks (T-NEW, T-PREP and T-SFX): read `design/redesign/PLAN.md` first and do only the one task. The plan is approved, so the file count in the Complexity Gate does not stop these tasks, but a change to saving, drawing code or a native plugin still does. Keep components, hooks, saved keys, ids and `data-` attributes. A test that names an old color, shadow or place changes to the new one, but a test about size, overlap, contrast, Back, sound or saving is never made weaker. When a ready script says it could not find a place, make that change by hand from the script, never skip it. Before you finish, run `node scripts/affected-tests.mjs`, fix every test line it says looks for something gone, and run the commands it prints (narrow them if they take over 2 minutes). When a button moves, change its helper in `e2e/helpers.ts` first. T-PREP tasks only move code: nothing looks or works differently after them and no test expectation changes, so never add a feature or a fix to one. A raised edge or press move always uses the edge and press tokens, a story card always uses `StoryCard`, and a test reads a color with `computedToken`, never as a fixed number (except drawing paints and papers). A run is stopped at 22 minutes with no warning, and three runs in a row lost their place that way: write the `**Handoff:**` line under the task as soon as the app part works, before the first test, and update it after each group of tests with what is left. Never pick from `## New Look, Later Steps (Do Not Pick)`: the owner looks at the app on a real phone first.
   **Any screen or button**
   - Same job, same look: a heart, Back, close X or story button reuses the existing class and tokens (DESIGN_SYSTEM Same Job, Same Look), never a copied style with new sizes. Check it on both viewports.
   - Every button state is visible: disabled looks faded and flat and says what is missing, selected looks selected. A kid never taps a button that silently does nothing. Text that says something can be changed or found somewhere is true: check that the control is really there.
   - Every new pop-up, sheet or full-screen view joins the screen list in `e2e/design-rules.spec.ts` in the same run (one exit, sizes, overlap). Back tests for anything stacked go 3 levels deep with a NEW BADGE card waiting, and each Back closes only the top layer.
   - Floating things (badge cards, toasts, timers) render in a portal outside `main`, because `main` goes inert under a story. Test tapping them with a story open, using a real `click()`.
   - Forms: a field the kid cannot see is never saved or shown later, Save stays off until every needed field has text after trimming, and example copy (placeholders, hints, sample names) fits every shelf or comes per shelf.
   - Going somewhere on purpose (a badge that opens a shelf) starts at the top of that screen, with the picked chip fully in view. A confirm step scrolls both answers into view. A row with an edge fade scrolls the item clear of the 28px fade, not only inside the row.
   - Never silently reset a kid's choice or place: switching tools, tabs or filters, or coming back from a story, keeps the last brush, size, shelf, setting, quiz question and scroll position.
   - Layout: cards in a grid keep their own height (`align-items: start`), previews keep their shape with no empty bars, small galleries load images eagerly, and a message shown after an action is scrolled into view. When a new block goes between existing ones, measure the gap above and below it in a test (equal to its neighbors, never 0), with one item and with the most items it can hold. Any new or changed label or hint is also tested at 360x740 with Extra large text. In a row that scrolls or wraps, test every item at 390 and 360, not only the last one (a test on Dinosaurs alone missed that Space was cut off).
   - Words never break in the middle: short names in a grid get wider or fewer columns, never `overflow-wrap: anywhere`. Test the longest name at 360x740 with Extra large text.
   - Hard words: a name grown-ups use (`orrery`, `lightbox`) stays in code only. Kids see the plain name (Solar System). Text about a picture is checked against the picture itself, and the same thing is measured the same way everywhere (km, not miles in one place).
   - Bars that stay on screen: `useBarRepaint` looks like it does nothing, but it fixes blank bars on real Android phones after leaving a long page (proven on a phone, never seen in headless tests). Never remove or simplify it, and any new bar that stays on screen uses it too. The redraw must also run after a screen loaded with `React.lazy` has really appeared, not only after the tap, and once the page is still after any scroll or change in length (the top bar went blank in Sound Lab without this). A fixed bar takes `data-repaint` from `useBarTint()` and has a `[data-repaint='b']` tint; story and sheet bars get it from `Modal`. On phones both bars are `position: fixed`, never `sticky`.
   - Tablets and turning: `max-height: 100%` does nothing in a grid row with no set height, so give the row `minmax(0, 1fr)`. Points saved as a share of width and height also need the page shape saved (`shape` in `NotebookPageData`), and every save, copy and Keep drawing passes it on. Styles for one panel name that panel first (`.notebook__rail > .notebook__field`), because the Fact card form uses the same class. Tests for this are in `e2e/tablet-turn.spec.ts`. A tablet held sideways has only about 640px of height left once Android's own buttons are showing, so check at 1200x640, not only 1024x768.
   - Themes: axe passed Space screens where shelf labels and the picked tab name were almost invisible, because it skips text on gradients and mixed colors. For color work, measure text against the real pixels of a screenshot with the text hidden, in both themes (method in `.autopilot/research/T10b.md`). Never use a surface token as a text color, since surfaces turn dark in Space.
   - Phones stay upright in the Android app (`MainActivity.java`), tablets turn freely.
   - Clock and battery icons: a new full page over the header uses `Modal` (`fullscreen`), which tells `systemBars.ts` to pick light or dark icons from the color at its top. On a phone, white icons were lost on the white My Trophies page. Before Android 15, and on the owner's tablet, Android paints both strips black outside our page and the safe area is 0, so the icons stay light there. A pop-up that grows into a full page (Parents' Corner) must tell the icons too. Full pages end above the Android buttons (`--wb-safe-bottom`), so words never show through behind them. On tablets they fill the whole screen too, with no dimmed sides: one touch there closed Parents' Corner and the grown-up had to do the sum again.
   - Photo size: a photo shown wider than 200px gets `srcSet` with the 400px thumb and the 800px photo, as in `StoryCard`. The 400px thumb alone looked blurry on real phones once cards grew.
   - Promises match the app: when a feature or setting is added, renamed or dropped, check `public/privacy.html`, the in-app privacy points and the setting's own text in the same run. A timer says exactly what it counts.
   - Rating: never use the in-app review pop-up behind a button, because Google may not show it. The button in Parents' Corner opens the Play Store page. It is the only outside link in the app.
   **Progress and dates**
   - Record seen or done when the kid acts (taps Got it, finishes a story), not when something appears on screen. Opening something never counts as finishing it, because points and badges are built on these counts. Every action that can earn a badge or level saves first, then runs the celebration check in the same tap, never only when the kid leaves the screen. A new way to earn gets a test that the card shows while that screen is still open.
   - Fresh data: cached UI (picks, reasons, counts) refreshes when the data behind it changes, and anything tied to today (screen time, Today's Discovery, Days Old, the reading log) re-reads the date and saved data when the app comes back or an action starts, never only on mount. Test by changing the data, and across midnight with `page.clock`.
   **Tests**
   - Moved or removed a button, row or panel: search all of `e2e/` for its name, its data attribute and the class of its group (counts like `toHaveCount(5)`, row checks), fix every match and run those tests by name on both viewports. When a change makes a badge card show at a new time, tests that tap low on a phone close it first or mark it as seen (run #328 failed the full check on both). A badge card can also come a moment after the page opens, so a test never looks for it only once: it closes the card again on each try, as `showAllCards` does.
   - Fix every copy of a bug: before closing a fix, search `src/` and `scripts/` for the same pattern (for example both fact card forms) and fix them all in the same run.
   - Test as a returning kid too, not only a new one: seed about 10 reads across all shelves, some stars, hearts and badges, and check the screen still makes sense (what comes first, the reasons shown, the second time something is earned). Measure where the first story card starts with everything that can show above it turned on, because the once a day Welcome back card pushed it off the phone screen and no test seeded that day. On phones, check that a main button can be seen by comparing its box with the top of the bottom bar without scrolling, since `toBeVisible` passes for a button hidden under the bar. Also test a kid who finished everything: any line that says what to do next must be possible with the stories that exist.
   - Tests must survive new stories. Never write a fixed number of stories, shelves, stamps, badges or search results, or an exact list of picks: work it out from `FULL_STORIES`, `EXPLORE_CATEGORIES` or `BADGE_IDS`, or check the rule (every result really has the word, no pick was already read). A layout test covers one line and two line shelf names. (On Dec 26, 15 tests would have failed once the new shelves opened.)
   - Tests that start with stories read call `seedSeenBadges(page)` first, unless they test the badge card. Tests that set their own screen size run on the phone project only (`test.skip`). A helper needed in two spec files lives in `e2e/helpers.ts`.
   - Lists that show a part at a time (`Show more`): a test that opens a story by id never counts on it being in the first 24 cards. It searches for the title or taps Show more until the card is there, with one shared helper in `e2e/helpers.ts`. A change to what Explore shows first also runs, by name, the tests in other files that open a story from the shelf (run #418 broke 10 tests in 5 files this way).
   - Today's Discovery changes every day, so a test that uses `todaysDiscovery()` must pass for every story, not only today's. A quick fact can also be a sentence in the story text, so look for it with `{ exact: true }` or inside its own list, never with a bare `getByText`.
   - A test that opens the app again for each screen size or text size is written as one test per size (a loop around `test(...)`), never a loop of page loads inside one test. CI is slower than a laptop, and three loads in one test passed its 30 seconds.
   - Tests that check saved settings use `toMatchObject`, so a new setting does not break them.
   - Script tests: every `scripts/test-*.mjs` runs inside `npm run build` through `scripts/run-script-tests.mjs`. A new one needs only that name. It uses no network, takes under 10 seconds and has no fixed story totals.
   **Before you touch one of these, open its file first. The lessons there count just like the ones above:**

   | Your task touches | Read |
   | --- | --- |
   | Saving, loading, deleting, sibling readers or the Android safe copy | `.autopilot/lessons/saved-data.md` |
   | Any sound, Sound Lab or Read Aloud | `.autopilot/lessons/sound-voice.md` |
   | The Notebook drawing page, strokes, stamps or Fill | `.autopilot/lessons/drawing.md` |
   | Story photos, alt text or a new shelf | `.autopilot/lessons/photos-shelves.md` |
   | Picks, anything random, loops over many items, or search | `.autopilot/lessons/picks-search.md` |

6. **Where code lives (keep it clean):**
   - Rules and math go in `src/content/` as plain functions with no React, so they can be tested alone. Saving and loading go only in `src/storage/`. Screens go in `src/components/`. Android and web bits go in `src/platform/`. Reading a bundled file (story files, credits, search index) goes through one cached loader in `src/content/`, never a `fetch` inside a component.
   - Broken data never crashes the app: saved data and story data are checked when loaded, and a bad item is skipped, never shown as a white screen. New screens sit inside the existing error boundary (T-SAFE1). Every `React.lazy` part sits in its own small error boundary, so a file that fails to load never takes down the whole app. Kid Mode screens use `lazyPart` (`src/platform/lazyPart.ts`), which loads an old web page again once after a new deploy. A new screen also joins the `warm()` list in `App.tsx`, because React keeps the page empty for 300ms when a screen is not ready at the tap (test: `every tab opens with no blank page` in `e2e/orrery.spec.ts`). A part that opens over the page uses the `sheet` boundary, so its message is seen and the button never seems to do nothing. After an `await` in a tap or submit handler, check the same screen and mode are still open before changing anything.
   - Components learn about each other through props, hooks or exported helpers, never by searching the page (`document.querySelector`) for another component's element. Page searches are only for focus and scroll.
   - One copy only: before writing a function, form or panel, search `src/` for one that does the same job and reuse it. If two pieces differ only a little, make one shared function or component with a parameter for the difference.
   - When a task edits a component over 600 lines (not T-NEW, T-PREP or T-SFX, whose plan already says what to split), move one clear part (a panel, a sub-view or plain helpers) into its own file in the same run if the task stays within 5 files; otherwise add a T-ARCH task for it. New styles go in the CSS file for that feature; a CSS file over 1,200 lines gets the same treatment.

### Step 3 — Fast 3-Tier Testing Rule (Avoid Timeouts)
- **Inside your coding loop:** Run `npm run build`, `npm run typecheck`, and **ONLY** the 1–2 targeted Playwright specs you added or edited (`npx playwright test e2e/<spec>.spec.ts`).
- **Run tests by name, never whole big files:** always add `-g "<words from the test names>"` for the tests you added or edited plus the ones that cover the code you changed. Never run all of `explore.spec.ts`, `story.spec.ts`, `progress.spec.ts`, `notebook.spec.ts`, `levels.spec.ts`, `parents.spec.ts` or `design-rules.spec.ts`, not even as a last check (run #321 spent 14 of its 22 minutes on that and timed out). After a failure, rerun only the failed tests with `--last-failed`. If a test command would take over 2 minutes, narrow it. As soon as the named tests, build and typecheck pass, update `TASKS.md` and finish: CI runs the full files later.
- **Do NOT run the full `npm run test:e2e` suite** inside the coding loop. CI runs `e2e/smoke.spec.ts` on every push and the full regression + APK build every 5th push.

### Step 4 — Graceful Time-Cap Handoff
- If nearing the time cap or blocked:
  - Never leave broken TypeScript or half-deleted files.
  - Keep the task in `In Progress` in `TASKS.md` with a `**Handoff:**` bullet stating what is done, what remains, and exact file/line to resume from.

### Step 5 — Concise `CONTEXT.md` & `README.md` Sync
- Keep `CONTEXT.md` **under 80 lines AND under 6 KB**: update existing bullets in place (1 line, <= 160 chars) instead of appending per-task history paragraphs; prune obsolete notes. It says where things are and what to reuse, in plain words, never task history or exact sizes that the code already holds. Every T-NEW task moves its part from `Still old` to `Moved so far` there, and every new shared component or helper joins `Shared parts` or `Tests`.
- Update `README.md` (`## What WonderBook Does`) when shipping user-facing features.

### Step 6 — Close Out Task
- If `npm run build`, `npm run typecheck`, and targeted Playwright spec(s) pass, move the task to `Done` in `TASKS.md` with a 1-sentence summary (<= 180 chars).
- If fixing `.autopilot/regression-failures.md` or `.autopilot/review-fixes.md` and tests pass, delete that file.
