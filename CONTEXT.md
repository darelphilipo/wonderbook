# WonderBook: Architecture & Context

## Product Lock
- **Target:** ages 6 to 12 (Play Families), phones and tablets. Store name `Ad-Free Offline Kids Encyclopedia`.
- **4 tabs (`src/tabs.ts`):** Explore, Sound Lab, Top 10, Notebook, plus Parents' Corner behind the lock.
- **Money:** free Starter, bundled Packs and Pass (Billing `>= 8.0`); buy, restore and rate only behind the Parent Gate.
- **Copy and media:** US kid English, no em dashes; CC0/PD/CC BY/CC BY-SA only, no NC/ND/AI.

## New Look (rebuild in progress)
- **Read:** `design/redesign/PLAN.md` (order, lessons, movement, sounds), the mockup in `screens/`, DESIGN_SYSTEM section 0.
- **Moved so far:** colors, clock, buttons, bars, story cards, Discovery, home hides its story list, search page (`SearchPage`, `Search stories` on Discovery, focused box, yellow card, own Back, kept words/place), shelf page (`ShelfPage`, own scroll, `RingPhoto`, `Surprise me` + `My favorites`, big and small cards), shelf tiles (`ShelfTiles`, `Pick a shelf`, small `RingPhoto`), Picked cards (`ExploreTrail`, 250x300, own heading), yellow `Cannot pick?` card (`SurpriseCard`) with Rex peeking (home order: Discovery, Pick a shelf, Picked cards, card, My favorites, All stories).
- **Still old:** top header, story page, quiz, My Trophies, other tabs, Parents' Corner.
- **Looks:** Day (saved id `storybook`) and Space, `content/themes.ts`. Colors, sizes and moves only from `styles/tokens.css`.
- **Tokens:** `--font-head`, `--radius-md/lg/pill`, `--tap` 56px, `--edge*` (0), `--press*`, `--move-fast`, `--move`, `--wb-safe-*`.
- **Shared parts:** `StoryCard`, `StoryGrid`, `StoryTools`, `StoryFacts`, `RingPhoto`, `FavoriteButton`, `ExploreRows`, `ShelfTiles`, `SurpriseCard`, `Modal`, `.wb-btn`, `.wb-medallion`, `.shelf-scroll-wrap`. Reuse, never copy.
- **Shelf photos:** each shelf in `shelves.ts` names a real `photoStory` on that shelf; `scripts/test-shelves.mjs` checks it.
- **Sizes:** phone layout below 900px (`usePhoneLayout`), side bar from 900px. Check 390, 360 Extra large, 750x1130, 1024.
- **Bars:** `useBarRepaint` and `useBarTint` stop blank bars on real phones. Phones: `position: fixed`, `[data-repaint]`.
- **Clock icons:** `platform/systemBars.ts` reads the color at the top of a full page; the header itself always gets white icons.
- **CSS order:** `main.tsx` imports shell, setup, explore, reader, quiz, lightbox, notebook, trophies, days-old, stamps, parents, readers.
- **Tests:** one file per subject (`explore`, `discovery`, `shelf-page`, `search`, `story`, `story-more`, `picks`, ...); `e2e/helpers.ts` finds buttons and places (`goToTrophies`, `pickShelf`, `openAllStories`, `tapInView`, `searchBox`/`searchFor` (open the search page when closed), `computedToken`); end with `affected-tests.mjs`.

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
- **Search:** index loads on first tap; 1 typo from 4 letters; title start first, then shelf; matched sentence shown.
- **Story (`ArticleReader`, `ReaderBody`, `useStorySpeech`):** two reading levels, photos with `photoFocus`, `I read it!`, stamp, 2 next stories.
- **Read Aloud (`readAloud.ts`):** offline voices only, highlights the sentence; hidden by Read Myself Only.
- **Quiz:** 3 questions, star at the end, `I read it!` above `Play again`.
- **Photos (`PhotoLightbox`):** tap zoom, swipe, 56px arrows, credit.
- **Sound Lab:** lazy; 4 habitats, then shelf groups (My Body has 6 clips); Guess the Sound has 3 fair choices, no repeats.
- **Sounds:** 24 clips (8 animal, 6 body, 5 earth, 5 machines); Back plays `back`; Solar System plays `space-open`/`planet` (stops on close/mute); only wins play over voice/Sound Lab at 0.35.
- **Top 10:** lazy, 9 lists from `records.json`; sideways cards on tablets.
- **Notebook:** strokes replay on load; `notebookCanvas`, `notebookLiveInk`, `floodFill`; tools, stamps, fact cards, My saves.
- **My Trophies:** `MyTrophies` loads progress; `LevelCard`, `TrophyLooks`, `TrophyBadges`, stamps, Days Old. Levels in `levels.ts`, never go down.
- **Parents' Corner:** `ParentSetup` first, then PIN or sum gate; lazy readers/voice/credits preload before unlock so the page never jumps; log, timer, reset, privacy.
- **Timer:** `useReadingTime` counts only with a story open; `TimeUp` closes with Back.

## Content
- **198 stories, 8 shelves + Solar System:** `index.json` for cards and search, one file per story via `storyLoader`.
- **Photos:** main + 0 to 2 extras, 400x267 thumbs (`make-thumbs.mjs`), credits in `attribution.json`.
