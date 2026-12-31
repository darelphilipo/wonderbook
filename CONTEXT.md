# WonderBook: Architecture & Context

## Product Lock
- **Target:** ages 6 to 12 (Play Families), phone and tablet. Store: `Ad-Free Offline Kids Encyclopedia`.
- **4 tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook, plus Parents' Corner behind the lock.
- **Money:** free today, `SupportCard`, before it `RateCard` once (Android); `store.ts` rules, `purchases.ts` dynamic Play adapter; extras may be paid.
- **Copy and media:** US kid English, no em dashes; CC0/PD/CC BY/CC BY-SA only.

## Look & Parts
- **Read:** `DESIGN_SYSTEM.md` (look, type, Back, tablet rules) and `design/redesign/PLAN.md` (moves, sounds).
- **Upright tablet (>=900px, portrait):** Explore, story and Top 10 use a wide top photo; the rest scrolls below.
- **Explore tablet (>=900px, sideways):** sticky tall photo left; right shelf has 3 round actions, 2-across tiles and picks; shelf pages 3 across.
- **Looks:** Day (`storybook`) and Space in `content/themes.ts`; tokens only from `styles/tokens.css`.
- **Tokens:** `--font-head`, `--radius-md/lg/pill`, `--tap` 56px, `--press*`, `--move-fast`, `--wb-safe-*`.
- **Shared parts:** `StoryCard`, `StoryGrid`, `SearchResults`, `StoryTools`, `StoryFacts`, `RingPhoto`, `TrophiesButton`, `FavoriteButton`, `ExploreRows`, `ShelfTiles`, `SurpriseCard`, `Modal`, `LevelPage`, `PhoneTopStrip`, `TurnSoundOnButton`, `StoryReaderOverlay`, `useStoryReader`, `ReadingWeekChart`, `ParentsRow`, `ParentsRowPage`, `SupportCard`, `.wb-btn`, `.wb-medallion`, `.shelf-scroll-wrap`.
- **Shelf photos:** each shelf names a real `photoStory` (`scripts/test-shelves.mjs`).
- **Sizes:** phone below 900px (`usePhoneLayout`), side bar from 900px. Check 390, 360 XL, 750x1130, 1024.
- **Bars:** `useBarRepaint`/`useBarTint` stop blank bars; fixed, `[data-repaint]`.
- **Clock icons:** `systemBars.ts` reads top-left color; `page` modals cover.
- **CSS from `main.tsx`:** shell, setup, explore, reader, reader-tablet, quiz, lightbox, notebook, notebook-entries, trophies, level-page, days-old, stamps, parents, readers.
- **Tests:** one file per subject; `e2e/helpers.ts` finds buttons/places; run `affected-tests.mjs`; reader-switch reload tests use `test.slow()`.

## Tech Stack & Gates
- **Web:** Vite 7, React 19, TS (`base: './'`, no StrictMode), Phosphor icons. Body font Atkinson with a plain 0.
- **Native:** Capacitor 8.4.0 (SDK 36, AGP 8.13.0), sqlite 8.1.1 (lazy, 16 KB), haptics, app, tts, native-purchases 8.11.2 (dynamic). BILLING permission, no `AD_ID`, backup off.
- **Build gates:** content, script tests, tokens, madge, jscpd <1%, size limits.
- **Every screen, 8 sizes:** `scripts/app-screens.mjs`, used by `all-layouts.spec.ts` and emulator pictures. `TURNING` turns tablets.
- **Checks:** smoke each run; full + APK every 5; Lighthouse >=90; `saved-data.json` opens old saves.

## Saved Data (never wiped)
- **One door:** `storage/localStore.ts`, plain keys `wonderbook.<name>.v1`, per reader (`profiles.ts`, 4 max), SQLite copy.
- **Preferences:** `preferences` `{ readingLevel, textSize, setupComplete, theme }`, `reader` `{ scaleIndex }`, `sound`, `voice`.
- **Progress:** `favorites`, `stars`, `read`, `scholar`, `level`, `badges`, `days`, `readinglog`, `screentime`, `today`, `surprise`.
- **Grown-ups:** `gate` (tries, rest), `pin` (salted SHA-256; broken means the sum).
- **Notebook:** drawings in IndexedDB (max 200), `cards` (max 300); full says so, nothing is trimmed.

## Screens
- **Back:** `useOverlayHistory` and `Modal` close one layer per Back, keep focus inside and make the page behind inert.
- **Errors:** `ErrorBoundary` for app, story, part and sheet; `lazyPart` + `warm()` for late screens.
- **Explore (`ExploreShelf`, `SearchPage`, `useExploreList`):** `view` is `home`, `shelf` or `search`; 24 cards + Show more on shelf/search; 8 shelves (hidden below 10 stories).
- **Picks (`recommend.ts`):** Picked for you needs a read or heart; Surprise me takes unread first; reasons true.
- **Search:** index loads on first tap; 1 typo from 4 letters; title start, then shelf; tall rows with shelf ink, matched sentence third line; no words shows 8 topic chips.
- **Story (`ArticleReader`, `ReaderBody`, `useStorySpeech`):** two levels, `photoFocus`, `I read it!`, stamp, 3 next cards; phone body ends above bar; 900px+ fixed left photo/title pane, right sheet scrolls, zoom clears nav, turn keeps place.
- **Read Aloud (`readAloud.ts`):** offline voices only, highlights the sentence; hidden by Read Myself Only.
- **Quiz:** yellow card opens shelf-dark page (top bars, photo ring, rising sheet); keeps place; 3 questions, star, `I read it!`, `Play again`; phone answer hides ring so star/answers stay whole.
- **Photos (`PhotoLightbox`):** tap zoom, swipe, 56px arrows, credit.
- **Sound Lab:** lazy; orange player (ring, waves, Play/Stop, fact, Read story); 4 habitats + shelf groups; Guess the Sound dark card, 3 fair choices, no repeats; Steam Train photo matches clip.
- **Sounds:** 24 clips (8 animal, 6 body, 5 earth, 5 machines); Back plays `back`; Solar System plays `space-open`/`planet` (stops on close/mute); only wins play over voice/Sound Lab at 0.35.
- **Top 10:** lazy, 9 lists; phone rank 1 hero + sheet rows 2 to 10; tablet tall rank 1 photo left, lists + rows 2 to 10 scroll right.
- **Notebook:** strokes replay; `notebookCanvas`, `floodFill`; page shape keeps pixels; phone tools and saved note clear; stamps, cards, My saves.
- **My Trophies:** `MyTrophies` loads progress; `LevelCard` (`{name}'s trophies` with nickname), `TrophyLooks`, `TrophyBadges`, stamps, Days Old; levels in `levels.ts` never go down.
- **Parents' Corner:** `ParentSetup` first (age tile picks reading level, optional nickname, closed `More choices` for text/sound/PIN; `Hand to Kid` opens `Modal` hand-over card, saved on `Start exploring`), then PIN or sum gate; lazy readers/voice/credits preload before unlock; log, timer, reset, privacy; `SupportCard` after 10 stories shows nickname/`Your child`, stories and drawings.
- **Timer:** `useReadingTime` counts only with a story open; `TimeUp` Back closes.

## Content
- **198 stories, 8 shelves + Solar System:** `index.json` for cards/search; one file per story via `storyLoader`.
- **Photos:** main + 0 to 2 extras, 400x267 thumbs (`make-thumbs.mjs`), credits in `attribution.json`.
