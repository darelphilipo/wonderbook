# The New Look: Plan

Every feature, story, saved key and word stays. Only how it looks and where it sits changes. The owner approved the mockups on December 27, 2026. Each mockup is in `design/redesign/screens/` as plain HTML.

## Rules for every T-NEW and T-PREP task
1. **One task per run, and only that task.** The app works and looks tidy after every task, even with half the screens moved. Never start the next task early.
2. **No stops between the groups.** All tasks are in `## Queue`, in order. The app is checked on the way by the tests, the full check and pictures of the real app (`Checks in place of stops`).
3. **Move, never rebuild.** Keep the components, hooks, props, saved keys, ids and `data-` attributes. Change the markup only where the mockup needs it. Never touch `src/storage/`, story files or drawing code unless the task names them.
4. **Tests keep guarding.** A test that checks an old color, shadow or place is changed to check the new one in the same run. A test that checks size, overlap, Back, sound, saving or contrast is never made weaker. If one fails, the new layout is wrong.
5. **Both looks, all sizes.** Check Day and Space at 390x844, 360x740 with Extra large text, 1024x768 and 750x1130. Take a picture of each and open it with the Read tool next to the mockup.
6. **Bars:** keep `useBarRepaint`, `useBarTint`, `data-repaint` and `position: fixed` on phones exactly as they are.
7. **Find the tests you touched.** Before you finish, run `node scripts/affected-tests.mjs`. Fix every test line in its first list, then run the commands it prints. This is what keeps the full check green.
8. **Clean as you go.** When a screen has moved, delete the old styles it no longer uses, and change the DESIGN_SYSTEM.md lines that spoke about its old look, both in the same run.

## How to read a mockup file
- `<i data-icon="Trophy" data-weight="bold">` is the Phosphor icon `Trophy` with that weight. `src="photo:lions"` is that story's own photo.
- Numbers of stories, stars and minutes are samples. Real screens use the real numbers and the words in `src/i18n/en.json`.
- Use tokens, never the raw values. Colors: `#10203F` is `--ink-primary`, `#FFC72E` is `--accent-gold`, `#FFFFFF` is `--surface-card`, `#EEF2FA` is `--bg-canvas`, shelf colors are the `-dark` jewel of that shelf. Font sizes go to the nearest type token (14, 16, 19, 24, 32), so the 40px titles in a mockup are 32, rounding up for story text. The drawing page keeps `--radius-sm`. Corners: 28px is `--radius-lg`, 20px to 24px is `--radius-md`, round ends are `--radius-pill`.
- Fixed heights in a mockup are for the picture only. Real cards grow with Extra large text, and words are never cut.
- White text on a photo always sits on the dark fade, and is measured at 4.5 to 1 against the real pixels.

## The look in short
- **Real photos fill the screen**, and text sits on a dark fade at the bottom of the photo.
- **Every shelf has one strong flat color** with white text. No glossy gradients, no 3D lips, no brown, no parchment.
- **Yellow is the one main button color.** Dark blue is the text and the second button color. Main buttons are round-ended and shrink a little when pressed.
- **The round photo with a ring** shows how much of a shelf or level is done. It is one shared component, `RingPhoto`.
- **A white sheet with round top corners** slides 32px over the photo at the top.

## Where everything goes
| Today | In the new look |
| --- | --- |
| Header book or reader picture | The reader's round picture with the level ring, top left on Explore. It opens My Trophies |
| Header level button | The same round picture, with the level number on it |
| Header sound button | My Trophies, top right, and a sound button on Sound Lab |
| Header lock | My Trophies, top right, still behind the same Parent Gate |
| Who is reading? (2 to 4 readers) | A button under the picture in My Trophies |
| Shelf chips on Explore | Eight shelf tiles. A tile opens that shelf as its own page with its own Back |
| All stories and Show more | `All stories` at the end of Explore opens the same shelf page with every story |
| My favorites chip | A row on Explore and a button on the shelf page |
| Search box | A round button on Explore that opens the search page |
| Surprise me | The yellow card on Explore, the shelf page and the empty part of search |
| Solar System | The Space shelf page, as now |
| Longer story, text size, fact card, read aloud | One bar at the bottom of the story |
| Pick a look | My Trophies, right under the level |
| Days Old | My Trophies, the last button |

## Lessons we keep
We paid for these on real phones and tablets. A new layout never drops one.

| Lesson | How it is kept | Checked by |
| --- | --- | --- |
| Bars can go blank on real Android phones after a long page | Every bar that stays on screen, the new story bar too, takes `data-repaint` from `useBarTint()`, and `useBarRepaint` stays as it is. Screens loaded late still call `requestRepaint` | `e2e/bars.spec.ts`, and the pictures of the real app |
| Bars jump or vanish with `sticky` | On phones every bar is `position: fixed` | `e2e/bars.spec.ts` |
| The Android buttons and gesture line cover things | Bars, sheets and page ends add `--wb-safe-*`. The last card or button always scrolls clear above the bottom bar | design rules tests |
| The clock and battery icons sit on top of our page | A photo may run under them, but text and buttons start below `--wb-safe-top`, with a soft dark fade on the photo behind the icons | the pictures of the real app |
| Back must close one thing at a time | A shelf page, search and every pop-up use `useOverlayHistory`. Test 3 levels deep with a badge card waiting | `page.goBack()` tests |
| A kid must not lose their place | Shelf, search words, Show more, scroll and quiz question stay after Back or a tab change | Explore and quiz tests |
| Cards that float die under an open story | Badge cards and toasts stay in their portal outside `main` | badge tests |
| Late screens flash empty or break | `lazyPart`, the `warm()` list, and a small error boundary for each part | `every tab opens with no blank page` |
| Tab names wrap or get cut | One line each at 360x740 with Extra large text, and in the 148px side bar | design rules tests |
| Chip rows get cut at the edge | `.shelf-scroll-wrap` with `useScrollFade` wherever a row still scrolls | Explore tests |
| Hover styles stick on touch screens | Hover only inside `(hover: hover) and (pointer: fine)` | |
| Animals lose their heads in a crop | Every story photo keeps `photoFocusStyle` | |
| Real tablets are not 1024x768 | Also check 1200x680 and 750x1130, and turn the screen | `e2e/tablet-turn.spec.ts` |
| Sound, reading voice, drawing, saved data | `onAppHidden`, `readAloud.ts`, drawing code and `src/storage/` stay untouched | their own tests |

## Android rules we follow
From Google's pages on system bars, edge to edge, app quality and large screens (read December 27, 2026).

- **Clock and battery icons match what is behind them:** white on dark, dark on light, in both looks (T-NEW1b). A screen whose top changes from dark to light changes the icons too.
- **Nothing scrolls bare under the clock:** a photo may sit under it. When words and cards scroll there, a soft fade in the page color covers that strip, one per screen. It is a bar that stays on screen, so it follows the blank bar lesson.
- **Older phones have no page under the clock:** there `--wb-safe-top` is 0, so every top also looks right with no extra space.
- **No tap or drag under the gesture line**, and nothing a kid drags starts at the very left or right edge, because Android reads that swipe as Back. The bottom bar fills the strip under its buttons with its own color.
- **Touch size:** Google asks for 48px, we keep 56px. The main button of a screen is at least 60px high and 200px wide, and a whole card is one button, because small hands miss more.
- **Contrast:** 4.5 to 1 for text, 3 to 1 for large text and for icons that mean something.
- **Tablets:** lines of 45 to 75 letters, no button or text stretched across the page, and the side bar on wide screens. An upright tablet keeps the bottom bar as today.
- **Any size, any time:** turning, folding or split screen never loses the place, the typed words or the drawing.
- **Big text in the phone's own settings** can add to our Extra large text. The owner tries the phone's largest text size before closed testing.

## Movement
Small moves that answer a tap or show something earned. Plain CSS, no new library, and each one is built inside the task named here.

| Move | How long | Task |
| --- | --- | --- |
| A button shrinks a little while pressed | 120ms | T-NEW3 |
| The yellow pill grows behind the picked tab | 200ms | T-NEW4 |
| The heart pops once when a story is saved | 200ms | T-NEW5 |
| The white sheet of a story slides up 24px as it opens | 200ms | T-NEW12 |
| The right quiz answer pops once. A wrong one never shakes | 200ms | T-NEW15 |
| The ring fills to its new place after something is earned | 600ms | T-NEW17, T-NEW18 |

- **Kept from today:** badge confetti, the mascot, the read stamp, the sound waves and the gliding My favorites list.
- **Only `transform` and `opacity` move**, plus the line of a ring. Never height, width, top, shadow or blur, which stutter on cheap phones.
- **Never move a bar, or any parent of a bar.** A `transform` on a parent breaks `position: fixed` and can bring back the blank bars. The story sheet moves on its own and drops its `transform` when done.
- **Never make a kid wait.** The next tap works from the first moment, Back closes at once, and nothing loops while a kid reads.
- **Reduced motion means none of it.** Under `prefers-reduced-motion` the end state shows straight away.
- **Three shared times** in `tokens.css`: `--move-fast` 120ms, `--move` 200ms, `--move-win` 600ms. T-NEW4 adds the ones it uses.
- **Left out on purpose:** pages that slide across, cards that fly in while scrolling, photos that drift, animated backgrounds, video or animation files.

## Sounds
One family of soft wooden notes and small bells. A tap is quiet and short, a win is warm and longer. The owner has listened and picked. The finished files are in `design/redesign/sounds/` and T-SFX1 puts them in the app. The clapping is made on a computer for now. The owner may swap it later by replacing `badge.mp3` and `level-up.mp3` with the same names.

| Moment | Sound |
| --- | --- |
| Tap | Soft wooden tap, three versions that take turns |
| Switch tab, Back | Two quick notes up, two quick notes down |
| Open a story | Page turn and two soft notes |
| Heart on, heart off | Small ring, quiet step down |
| Quiz | Right: three notes up. Try again: two kind low notes, never a buzzer |
| Star earned | A bright run of notes |
| New badge, new level | A short tune with light clapping, a bigger tune with more clapping |
| Solar System opens | A slow floating sound, about 4 seconds, then silence. A planet tap is one deep note with a sparkle |

- **Quiet while reading:** no music, nothing that loops, and no sound for scrolling, typing or drawing lines.
- **Clapping is only for a badge or a level,** so it stays special. When a tap earns more than one thing, only the biggest sound plays.
- **The voice comes first:** while a story is read aloud or a Sound Lab sound plays, only the win sounds may play, softly. The Solar System sound stops on Back, on a planet tap, or when the app is left (`onAppHidden`).
- **The sound button and Parents' Corner turn all of it off,** and a kid never needs a sound to know what happened.
- **Small:** all files together under 200 KB, each under 40 KB.

## Old rules that change
Only these lines of DESIGN_SYSTEM.md change, each in the task named here. Every other line in sections 5 to 11 still counts for the new look.

| Old rule | New rule | Task |
| --- | --- | --- |
| Parchment, brass and walnut colors | Pale blue page, white cards, dark blue text, yellow buttons | T-NEW1 |
| 3D lip on buttons, glossy medallions | Flat, round ends, shrinks a little when pressed | T-NEW3 |
| Bright gold only for the main button | Also behind the picked tab and on progress rings | T-NEW4, T-NEW7 |
| `Read story` text link on every card | The whole photo card opens the story | T-NEW5 |
| A row of story cards on the first phone screen | The first screen shows Today's Discovery with its button, and the start of the shelves | T-NEW6 |
| Shelf chips with My favorites after All | Shelf tiles, with My favorites as its own row | T-NEW8b, T-NEW8c |
| Search and Surprise me share one row | Search is its own page, Surprise me is a card | T-NEW9b, T-NEW10 |
| Read aloud button in the top story bar | In the bottom story bar | T-NEW13 |
| Header across the top, 64px, header buttons | No header. Its buttons live in My Trophies | T-NEW21 |

## Keeping the full check green
- **The full check stays on**, after every 5 good runs. It is never turned off, made rarer or made shorter for the redesign.
- **Tests change in the same run as the screen** (rule 7), so the full check only looks for surprises.
- **Shared helpers:** tests reach My Trophies, Parents' Corner, the sound button and a shelf through `e2e/helpers.ts`. When one moves, change the helper first.
- **When it fails**, the next run fixes it before any new task, as now. First ask what the test guards. If it looks for the old place, color or shadow, change the test. If it guards size, overlap, contrast, Back, sound or saving, fix the app. Never skip a test, and never raise a limit or a wait to get past it.

## Checks in place of stops
On December 29, 2026 the owner took the phone checks between the groups out, so the work never waits.
- **After every 5 good runs:** the full check, a new APK, then pictures of that APK on an Android phone and tablet, with the three Android buttons and with swipe navigation (`.github/workflows/app-pictures.yml`). They are on the `app-pictures` release page, with a list of anything cut off or covered.
- **Nothing waits for the pictures.** The owner looks when they like, and what is wrong comes back as a task. A button under the clock or the Android buttons, a page too wide or a part that was not found goes to the next run by itself (`.github/scripts/picture-problems.mjs`). Once a day DeepSeek also looks at the pictures of one phone and one tablet (`picture-look.py`), not more often because it shares the free limit of the runs, and what it sees is checked before anything changes.
- **Pictures cannot show** blank bars after a long scroll, sound, drawing with a finger or how fast it feels. Those rules stay strict in every task, and the owner tries them on a real phone and tablet once, before closed testing.

## Why the T-PREP tasks
A screen is split into parts right before it is redrawn, not all at once at the start. That way each split is used at once, and a T-NEW task edits one small file in place of an 850 line one.
Not planned, because they add risk and no help: new state or styling libraries, new names for color tokens or saved ids, one set of screen width breakpoints, and any change to `src/storage/`.

## The steps
The groups follow each other with no stop. The pictures of the real app come after every 5 good runs.

| Task | What changes | Mockup |
| --- | --- | --- |
| **Get ready** | **Code only, nothing looks different** | |
| T-PREP1 | Raised edges and presses become tokens, tests read colors from tokens and open places through shared helpers (ready script) | |
| T-PREP2 | One shared story card and one heart button | |
| **A. Paint** | **Same layout, new colors and shapes** | |
| T-NEW1 | Colors in both looks (ready script) | |
| T-NEW1b | Clock and battery icons that match the app, not the phone's dark mode | |
| T-NEW2 | Title font and rounder corners (ready script) | |
| T-NEW3 | Flat round buttons and icon circles (ready script) | |
| T-NEW4 | Bottom bar and tablet side bar | explore, explore-tablet |
| T-NEW5 | Story cards become photo cards | shelf-page |
| T-SFX1 | The new tap and win sounds | |
| T-PREP3 to T-PREP5 | Done early, each in two parts (a and b), as they change nothing a kid sees | |
| **B. Explore** | **The old header stays for now** | |
| T-PREP3 | Split `ExploreShelf.tsx`: the list rules (filters, search, matching lines, Show more) move to `useExploreList`, the grid to `StoryGrid`. The pop-up styles leave `shell.css` for `modal.css` | |
| T-NEW6 | Today's Discovery becomes the big top photo with the white sheet | explore |
| T-NEW7 | A shelf opens as its own page with its own Back (a), then `RingPhoto` (b), the two buttons (c) and the big and small cards (d). The page comes before the tiles, so a tap never changes a list far below | shelf-page |
| T-PREP6 | Tests open stories and search through shared helpers, before the long list leaves Explore (a and b) | |
| T-NEW8a | The long story list leaves the home part | explore |
| T-NEW8b | My favorites and All stories become rows | explore |
| T-NEW8c | Shelf chips become tiles | explore |
| T-NEW9a | Picked for you gets its heading and big cards | explore |
| T-NEW9b | The yellow Surprise me card and the order of the parts | explore |
| T-NEW10 | Search opens as its own page (a), then results as rows (b) | search |
| T-NEW11 | Explore on tablets | explore-tablet |
| **C. Stories** | | |
| T-PREP4 | Split `ArticleReader.tsx`: read aloud and finish rules move to hooks, then the top, the tools and the facts become their own parts | |
| T-NEW12 | Story top photo, title and white sheet (a), headings and a green `I read it!` (b) | story |
| T-NEW13 | The bottom story bar with Listen and Text (a), Card and Longer (b) | story |
| T-NEW14 | Done early: color boxes (a), Size it up, facts and photos (b), Keep exploring (c) | story |
| T-NEW15 | Done early: the quiz opens as its own page (a), then its new look (b) | story, quiz |
| T-NEW16 | Story on tablets | story-tablet |
| T-NEW17 | A new badge keeps its small card, in the new look (a). A new level gets the full page (b) | new-badge |
| **D. My Trophies and the header** | | |
| T-PREP5 | Split `MyTrophies.tsx` into the level part, the look picker and the badge grid. Stamps and Days Old styles leave `trophies.css` | |
| T-NEW18 | Top part with the level ring (a), Pick a look (b) | my-trophies |
| T-NEW19 | Stamps and shelf bars (a), badges and Days Old (b) | my-trophies |
| T-NEW20 | Sound, lock and reader picker also live in My Trophies | my-trophies |
| T-NEW21 | The reader's picture on Explore (a), the old header goes away on phones (b), then on tablets (c) | all |
| **E. The other tabs** | | |
| T-NEW22 | Sound Lab: the player with a `Read story` button (a), Now playing (b), round sounds (c), Guess the Sound (d) | sound-lab |
| T-NEW23 | Top 10 on phones (a), on tablets (b) | top-10 |
| T-NEW24 | Solar System (a), planet cards (b) | solar-system |
| T-NEW25 | Notebook on phones, drawing code stays: places (a), tools and their choices (b) | notebook |
| T-NEW26 | Notebook on tablets (a), fact card form and My saves (b) | notebook |
| **F. Grown-ups and the end** | | |
| T-NEW27 | Parents' Corner: top (a), rows (b and c) | parents-corner |
| T-NEW28 | First setup and Parent Gate (a), Time's Up and reader picker (b), photo viewer (c) | |
| T-NEW29 | Cleaning: old styles and the CSS limit (a), old rules (b) | |
| Last | The owner tries the app on a real phone and tablet, then closed testing. No task waits for it | |

## Going back
Before T-PREP1 changes anything it writes the current commit here. The app as it was is that commit.

- Last commit with the old look: a4b49b6
