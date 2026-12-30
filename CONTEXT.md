# WonderBook: Architecture & Context

## Product Lock
- **Target:** ages 6 to 12 (Play Families), phones and tablets. Store: `Ad-Free Offline Kids Encyclopedia`.
- **4 tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook, plus Parents' Corner behind the lock.
- **Money:** free Starter, bundled Packs and Pass (Billing `>= 8.0`); buy, restore and rate only behind the Parent Gate.
- **Copy and media:** US kid English, no em dashes; CC0/PD/CC BY/CC BY-SA only.

## New Look (in progress)
- **Read:** `design/redesign/PLAN.md` (order, lessons, moves, sounds), `screens/`, DESIGN_SYSTEM 0.
- **Moved so far:** colors, clock, buttons, bars, Explore, story parts/cards/top/quiz/bar, tablet story, badge card, `LevelPage`, My Trophies, reader trigger, shelf bars, badges, Days Old, Sound Lab + Guess, Top 10, Solar System, Notebook phones (picked-tool row, tall paper, dark tool box), tablet tool panel, fact card form, My saves (`DrawingViewer`), stamp picker, Parents' Corner top + rows (Readers, text/sound/voice, PIN, log, privacy/credits, rate, reset), Parent Setup, Parent Gate, Time's Up, reader picker.
- **Explore tablet (>=900px):** sticky tall photo left; right shelf with 3 round actions, 2-across tiles and picks; shelf pages 3 across.
- **Still old:** photo viewer.
- **Looks:** Day (`storybook`) and Space in `content/themes.ts`; tokens only from `styles/tokens.css`.
- **Tokens:** `--font-head`, `--radius-md/lg/pill`, `--tap` 56px, `--edge*` (0), `--press*`, `--move-fast`, `--wb-safe-*`.
- **Shared parts:** `StoryCard`, `StoryGrid`, `SearchResults`, `StoryTools`, `StoryFacts`, `RingPhoto`, `TrophiesButton`, `FavoriteButton`, `ExploreRows`, `ShelfTiles`, `SurpriseCard`, `Modal`, `LevelPage`, `PhoneTopStrip`, `TurnSoundOnButton`, `StoryReaderOverlay`, `useStoryReader`, `ReadingWeekChart`, `ParentsRow`, `ParentsRowPage`, `.wb-btn`, `.wb-medallion`, `.shelf-scroll-wrap`. Reuse, never copy.
- **Shelf photos:** each shelf names a real `photoStory` (`scripts/test-shelves.mjs`).
- **Sizes:** phone below 900px (`usePhoneLayout`), side bar from 900px. Check 390, 360 XL, 750x1130, 1024.
- **Bars:** `useBarRepaint`/`useBarTint` stop blank bars on phones; fixed, `[data-repaint]`.
- **Clock icons:** `systemBars.ts` reads top-left color; `page` modals cover.
- **CSS from `main.tsx`:** shell, setup, explore, reader, reader-tablet, quiz, lightbox, notebook, trophies, level-page, days-old, stamps, parents, readers.
- **Tests:** one file per subject; `e2e/helpers.ts` finds buttons/places; run `affected-tests.mjs`.

## Tech Stack & Gates
- **Web:** Vite 7, React 19, TS (`base: './'`, no StrictMode), Phosphor icons. Body font Atkinson with a plain 0.
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics, app, tts. No `AD_ID`, backup off.
- **Build gates:** content, script tests, tokens, madge, jscpd <1%, size limits.
- **Checks:** smoke each run; full + APK every 5; Lighthouse >=90; `saved-data.json` proves old saves open.

## Saved Data (never wiped)
- **One door:** `storage/localStore.ts`, plain keys `wonderbook.<name>.v1`, per reader (`profiles.ts`, 4 max), SQLite safe copy.
- **Preferences:** `preferences` `{ readingLevel, textSize, setupComplete, theme }`, `reader` `{ scaleIndex }`, `sound`, `voice`.
- **Progress:** `favorites`, `stars`, `read`, `scholar`, `level`, `badges`, `days`, `readinglog`, `screentime`, `today`, `surprise`.
- **Grown-ups:** `gate` (tries, rest), `pin` (salted SHA-256; broken means the sum).
- **Notebook:** drawings in IndexedDB (max 200), `cards` (max 300); full says so, nothing is trimmed.

## Screens
- **Back:** `useOverlayHistory` and `Modal` close one layer per Back, keep focus inside and make the page behind inert.
- **Errors:** `ErrorBoundary` for app, story, part and sheet; `lazyPart` + `warm()` for late screens.
- **Explore (`ExploreShelf`, `SearchPage`, `useExploreList`):** `view` is `home`, `shelf` or `search`; full list + Show more only on shelf/search; 24 cards + Show more; 8 shelves (hidden below 10 stories).
- **Picks (`recommend.ts`):** Picked for you needs a read or heart; Surprise me takes unread first; reasons true.
- **Search:** index loads on first tap; 1 typo from 4 letters; title start first, then shelf; tall rows with shelf ink, matched sentence third line.
- **Story (`ArticleReader`, `ReaderBody`, `useStorySpeech`):** two levels, `photoFocus` photos, `I read it!`, stamp, 3 next cards; from 900px fixed left photo/title pane, right sheet scrolls, fixed bar, zoom tap clears nav, turn keeps place.
- **Read Aloud (`readAloud.ts`):** offline voices only, highlights the sentence; hidden by Read Myself Only.
- **Quiz:** yellow card opens shelf-dark quiz page (top bars, photo ring, rising sheet); keeps place; 3 questions, star, `I read it!`, `Play again`.
- **Photos (`PhotoLightbox`):** tap zoom, swipe, 56px arrows, credit.
- **Sound Lab:** lazy; orange player (ring, waves, Play/Stop, fact, Read story via shared hook); 4 habitats + shelf groups; Guess the Sound dark card (yellow Play), 3 fair choices, no repeats; Steam Train photo matches clip.
- **Sounds:** 24 clips (8 animal, 6 body, 5 earth, 5 machines); Back plays `back`; Solar System plays `space-open`/`planet` (stops on close/mute); only wins play over voice/Sound Lab at 0.35.
- **Top 10:** lazy, 9 lists; phone rank 1 hero + sheet rows 2 to 10; tablet tall rank 1 photo left, lists + rows 2 to 10 scroll right.
- **Notebook:** strokes replay; `notebookCanvas`, `floodFill`; page shape keeps pixels, phone tools and saved note stay clear; stamps, cards, My saves.
- **My Trophies:** `MyTrophies` loads progress; `LevelCard`, `TrophyLooks`, `TrophyBadges`, stamps, Days Old. Levels in `levels.ts`, never go down.
- **Parents' Corner:** `ParentSetup` first, then PIN or sum gate; lazy readers/voice/credits preload before unlock; log, timer, reset, privacy.
- **Timer:** `useReadingTime` counts only with a story open; `TimeUp` closes with Back.

## Content
- **198 stories, 8 shelves + Solar System:** `index.json` for cards/search; one file per story via `storyLoader`.
- **Photos:** main + 0 to 2 extras, 400x267 thumbs (`make-thumbs.mjs`), credits in `attribution.json`.
