# PLAN REQUEST — REGRESSION-FIX

> **Why Autopilot Paused:** Full regression failed twice consecutively.
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook — Architecture & Context (< 80 lines, < 6 KB)

## Product Lock
- **Target:** Ages 6–12 (Google Play Families Policy). Museum / NatGeo Kids aesthetic (`#FFFDF7` parchment default).
- **Store Claim:** `Ad-Free Offline Kids Encyclopedia`
- **4 Tabs (gated in `src/tabs.ts`):** `Explore`, `Wild Sound Lab`, `Top 10`, `Field Notebook` + low-contrast `Parents' Corner` lock. Kid Mode renders only shipped tabs: Explore + Field Notebook.
- **Monetization:** Free Starter + bundled one-time Expansion Packs + Lifetime Pass via Play Billing `>= 8.0` (no CDN); buys/restores/reviews stay behind the Parent Gate.
- **Copy & Media Rules:** US school-kid English, zero em dashes in Kid Mode (`en.json` + stories). Photos/audio only `CC0`/`PD`/`CC BY`/`CC BY-SA`; no `NC`/`ND`, no AI media.

## Tech Stack & 2026 Android Baseline
- **Web:** Vite 7 + React 19 + TS (`base: './'`, StrictMode off so overlays push history once). Local Atkinson Hyperlegible + `@phosphor-icons/react` duotone icons.
- **Native:** Capacitor `8.4.0` (`compileSdk/targetSdk 36`, AGP `8.13.0`), `@capacitor-community/sqlite@8.1.1` (lazy `sqliteBridge.ts`; `jniLibs.useLegacyPackaging = false`, 16 KB alignment), haptics `8.0.2`, app `8.1.2`.
- **Audio & Mascot:** `sound.ts` preloads 9 local MP3 earcons (60ms throttle, mute guard); 56px brass `.sound-toggle`; `RexMascot.tsx` plays `rex-pop` on pop-in.
- **Compliance:** `AndroidManifest.xml` strips `AD_ID` (`tools:node="remove"`), keeps `INTERNET`, allowBackup=false; checked by `npm run verify:android`.
- **Testing & CI:** Playwright `phone` 390x844, `tablet` 1024x768, `tablet-wide` 1280x800; 7 specs (smoke, explore, notebook, parents, sound, design-rules, tablet-wide); smoke each push, full regression + APK every 5th; WCAG AA gates.
- **Artifact Gate:** `npm run verify:artifacts` checks `.so` 16 KB ZIP/ELF alignment and APK/AAB budgets (<30/<180 MB).
- **Lighthouse Gate:** `npm run audit:lighthouse` gates phone + tablet on Perf >=90, A11y >=95, CLS <0.1.

## Active Architecture & State Keys
- **Styles (`src/styles/`):** `tokens/theme/shell/setup/explore/parents.css`; `--wb-safe-*` pads `.content`/`.modal__body`; type `14/16/19/24/32px`; `.reader` `--reader-scale`; 64px topbar (44px medallion, 56px controls).
- **Storage Keys (guarded `localStorage`, versioned for T4 SQLite):**
  - `wonderbook.preferences.v1` (`src/storage/preferences.ts`): `{ readingLevel: 'explorer'|'scholar', textSize: 'regular'|'large'|'xlarge', setupComplete }`; sets `<html data-text-size>`.
  - `wonderbook.favorites.v1` (`src/content/explore.ts`): saved story IDs.
  - `wonderbook.read.v1` / `wonderbook.scholar.v1` (`src/content/explore.ts`): finished story IDs and Scholar-version reads, only grow.
  - `wonderbook.surprise.v1` (`src/content/explore.ts`): Surprise Me cycle IDs (shared with T-RECO1).
  - `wonderbook.stars.v1` (`src/content/explore.ts`): saved quiz star IDs.
  - `wonderbook.reader.v1`: `{ scaleIndex }` (`0.9 / 1 / 1.15 / 1.3 rem`).
  - `wonderbook.sound.v1` (`src/storage/sound.ts`): mute boolean (`<html data-sound="on|off">`).
  - `wonderbook.gate.v1` (`src/storage/gate.ts`): Parent Gate `{ wrongAttempts, lockedUntil }` so cold start cannot skip the 30s rest.
  - `wonderbook.notebook.v1`: current page; migration flag; drawings in IndexedDB `wonderbook-notebook` (600px, max 60); `wonderbook.cards.v1`: Fact Cards JSON.
  - `wonderbook.readinglog.v1` (local-day secs, 30-day prune); `wonderbook.screentime.v1` (limit/used); `wonderbook.welcome.v1` (last Explore day); `wonderbook.today.v1` (today's reads).
- **Overlays & Back (`useOverlayHistory.ts`, `Modal.tsx`):** Stack closes one level per Back; `useBackExitGuard()` hints then exits. `Modal`: focus trap, Escape, backdrop tap, inert top-only, left `<- Back`, 56px X; `page` below header/beside rail keeps topbar/tabs live (only `main.content` inert, no `aria-modal`), tab taps close it via history.
- **Photo Lightbox:** Hero tap opens a dark Back-aware zoom plate + credit.
- **Explore & Reader:** 12 stories; shelf chips snap; search/hearts/`Surprise me`/`I read it!`/`photoFocus`; 3:2 hero ≤45vh; one Rex; `Aa` panel Back-aware (focus back to `Aa`).
- **Read Stamp (T-POLISH11):** Read cards stay full colour with a green `Read` check on photo; sr-only `, read` (no aria-label).
- **Search (T-FIX17):** Shelf names show every story; 4+ letter typos match titles/tags; empty search shows 3 picks + Surprise Me.
- **Wonder Trail (`recommend.ts`):** Picked needs a read/heart, skips Discovery, wraps titles, plain 14px reasons, stays until reopen/filter/story return; tablet 3 across.
- **Quick Quiz:** 3 questions; Scholar swaps one for why/how (`scholarQuiz`); wrong-pick why line, free retry, star on pick 3 with `celebrating` Rex + earcon; header star count and singular label update at once.
- **Notebook:** sr-only h1, tablet canvas, autosave, 60 pages, Fact Cards; `StoryFactCard.tsx` photo; My saves tiles use page paper; `New page` shows a 4s `Saved to My saves` note with 56px `Open`; `NotebookStamps.tsx` = Back-aware 12 read story stamps.
- **Parents' Corner (`ParentsGate.tsx`):** `ParentSetup` -> *Hand to Kid*; math gate (30s rest) opens level, text size, Reading Log badges/stats, Screen-Time Timer, Back-aware Privacy/Attribution, Reset.
- **Reading Log & Timer:** `useReadingTime` counts story seconds; Back-aware `TimeUp` shows today's stories/stars after limit + 60s grace; future `dateKey` resets today.
- **Keep exploring (`relatedStories`):** 2 Back-aware next-read cards swap the story at top.
- **Days Old (`DaysOld.tsx`):** local calendar math, 56px steppers, `You are N days old!`, birthday fact, Back-aware, no saving; opens from My Trophies `All about me`.
- **Progress & Trophies:** 16 visible badges (Dinosaurs hidden until T14a-5) via shared `visibleBadges()`; star opens `MyTrophies.tsx`; Welcome Back once a day.
- **Content (T14a-1/3):** fetch-starter-sources.mjs caches wiki text/media; validate-content.mjs gates licenses, attribution, em dashes, links, readability, tags; plates keep heads/tops in frame.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress
*(none)*

## Queue
- [ ] **T-FIX24 (Back Steps Through Stories):** Tapping a `Keep exploring` card swaps the story without adding a history step, so after 5 hops one Back press jumps straight to Explore. Make each hop add one step: Back returns to the story the kid came from (scrolled to the top is fine), and Back on the first story returns to Explore as today. Keep a small list of opened story ids in `ExploreShelf` and add one history entry per hop with the existing `useOverlayHistory` pattern; do not change how `Modal` works for other screens. Also, `Keep exploring` must not show the story the kid just came from when there are other picks (stops Pyramids to Petra to Pyramids ping-pong). Playwright on phone and tablet: open a story, take 3 hops, 3 `page.goBack()` calls land on each earlier story in order, the 4th lands on Explore with its scroll kept; the card for the story you came from is not shown.
- [ ] **T-POLISH14 (Quiz Pick and Fact Card Small Fixes):** (1) A wrong quiz pick is shown only by red color. Add a small `Your pick` tag (text plus a soft icon, not a big red X) on the kid's wrong choice, so it does not rely on color; the right answer keeps its green check. (2) `Make a fact card` shows `Speed` for every story, so The Pyramids of Giza gets `Speed 3 of 5`. Show `Speed` only for Animals and Dinosaurs stories; keep `Size` for all. (3) The fact box stops at 180 letters with no warning. Show `N left` under it once 30 or fewer are left. Copy in `src/i18n/en.json`. Playwright on phone and tablet: wrong pick shows `Your pick`; a History story card has no Speed row; typing 160 letters shows `20 left`.
- [ ] **T-FIX26 (New Badge Card Always in View):** The `New badge` card is drawn at the very top of the page. Explore keeps its scroll spot after a story, so the card is usually above the screen and the kid never sees it (checked at 390x844, 1024x768 and 360x740: card 1,000 to 2,000px above the view). Show the card fixed on screen instead: a calm card near the bottom on phone (above the bottom bar, not covering it) and bottom center on tablet, with the same Rex, praise and `Got it`. Back still closes only the card. Also check for new badges right after a drawing is saved (`New page` in the Field Notebook) and after a fact card is saved from the Notebook, so `First Drawing` shows on the Notebook tab and not later on Explore. Playwright on phone and tablet: scroll Explore down, read the 5th story, go back: the card is inside the viewport; save a first drawing: the card shows on the Notebook tab; Back closes only the card.
- [ ] **T-FIX27 (Days Explored Never Goes Down):** `Days explored` and the 3, 7 and 14 day badges are counted from the Daily Reading Log, which keeps only 30 days. A kid with 14 days saw the number drop to 7 after reading on a later day. Keep the explored days in their own list that is never trimmed (new key `wonderbook.days.v1`, a plain list of `YYYY-MM-DD` days, one entry per day, so it stays tiny). Add today whenever reading time is logged. On first load, copy any days already in the reading log into it so nobody loses days. Use it for `Days explored` and the day badges; leave the parents' Daily Reading Log and its 30 day trim as they are. Unit test: 14 days from 25 to 38 days ago, then a read today, gives 15. Playwright on phone and tablet that the number shown in My Trophies does not drop.
- [ ] **T-POLISH15 (My Trophies Tablet Layout and Badge Polish):** Do after T-FIX23 and use its shared badge list. (1) On tablet the numbers and shelf bars sit in a narrow left column that ends early, leaving a big empty area beside the badges. Put the 3 numbers and the shelf bars in one full-width row above Badges, and show badges 4 across on tablet (2 across on phone stays). (2) `Star Collector` and `Two Weeks` both use the Medal icon. Give `Two Weeks` its own icon (`CalendarCheck`). (3) `Story Explorer` (25) and `Story Master` (50) cannot be earned with 12 stories, so a kid who read everything still sees `13 more stories to go`. Hide a story-count badge while the app has fewer stories than its goal, the same way the Dinosaur badge is hidden, but keep it if already earned. Do it in the shared badge list so My Trophies and Parents' Corner match. (4) The next badge line says only `1 more star to go`. Name the badge: `Next: First Star. 1 more star to go.` (5) The Deep Diver praise says `Scholar mode`, a grown-ups' word. Change it to `You read 3 longer stories!`. Copy in `src/i18n/en.json`. Playwright on phone and tablet: no empty column on tablet, every badge has a different icon, the 25 and 50 badges are hidden at 12 stories, the next line names the badge.
- [ ] **T9c-4b (Place Explorer Stamps):** Tap a stamp in My stamps to place it on the Field Notebook page; keep it dragged and resized with two fingers, saved with the page strokes and loaded back with the drawing. Dual-viewport tests.
- [ ] **T14a-2 (Photo Picker & Contact Sheet):** Add `scripts/pick-starter-photos.mjs` that applies `CONTENT_RULES.md` sections 4, 8 and 9 to the cached candidates, keeps the 12 existing plates, writes `800x533` WebP plates (`< 120 KB`, EXIF stripped) and `attribution.json` entries, saves candidate notes to `.content-cache/photos/`, and writes `content/review/starter-photos.html`. Expect about 25 of 60 topics to need a Commons search because their lead image is portrait, square, a diagram or GFDL-only. Also replace the Emperor Penguin plate: it is black and white and the heads touch the top edge. Pick a color photo with every head fully in frame.
- [ ] **T14a-3b (Fact and Word Checks):** Add `scripts/check-grounding.mjs` and an `npm run check:grounding` script. For every story in `public/packs/starter/articles.json`: (1) every number in `hook`, `body`, `scholarBody`, `facts`, `at_a_gl
... [truncated]
```

## Active Regression Failures
```markdown
# Regression Failures (Priority #0)

- **explore.spec.ts :: Today's Discovery opens the full reader and counts toward shelves** (tablet): Error: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeHidden[2m([22m[2m)[22m failed  Locator:  getByRole('dialog', { name: 'The Pyramids of Giza' }) Expected: hidden Received: visible Timeout:  5000ms  Call log: [2m  - Expect "toBeHidden" getByRole('dial
- **explore.spec.ts :: refreshes Today's Discovery when returning after local midnight** (tablet): Error: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeHidden[2m([22m[2m)[22m failed  Locator:  getByRole('dialog', { name: 'The Honeybee Dance' }) Expected: hidden Received: visible Timeout:  5000ms  Call log: [2m  - Expect "toBeHidden" getByRole('dialog
- **explore.spec.ts :: reader title and hook step with the text size under a flat eyebrow** (phone): Error: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeHidden[2m([22m[2m)[22m failed  Locator:  getByRole('dialog', { name: 'Blue Whale' }) Expected: hidden Received: visible Timeout:  5000ms  Call log: [2m  - Expect "toBeHidden" getByRole('dialog', { nam
- **explore.spec.ts :: reader title and hook step with the text size under a flat eyebrow** (tablet): Error: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeHidden[2m([22m[2m)[22m failed  Locator:  getByRole('dialog', { name: 'Blue Whale' }) Expected: hidden Received: visible Timeout:  5000ms  Call log: [2m  - Expect "toBeHidden" getByRole('dialog', { nam
- **tablet-wide.spec.ts :: opens a wide full-page story with uncropped heads and Back closes it** (tablet-wide): Error: [2mexpect([22m[31mreceived[39m[2m).[22mtoBeGreaterThan[2m([22m[32mexpected[39m[2m)[22m  Expected: > [32m640[39m Received:   [31m536[39m

```
