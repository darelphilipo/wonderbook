# PLAN REQUEST — REGRESSION-FIX

> **Why Autopilot Paused:** Full regression failed three times in a row.
> **How to Resume:** Paste this file into Gemini, then reply on the `needs-human-plan` GitHub Issue with `/plan <paste Gemini plan>`.

## CONTEXT.md
```markdown
# WonderBook: Architecture & Context

## Product Lock
- **Target:** ages 6 to 12 (Play Families), phones and tablets. Store name `Ad-Free Offline Kids Encyclopedia`.
- **4 tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook, plus Parents' Corner behind the lock.
- **Money:** free Starter, bundled Packs and Pass (Billing `>= 8.0`); buy, restore and rate only behind the Parent Gate.
- **Copy and media:** US kid English, no em dashes; CC0/PD/CC BY/CC BY-SA only, no NC/ND/AI.

## New Look (rebuild in progress)
- **Read:** `design/redesign/PLAN.md` (order, lessons, movement, sounds), the mockup in `screens/`, DESIGN_SYSTEM section 0.
- **Moved so far:** colors, clock, buttons, bars, Explore parts, story cards, story top under 900px, story headings + green `I read it!`, story boxes, Quick facts boxes, More photos heading, Keep exploring photo cards, yellow Quick quiz card, quiz page, bottom story bar (Listen, Text, Card, Longer/Shorter; in-story jobs hidden on phones).
- **Explore tablet (>=900px):** sticky tall photo left; right shelf column with 3 round actions, 2-across tiles and picks; shelf pages 3 across.
- **Still old:** top header, story page from 900px, My Trophies, other tabs, Parents' Corner.
- **Looks:** Day (saved id `storybook`) and Space, `content/themes.ts`. Colors, sizes and moves only from `styles/tokens.css`.
- **Tokens:** `--font-head`, `--radius-md/lg/pill`, `--tap` 56px, `--edge*` (0), `--press*`, `--move-fast`, `--move`, `--wb-safe-*`.
- **Shared parts:** `StoryCard`, `StoryGrid`, `SearchResults`, `StoryTools`, `StoryFacts`, `RingPhoto`, `FavoriteButton`, `ExploreRows`, `ShelfTiles`, `SurpriseCard`, `Modal`, `.wb-btn`, `.wb-medallion`, `.shelf-scroll-wrap`. Reuse, never copy.
- **Shelf photos:** each shelf in `shelves.ts` names a real `photoStory`; `scripts/test-shelves.mjs` checks it.
- **Sizes:** phone layout below 900px (`usePhoneLayout`), side bar from 900px. Check 390, 360 Extra large, 750x1130, 1024.
- **Bars:** `useBarRepaint` and `useBarTint` stop blank bars on phones. Phones: `position: fixed`, `[data-repaint]`.
- **Clock icons:** `platform/systemBars.ts` reads the color at the top of a full page; the header itself always gets white icons.
- **CSS order:** `main.tsx` imports shell, setup, explore, reader, quiz, lightbox, notebook, trophies, days-old, stamps, parents, readers.
- **Tests:** one file per subject; `e2e/helpers.ts` finds buttons/places (`goToTrophies`, `pickShelf`, `openAllStories`, `openQuiz`, `tapInView`, `searchBox`/`searchFor`, `computedToken`); end with `affected-tests.mjs`.

## Tech Stack & Gates
- **Web:** Vite 7, React 19, TS (`base: './'`, no StrictMode), Phosphor icons. Body font Atkinson with a plain 0.
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics, app, tts. No `AD_ID`, backup off.
- **Build gates:** content, script tests, tokens, madge, jscpd <1%, JS <=215 KB, CSS <=28 KB gzip, dist <=150 MB.
- **Checks:** smoke each run; full + APK every 5; Lighthouse >=90; `saved-data.json` proves old saves still open.

## Saved Data (never wiped)
- **One door:** `storage/localStore.ts`, plain keys `wonderbook.<name>.v1`, per reader (`profiles.ts`, 4 max), SQLite safe copy.
- **Preferences:** `preferences` `{ readingLevel, textSize, setupComplete, theme }`, `reader` `{ scaleIndex }`, `sound`, `voice`.
- **Progress:** `favorites`, `stars`, `read`, `scholar`, `level`, `badges`, `days`, `readinglog`, `screentime`, `today`, `surprise`.
- **Grown-ups:** `gate` (tries, rest), `pin` (salted SHA-256; broken means the sum).
- **Notebook:** drawings in IndexedDB (max 200), `cards` (max 300); full says so, nothing is trimmed.

## Screens
- **Back:** `useOverlayHistory` and `Modal` close one layer per Back, keep focus inside and make the page behind inert.
- **Errors:** `ErrorBoundary` for app, story, part and sheet; `lazyPart` + `warm()` for late screens.
- **Explore (`ExploreShelf`, `SearchPage`, `useExploreList`):** `view` is `home`, `shelf` or `search`; full list + Show more only on shelf pages or the search page; 24 cards + Show more; 8 shelves (hidden below 10 stories).
- **Picks (`recommend.ts`):** Picked for you needs a read or a heart; Surprise me takes unread first; reasons are true.
- **Search:** index loads on first tap; 1 typo from 4 letters; title start first, then shelf; tall result rows with shelf ink, matched sentence as a third line.
- **Story (`ArticleReader`, `ReaderBody`, `useStorySpeech`):** two reading levels, photos with `photoFocus`, `I read it!`, stamp, 3 next photo cards.
- **Read Aloud (`readAloud.ts`):** offline voices only, highlights the sentence; hidden by Read Myself Only.
- **Quiz:** yellow card opens shelf-dark quiz page (top bars, photo ring, rising answer sheet); keeps place; 3 questions, star, `I read it!`, `Play again`.
- **Photos (`PhotoLightbox`):** tap zoom, swipe, 56px arrows, credit.
- **Sound Lab:** lazy; 4 habitats, shelf groups (My Body 6 clips); Guess the Sound 3 fair choices, no repeats; Steam Train photo matches clip.
- **Sounds:** 24 clips (8 animal, 6 body, 5 earth, 5 machines); Back plays `back`; Solar System plays `space-open`/`planet` (stops on close/mute); only wins play over voice/Sound Lab at 0.35.
- **Top 10:** lazy, 9 lists from `records.json`; sideways cards on tablets.
- **Notebook:** strokes replay on load; `notebookCanvas`, `notebookLiveInk`, `floodFill`; tools, stamps, fact cards, My saves.
- **My Trophies:** `MyTrophies` loads progress; `LevelCard`, `TrophyLooks`, `TrophyBadges`, stamps, Days Old. Levels in `levels.ts`, never go down.
- **Parents' Corner:** `ParentSetup` first, then PIN or sum gate; lazy readers/voice/credits preload before unlock so the page never jumps; log, timer, reset, privacy.
- **Timer:** `useReadingTime` counts only with a story open; `TimeUp` closes with Back.

## Content
- **198 stories, 8 shelves + Solar System:** `index.json` for cards and search, one file per story via `storyLoader`.
- **Photos:** main + 0 to 2 extras, 400x267 thumbs (`make-thumbs.mjs`), credits in `attribution.json`.

```

## TASKS.md
```markdown
# WonderBook — Autonomous Build Queue (v1.0 Beta — Ages 6–12)

> Tasks tagged with `[research]` trigger Pre-Flight Reddit/Web UX research (`.autopilot/research/<id>.md`) automatically before coding.

## In Progress

## Queue
- [ ] **T-NEW16 (New Look: Stories on Tablets):** After T-NEW13b. Mockup `story-tablet.html`. From 900px wide, inside the space beside the side bar: the left part has the same width as Today's Discovery on Explore (`clamp(320px, 36%, 392px)`) and stays in place, with the photo on top, Back and the heart on it, then the title and hook in white on the dark shelf color. The right part scrolls and holds the story, with lines of 45 to 75 letters. The story bar from T-NEW13 sits at the bottom of the right part, and the old buttons inside the story go away here too. The side bar and header stay. Give the row a height with `minmax(0, 1fr)`, as `max-height: 100%` does nothing without one. The story keeps its words, order, `data-` names and saved data, and it stays a `page` in `Modal`, with the app header above it. Colors come from tokens, in both looks. Tests at 1024x768, 1200x640 with Extra large text, 1280x800 and 750x1130: the longest title and hook fit beside the photo with no word cut (the photo gets shorter, never the words), only the right part scrolls, turning the tablet keeps the place in the story, the badge card never covers the bar, and Back closes the photo, then the story. Run `tablet-wide.spec.ts` and the story tests in `tablet-turn.spec.ts`. Update the tablet story lines in DESIGN_SYSTEM.md.
- [ ] **T-NEW17a (New Look: The Small Badge Card):** After T-NEW16. The owner picked: a new badge stays a small card that never stops a kid from reading. Only its look changes, in `trophies.css` (`.badge-card`): flat `--surface-card`, `--radius-lg`, no gold border, no gradient and no 3D edge (`--shadow-float` stays), Rex cheering on a `--tint-word` circle, `New badge` in sentence case, the badge name at `--text-lg` breaking only between words (never `overflow-wrap: anywhere`), and a yellow `Got it`. Its place, size rules, sound, confetti, `--badge-card-space`, `data-` names and when it shows stay the same. Tests: the longest badge name and praise at 360x740 with Extra large text, contrast 4.5 to 1 on the pixels in both looks, and the tests about the card covering things still pass unchanged.
- [ ] **T-NEW17b (New Look: The New Level Page):** After T-NEW17a. Mockup `new-badge.html`, used for levels only. A new level opens as its own full page through `Modal` (`fullscreen`), in a new component `LevelPage.tsx`: `--jewel-notebook-dark` behind everything, Rex cheering on a yellow ring, `New level`, the title (`--text-xl` or bigger, white), the praise line, and one yellow `Got it` button at least 64px high, always in view above `--wb-safe-bottom`. The ring fills once (`--move-win`), off with reduced motion. `Got it` is the only control, there is no round X, and Back does the same. Which level shows and when it counts as seen stay in `celebrations.ts` and `App.tsx`: badge cards come first and the level page last, only the highest level shows, it never opens over the quiz, a photo, a fact card, the Notebook or Parents' Corner but waits as the card does now, and it closes back to the same place in the story. Keep `data-level-celebration`, `data-level-praise`, `data-badge-dismiss`, the sound and the confetti (it shows above the page). A level no longer sets `--badge-card-space`. Tests: change the level tests in `levels.spec.ts` that expect a card which blocks nothing, put one helper `closeLevelPage(page)` in `e2e/helpers.ts`, and use `node scripts/affected-tests.mjs` to find the others. The page joins the list in `e2e/design-rules.spec.ts`. Check 390x844, 360x740 with Extra large text, 1024x768 and 1200x640, Back from it with a story open, and a kid who earns two badges and a level in one tap. Update the celebration lines in DESIGN_SYSTEM.md. If the time is short, finish the app part, write the Handoff line and leave the tests for the next run.
- [ ] **T-NEW18a (New Look: The Top of My Trophies):** After T-NEW17b. Mockup `my-trophies.html` (purple top, white sheet). In `MyTrophies.tsx` and `trophies.css` the page opens with a flat `--jewel-notebook-dark` part, edge to edge: a round white Back button (arrow only, with its name for screen readers), then the level in the middle, a 128px circle with a yellow ring showing the way to the next level, the level title in white (`--text-xl`) and one line under it, `Level 5. 3 more stories to Level 6.`, from the words `LevelCard` uses. The circle holds this reader's picture (`readerPictures`, also with one reader). `RingPhoto` takes a story photo only, so let it take a child in place of the photo, never a second ring. The three counts sit in one row, with no boxes, on a white sheet that comes 32px up (`--radius-sheet`). The ring fills once (`--move-win`), off with reduced motion. At the highest level the ring is full and the line has no next level. Every feature, word, `data-` name, handler and saved value stays unless this task says so. Colors, sizes and moves come from tokens, in both looks. Tests at 390x844, 360x740 with Extra large text and 1024x768: the longest level title breaks only between words, white words reach 4.5 to 1 on the pixels, the counts stay in one row, the clock icons are white on the purple part, and Back closes one layer. Update the My Trophies lines in DESIGN_SYSTEM.md.
- [ ] **T-NEW18b (New Look: Pick a Look):** After T-NEW18a. Mockup `my-trophies.html`. `TrophyLooks` moves right under the three counts, with its own heading. Two flat cards side by side, each with a small picture of that look. The picked one has a 3px dark blue edge and a check, not color alone. No beige box, no brown edge. `ALL ABOUT ME` goes away as a heading, and Days Old waits as a plain button at the end of the page. Every feature, word, `data-` name, handler and saved value stays unless this task says so. Colors, sizes and moves come from tokens, 
... [truncated]
```

## Active Regression Failures
```markdown
# Regression Failures (Priority #0)

- **shelf-page.spec.ts :: chips, cards, trail cards and reader badges keep their shelf colors** (phone): Error: reader eyebrow expect(received).toBe(expected) // Object.is equality Expected: "rgb(21, 115, 71)" Received: "rgb(255, 255, 255)"
- **sound.spec.ts :: preloads clips, plays matched earcons, respects mute, and logs zero audio errors** (phone) [flaky: passed on retry, check only if it repeats]: Error: expect(received).toEqual(expected) // deep equality Expected: ArrayContaining [StringContaining "/media/sfx/story-open.mp3"] Received: ["http://127.0.0.1:4173/media/sfx/rex-pop.mp3", "http://127.0.0.1:4173/media/sfx/tap.mp3", "http://127.0.0.1:4173/media/sfx/favorite-on.mp3", "http://127.0.0.1:4173/media/sfx/favorite-off.mp3", "http://127.0.0.1:4173/media/sfx/rex-pop.mp3", "http://127.0.0.1

```
