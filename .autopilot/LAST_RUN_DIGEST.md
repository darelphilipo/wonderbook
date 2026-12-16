# WonderBook Last Run Digest — Run #36
- **Timestamp (UTC):** 2026-12-16T02:08:53.282Z
- **Outcome:** `main` | **Duration:** 176s | **Exit:** 0
- **Timeout:** no | **Rate Limited:** yes | **Tokens:** 43 tokens
- **Review:** FIX_NEEDED | **Build:** pass | **Smoke E2E:** pass

## Changed Files
```
M .autopilot/state.json
 M CONTEXT.md
 M README.md
 M TASKS.md
 M e2e/explore.spec.ts
 M e2e/helpers.ts
 M src/components/ExploreShelf.tsx
 M src/i18n/en.json
 M src/styles/explore.css
```

## Reviewer Notes
- Verified PASS: offline/no-login integrity untouched (no new network fetches; card photos remain local /media/articles/*.webp); AndroidManifest.xml still strips com.google.android.gms.permission.AD_ID with tools:node="remove"; no IAP, purchase, review prompt, or external link added in Kid Mode.
- Verified PASS: kid touch targets hold at 56px (shelf-cat min-height var(--tap), shelf-card__fav 56x56, opaque var(--surface-card) background + 2px --ink-secondary edge ~7.9:1 against parchment); compact medallion (36px) still reads; both phone (390x844) and tablet (1024x768) projects run the new test.
- Verified PASS: reader overlay uses Modal -> useOverlayHistory, and the new test asserts page.goBack() closes the dialog; npm run typecheck is clean and npx playwright test e2e/explore.spec.ts = 20 passed across phone+tablet.
- Verified PASS: src/i18n/en.json new strings use simple English with zero em dashes (existing static guard test also passes).
- FIX 1 (kid copy / a11y regression): `[data-shelf-results]` now renders unconditionally, so on an empty search or empty favorites the screen shows "Showing 0 stories" directly above Rex and "No stories found. Try another word." (or "Tap the star on a story to keep it here."). That is contradictory/redundant for 6-8 year olds and the aria-live polite region announces both messages. In src/components/ExploreShelf.tsx, render the <p> only when results.length > 0 (or use a quiet zero-state wording), and add a Playwright assertion in e2e/explore.spec.ts that after an empty search `[data-shelf-results]` is hidden while `[data-shelf-empty]` is visible (both viewports).
- FIX 2 (test redundancy in e2e/explore.spec.ts:849): the new test duplicates assertions already covered elsewhere in the same file: the 56px+ tile loop repeats the first test's lines 104-111 (keep only the new <=60 upper bound / 36-38px mark bound), and the trailing open-story + page.goBack() block is a 4th duplicate of reader Back-close (lines ~170, 838-846, and the dedicated 'reader uses the grown-up level... then Back closes' test). Drop the redundant Back block and rely on the existing coverage, or move the new Back assertion into the dedicated reader test instead of adding another copy.
- FIX 3 (test brittleness): readFav() in the new test hard-codes the parchment rgb(255,253,247) for contrast math and re-implements WCAG luminance that already exists in the contrast test at line 659. Read the actual computed card/parchment background from a token or shared helper and reuse one luminance function; as written it silently passes only for the default light theme and would misreport contrast under :root[data-theme='space'] (where --surface-card is rgba(19,36,72,0.88)).
- Note (pre-existing, out of scope): android/app/src/main/AndroidManifest.xml still has android:allowBackup="true" — already tracked in TASKS.md as T-FIX5, not a regression from this diff.
- Note: `.shelf__bar` now holds only the favorites button while keeping justify-content: space-between; harmless today but worth collapsing when the bar is next touched.

## OpenCode Signal / Error Tail
```
**Step 0 audit:** No `.autopilot/regression-failures.md`, no `.autopilot/review-fixes.md`, no `PLAN_RESPONSE.md`, no research file, no `In Progress` tasks. T-MASCOT1b / T-SOUND1b are blocked on T-LEARN1/T6, so I took the smallest actionable Explore polish chunk.
  "consecutive_failures": 0,
    // Decode each plate in the page so a missing or broken file fails loudly.
                  probe.onerror = () => resolve(src);
    Error: expect(received).not.toBe(expected) // Object.is equality
    Error Context: test-results/explore-WonderBook-explore-1b745-d-favorites-read-as-buttons-phone/error-context.md
    Error Context: test-results/explore-WonderBook-explore-1b745-d-favorites-read-as-buttons-phone-retry1/error-context.md
    Error Context: test-results/explore-WonderBook-explore-1b745-d-favorites-read-as-buttons-tablet/error-context.md
    Error Context: test-results/explore-WonderBook-explore-1b745-d-favorites-read-as-buttons-tablet-retry1/error-context.md
 - **Bundled earcons (T-SOUND1a):** `src/platform/sound.ts` preloads the 9 local MP3s in `public/media/sfx/` and plays them with a 60ms throttle, `loadSoundMuted()` guard and swallowed errors; App/Explore/ParentsGate trigger tap, story-open, favorite-on/off, discovery-twinkle, gentle-try-again and gate-unlock, the header mute button exposes `data-sound-state`, and `e2e/sound.spec.ts` asserts matched clips, mute persistence and zero audio errors on both viewports (rex-pop/celebration wait on T-SOUND1b/T6).
+++ README.md
@@ -4,9 +4,9 @@
 ## What WonderBook Does
 *(Updated automatically by OpenCode Autopilot as user-facing features ship.)*
 - **First Launch:** one-time grown-up Parent Setup (Explorer 6–8 / Scholar 9–12 reading level plus Regular / Large / Extra large text size, remembered on device) with a single *Hand to Kid* hand-off — no purchases, accounts, or links.
-- **Explore:** browse Animals / Space / History shelves with a visible search bar, save stories to *My favorites*, and read any bundled Starter story with quick facts in a Back-aware reader. Every card and the reader open on a real bundled field-guide photo (CC0 / Public Domain / CC BY / CC BY-SA, sources listed in `public/media/articles/attribution.json`), so Explore works with the radio off. Stories and *Today's Discovery* open in a calm full-screen reading view with a pinned top bar, separate scrolling body, and a 760px centered sheet on tablets. Every story carries separate Explorer (6–8) and Scholar (9–12) text, chosen once by the grown-up in setup or Parents' Corner, so the reader skips the tier row and shows the title sooner; kids tap `A− / A+` for bigger type, remembered on device. Sits under a framed *Today's Discovery* hero in the warm Storybook Library style. Rex the field-guide dinosaur pops in once beside Quick facts and on an empty search, then stays still.
+- **Explore:** browse Animals / Space / History shelves with a visible search bar, save stories to *My favorites*, and read any bundled Starter story with quick facts in a Back-aware reader. Every card and the reader open on a real bundled field-guide photo (CC0 / Public Domain / CC BY / CC BY-SA, sources listed in `public/media/articles/attribution.json`), so Explore works with the radio off. Stories and *Today's Discovery* open in a calm full-screen reading view with a pinned top bar, separate scrolling body, and a 760px centered sheet on tablets. Every story carries separate Explorer (6–8) and Scholar (9–12) text, chosen once by the grown-up in setup or Parents' Corner, so the reader skips the tier row and shows the title sooner; kids tap `A− / A+` for bigger type, remembered on device. Sits under a framed *Today's Discovery* hero in the warm Storybook Library style. Rex the field-guide dinosaur pops in once beside Quick facts and on an empty search, then stays still. Compact 56px subject tiles keep focus on the stories, a "Showing N stories" count sits right above the grid, and each story card has a clear bordered Favorite button.
 - **Kid Controls:** one 56px brass Mute switch in the header with clear on/muted states (remembered on device), gentle bundled offline earcons for taps, favorite stars, stories and the parent gate (60ms anti-spam throttle), and a double-tap Back guard, so a single accidental Android / browser Back press shows a short hint instead of closing the app, plus gentle haptic taps on real Android devices.
 - **Wild Sound Lab:** Exotic wildlife audio soundboard with acoustic facts and a timed Guess the Sound challenge.
 - **Top 10:** Curated Guinness-style Record-Breaker lists linked directly to offline articles.
 - **Field Notebook:** Touch-friendly drawing canvas + collectible creature/fact card maker.
> build · deepseek-v4.1-flash-free
Completed **T-FIX6c-2** (remaining Explore tile polish). All edits are left unstaged; no git commit or push was run.
**What changed**
- `src/components/ExploreShelf.tsx` + `src/i18n/en.json`: moved the story count out of the Favorites bar to directly above the story grid and updated copy to `Showing N stories` / `Showing 1 story` (simple kid English, no em dashes).
- `src/styles/explore.css`:
  - Category tiles are more compact: reduced padding and 36px medallions while keeping the 56px minimum touch target.
  - Favorite star is now an opaque 56px parchment button with a clear `--ink-secondary` border and dark gold edge when saved.
  - Count label margin tightened above the grid.
- `e2e/explore.spec.ts`: added a dual-viewport test verifying compact 56px+ tiles, the count label directly above the grid, opaque 56px bordered Favorite button with contrasting/pressed edge, filter label updates, and `page.goBack()` closing the reader.
- `TASKS.md`, `CONTEXT.md`, `README.md`: moved T-FIX6c-2 to Done and synced concise notes.
**Verification**
- `npm run typecheck`: passed
- `npm run build`: passed
- `npx playwright test e2e/explore.spec.ts`: **20 passed**, 2 viewport-only skips (phone + tablet runs green)
```
