# WonderBook: Visual Design System (Encyclopedia 2000 × NatGeo Kids)

> **Goal:** Feel like a treasured, richly illustrated museum encyclopedia (classic Encarta / DK Eyewitness / NatGeo Kids), **never** a flat AI-generated SaaS template or a toddler cartoon app.

## 0. The New Look (Read First)
The app is moving to a new look, one small task at a time. The plan, the order and the mockups are in `design/redesign/PLAN.md` and `design/redesign/screens/`.
- **Which rules count:** a screen or part that has moved follows this section and its mockup. The look changes, the lessons stay: sections 5 to 11 still count for a moved part, except the lines listed under `Old rules that change` in the plan. Read `Lessons we keep` and `Android rules we follow` there before you touch a bar, a Back button or a full page. A part that has not moved keeps every old line. Each T-NEW task updates the lines below that spoke about the old look of its part.
- **Never half a part:** one part (all story cards, both bars, one whole screen) moves in one task on phone and tablet and in both looks. No screen ever shows two styles of the same thing.
- **Photos lead:** real photos go edge to edge at the top of a screen and fill story cards. Text on a photo sits on a dark fade and passes 4.5 to 1 against the real pixels. The fade starts just above the first line of text and the part of the photo above it stays clear, so the picture is always easy to see (the first Discovery photo was dark all over and still passed the contrast test). On wide screens the words sit left and the clear photo right. The white sheet never covers a button: leave 52px under the last one.
- **One flat color per shelf:** shelf color with white text on tiles and page tops. No gloss, 3D lips, brown wood, parchment or gold frames.
- **One main button color:** yellow with dark blue text, round ends, flat, shrinks a little when pressed. Other buttons are white or pale blue. Dark blue is only for a button on yellow or a bar over the page. `I read it!` in the story and at the end of the quiz is the one green button (`--jewel-explore-dark` with white words and icon, at least 60px high).
- **Rings mean progress:** a yellow ring around a round photo shows how much is done. Never use a ring as decoration. Every bit of progress shows: when part of the circle is off the screen or under a sheet, the yellow runs only along the part a kid can see (`seenArc` in `RingPhoto`), and all done is the full circle. The first shelf ring looked the same from 10% to 40% read, because that part was off the screen.
- **Movement is small and has a reason:** it answers a tap or shows something earned. Only the moves listed under `Movement` in the plan, plain CSS, 120 to 600ms, never on a bar or a parent of a bar, and none under reduced motion.
- **Sounds are soft and mean something:** follow `Sounds` in the plan. Clapping only for a badge or a level, one sound per moment, nothing loops, and the reading voice always comes first.
- **Two fonts:** `--font-head` (Lexend) for titles, buttons, labels and big numbers. `--font-body` (Atkinson Hyperlegible with the plain 0) for everything a kid reads as sentences.
- **What never changes:** section 5, the text sizes in section 6, section 10, 56px touch size, one exit, Back closes one level, nothing cut or overlapping at 360px with Extra large text, drawings keep their colors.
- **Names:** the two looks are called `Day` and `Space`. The saved id of Day stays `storybook`, so nobody loses their choice.

## 1. Core Visual Grammar
- **Zero Parent Copy in Kid Mode:** Never display parent-facing claims on kid screens: marketing ("100% offline", "No ads, no accounts", "Offline Field Guide", "Shelf being stocked") and privacy or storage reassurance ("Saved on this device", "Your page stays on this device", "Nothing is saved"). Those belong in Parent Setup, Parents' Corner and the Play Store listing only.
- **Discovery-of-the-Day Hero (Top of Explore):** Lead with a big edge-to-edge real photograph under the old header, with a dark bottom fade, *"Today's Discovery"* in yellow, the white title and curiosity hook, a gold *"Read story"* primary button (the one primary button in that part, see section 7), and a white 56px heart that shares saved stories with its card. On phones the rest of Explore sits on a `--surface-card` sheet with round top corners that slides 32px over the bottom of the photo. On tablets (900px and up) Explore splits into two sides: the Discovery photo is one tall sticky photo on the left, 320 to 392px wide and full height below the header, with no round sheet, and the shelf column scrolls beside it on the right.
- **Flat Jewel Medallions:** Primary category cards sit inside circular medallions with one flat jewel fill, no gloss highlight, ring border or drop shadow, never thin monochrome wireframes. Bottom and side navigation tabs use flat bold icons with a yellow round-ended pill behind the picked tab.
- **Flat Round Press States (.wb-btn):** Primary kid buttons and cards use a solid fill or 1px `--border-card` line, `border-radius: var(--radius-pill)`, no bottom lip or shadow, `>= 56x56 px` touch targets, and shrink a little (`scale(0.97)`) on `:active`. Disabled buttons still fade to 55% and stay flat; picked chips keep their own fill or 2px jewel border in both looks.

## 2. Color Tokens (src/styles/tokens.css)

### Default Theme: Day (Pale Blue Page + White Cards + Dark Blue Ink)
- `--bg-canvas`: `#EEF2FA` (pale blue page, solid with no radial vignette)
- `--bg-header`: `#10203F` (dark blue Day header with white text `#FFFFFF`, soft `#C9D2F2` and yellow accent `#FFC72E`)
- `--surface-card`: `#FFFFFF` with `#CDD6E6` border and `#B9C5DA` lip
- `--surface-raised`: `#F7F9FD` | `--surface-sunk`: `#E4EAF5` | `--border-card`: `#CDD6E6` | `--lip-card`: `#B9C5DA`
- `--ink-primary`: `#10203F` | `--ink-secondary`: `#43516F` | `--ink-faint`: `#5A6785`
- `--accent-gold`: `#FFC72E` (section eyebrows, quick-fact labels, main button fill with dark blue ink `#10203F`)

### Space Theme (Cosmic Navy, free for every kid)
- `--bg-canvas`: `#0C1233` | `--bg-header`: `#070B22` (navy header, white text and yellow line)
- `--surface-card`: `#1A2350` with a `#3C4A8C` border. Cards and bars are solid, never see-through.
- `--ink-primary`: `#FFFFFF` | `--ink-secondary`: `#C9D2F2` | `--ink-faint`: `#AAB5DC` | `--accent-gold`: `#FFC72E`

### Theme Rules (Every Theme)
- **Readers:** With one reader the header shows the brass book. With 2 to 4, that spot is this reader's picture and opens "Who is reading?". Every reader has a different picture, and the one reading now is marked with a check and words. Kids only switch. Add, Edit and Delete are in Parents' Corner.
- **Two Themes:** Day (default, saved id `storybook`) and Space. Both are free and picked by the kid in My Trophies, never locked or earned. No other theme is named or hinted at in the app.
- **Only Colors Change:** A theme never moves, resizes or hides anything. Yellow stays the main button color.
- **Drawings Never Change:** The drawing page, paints, papers and stamp rings keep the same colors in every theme. Brush dots and paints sit on light paper (`--paper-well`), picked or not.
- **Colored Text Uses the Lift:** Text in a shelf or tab color is mixed with `--ink-lift`, never a plain `-dark` or `-lip` token. Text and icons on a jewel color use `--ink-on-jewel`, never `--surface-card`.
- **Check Both Themes:** Every new or changed screen is checked in Day and Space on phone and tablet. Text is 4.5 to 1 against the real pixels behind it (3 to 1 for large text). The axe check alone is not enough.
- **Reading Page Stays Calm:** Any later theme with a light page keeps warm cream story cards and puts its color in the header and edges.

### Category & Tab Jewel Accents (Used Consistently Everywhere)
1. **Wild Animals & Ocean / Explore:** `#157347` -> `#22915F` (lip `#0D4F30`)
2. **Wild Sound Lab / Amber:** `#A94B08` -> `#CF6418` (lip `#773405`)
3. **Top 10 / Royal Gold:** `#8F5A00` -> `#B87A08` (lip `#633E00`)
4. **Space & Earth / Field Notebook:** `#3A41C6` -> `#5A61E0` (lip `#262B8C`)
5. **Dinosaurs & Prehistoric:** `#0A7470` -> `#12948E` (lip `#07524F`)
6. **World Wonders & Inventions:** `#B8372D` -> `#D6554A` (lip `#82241C`)
7. **My Body:** `#7440C4` -> `#935FE0` (lip `#50298C`)
8. **Wild Earth:** `#A94B08` -> `#CF6418` (lip `#773405`)
9. **How It Works:** `#3B566E` -> `#5A7A96` (lip `#273A4B`)
10. **Kids Around the World:** `#B52A79` -> `#D24A96` (lip `#7F1B54`)

## 3. Medallion & Framed Photo CSS Pattern

    .wb-medallion {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 0;
      background: var(--medallion-dark);
      box-shadow: none;
    }

    .wb-hero-frame {
      border-radius: 50%;
      border: 4px solid #FFFDF7;
      outline: 3px solid #D99B26;
      box-shadow: 0 10px 24px rgba(31, 26, 23, 0.22);
      object-fit: cover;
    }

## 4. Commercial-Safe Open-Source Asset Rules (Strict License Allowlist)
- **UI & Medallion Icons (T2b):** Bundle `@phosphor-icons/react` (`weight="duotone"`) and/or Microsoft Fluent Emoji Color/3D (MIT) local SVG/PNG assets, never thin monochrome wireframes or raw Unicode emojis in UI chrome.
- **Photography & Hero Plates (T14a, T14b):** Real Wikimedia Commons (`CC0` / `PD` / `CC BY` / `CC BY-SA`), Smithsonian Open Access (`CC0`), and NASA Public Domain imagery (`.webp`, `max 800px`, EXIF stripped, zero `NC`/`ND`, zero AI art).
- **Mascot & Brand Art:** The mascot is a red panda explorer with a yellow scarf and a navy compass badge (`RexMascot`, `public/media/mascot/`; the code keeps the old name Rex, kids never see a name). The owner made it with an AI image tool and approved it on December 29, 2026. It is the only AI-made art allowed: photos, stories and every other picture stay real. Every mascot or brand image is listed in the `attribution.json` next to it. Poses: `celebrating` (badges, quiz won), `thinking` (quiz), `magnifying` (nothing found), `peeking` (surprises, Word to know, no stamps yet), `sleepy` (reading time is up), `oops` (something did not open), `waving` (first setup), `listening` (Guess the Sound), `drawing` (empty My saves). A new pose keeps the same face, scarf, badge and thin white outline, so it stands out on every shelf color. It is a calm field-guide companion, not a toddler cartoon.
- **Photo Focus Point:** Any photo shown in a crop (cards, reader banner, discovery frame) sets a focus point (`photoFocus` / `object-position`) so the subject stays in view at every aspect ratio. Check the head and top at 3:2 and at 16:9 (phone cards).
- **Badges, Gear & Stamps (T6, T9):** PhyloPic (`CC0`), Arcadia Organism Library (`CC0`), Kenney UI Pack (`CC0`), and Game-icons.net (`CC BY 3.0`, credited in Parents' Corner Attribution).
- **Offline World Map (Post-Beta):** Natural Earth / `world-atlas` (`ISC` / Public Domain).
- **License Rule:** Never copy source code from GPL v3 projects (e.g., `encyclopedia-2000`); match only the visual grammar using clean original code + CC0/MIT/CC BY assets.

## 5. Kid UI Copy & Dialog Rules
- **Simplest School-Kid English:** Keep all Kid Mode UI copy short, plain, and direct (e.g., "All" instead of "Everything", "Pick a topic" instead of poetic taglines). Parents' Corner may use normal adult English.
- **Kid Words for Kid Devices:** Write for a touch screen ("tap", "draw with your finger"). Never mention a mouse, keyboard or "click".
- **Say It Once:** No eyebrow or intro that repeats the title, and no count shown twice on one screen. If the screen already shows it, cut the words.
- **Kid Words, Not Grown-Up Words:** `home` not `habitat`, `longer story` not `Scholar`, `My saves` not `entries`, `get` not `unlock` (no lock words in Kid Mode). If a 6-year-old would ask what a word means, swap it.
- **One Case Style:** Names of places and features are Title Case (`Today's Discovery`, `My Trophies`, `Field Notebook`). Buttons, labels and headings are sentence case (`Surprise me`, `Quick quiz`, `My favorites`).
- **Back Says Back:** A button that leaves a screen says `Back`, not `Back to stories` or `Back to Explore`, so it is never wrong when a screen opens from a new place.
- **Zero Em Dashes:** Never use `—` anywhere in UI copy.
- **Dialogs Always Open at Top:** Focus the dialog panel (`tabIndex={-1}`, `preventScroll: true`) and reset `scrollTop = 0` on mount; never `.focus()` a bottom button. Full screens do too: when one screen replaces another (Setup to Explore, reset to Setup), the page starts at the top. A title beside a pinned X keeps the X width plus 12px free, at every text size.
- **Hero Photo on Every Story:** Every Explore card shows a real thumbnail photo and every Article Reader opens with a hero photo at the top. Under 900px the photo runs edge to edge about 330px high at 390px, with no border, round corners or caption line, above a shelf-dark block with white title and hook and a white story sheet with round top corners that rises 32px over it. From 900px the story is two panes beside the rail: a fixed left pane as wide as Today's Discovery (`clamp(320px, 36%, 392px)`) with the cropped photo on top and round white Back and heart buttons on it, then the title and hook in white on the shelf color (the photo gets shorter with large text, never the words). The right pane scrolls alone with story lines of 45 to 75 letters, and the story bar sits at its bottom. A row height of `minmax(0, 1fr)` keeps both panes inside the screen.

## 6. Type Scale & Reading Comfort
- **Two Fonts:** Titles, buttons, labels and tab labels use `--font-head` (`Lexend` 700); story text and everything a kid reads as a sentence stays in `--font-body` (`Atkinson Hyperlegible` with the plain 0). The drawing page keeps `--radius-sm` corners so stamps near a corner are not cut off.
- **Five Type Tokens Only:** All app text, Parents' Corner and setup included, uses only the type scale tokens in `src/styles/tokens.css` (`14, 16, 19, 24, 32px`). No one-off `font-size` values in components or feature CSS.
- **14px Floor:** Nothing a kid reads is smaller than `14px`: eyebrows, badges, counts, labels, hints and captions included.
- **Story Text Size:** Story body text is at least `16px` (`18px` at the Explorer level, ages 6 to 8), and the reader text-size setting only ever makes it larger.
- **Line Length:** Story prose, Quick Facts and Word to Know never run wider than about 65 characters (`max-width: 640px`) on any viewport, tablet included.
- **The Story Is the Star:** Body text is the easiest thing to read on the page. Side boxes (Quick Facts, hints) are never bolder or larger than the body. Learning content (Word to Know definitions, quiz "Why" lines) is never smaller than the body.

## 7. Buttons, Exits & Grouping
- **Three Button Roles, One Look Each:**
  - *Primary:* gold `.wb-btn--gold`, flat pill, dark blue text, shrinks a little when pressed. At most one per card or screen area, for the main next step.
  - *Secondary:* white `.wb-btn--ghost`, flat pill with a 2px `--border-card` line, shrinks a little when pressed, for everything else a kid taps.
  - *Text link:* only inside cards, for a small action such as a "Read story" link where the whole card is not the button.
  The same action always uses the same role and wording everywhere (for example Today's Discovery uses the gold Read story primary button, while a photo story card has no Read story link because the whole card opens the story).
- **Photo Story Cards:** The real photo fills the card, the title and hook sit in white on a dark fade that is only as tall as the words (never a fixed share of the card, so the photo stays clear), the heart is a 56px white circle top right, and a finished story shows a yellow `Read` mark with a check top left. The whole card opens the story; the separate heart only saves it, and pops once when saved. Keep exploring at the end of a story uses the same photo cards with the title and reason line, no heart, a sentence-case `--text-md` heading, phone widths of one wide card over two side by side (one per row for Large and Extra large text) and three across from 900px.
- **Search Results:** Each result on the search page is one row at least 104px high: the thumb photo on the left (116x92, `photoFocusStyle`), the title, and the shelf name in that shelf's ink color (4.5:1 or more in both looks). Words found inside the story add the matching sentence as a third line and the row grows. The whole row is one button with no heart, a read story keeps its `Read` mark, and rows sit one across on phones and two across on tablets. Nothing found keeps Rex, the words, three story picks, then the yellow `Cannot pick?` card in place of its own Surprise me button.
- **Same Job, Same Look:** A control that does the same job (heart, Back, close X, header button, story button, section label) has the same icon size, shape, text size and casing on every screen and both viewports. Reuse the existing class for that job instead of copying and tweaking it. Icon sizes use `--icon-sm`, `--icon-md` or `--icon-lg`, corners use `--radius-*` (including `--radius-pill`) or `50%`, and colors come from `src/styles/tokens.css` (drawing paint colors are the only exception). One icon also has one meaning: a star is a quiz star, a medal is the level, a trophy is Top 10.
- **One Way Out:** Full-screen views (reader, activities, Parents' Corner) show exactly one exit: `<- Back` on the left. Compact pop-ups (the locked parent gate, confirm dialogs) and the quiz page show exactly one exit: the 56px round X. Never two visible controls that do the same thing. Android Back always closes one level (`useOverlayHistory`).
- **Quick Quiz:** In the story the quiz is one yellow card (`--accent-gold` with `--ink-on-gold` words): `Quick quiz`, `N questions. Win a star.` (or the `Star earned!` line), and a dark blue `Start` (or `Play again`) button at least 56px high. It opens the quiz as its own full-screen page with one round close button. Back closes the quiz first, then the story, and the question, answers and order stay above the page when the quiz closes or the reading level changes. All answers show before the first tap, so Rex comes after them on phones. After a tap the kid's own pick and the right answer both stay in view, clear of the top bar and the white sheet. On tablets `I read it!` and `Play again` sit side by side.
- **Every Kid Control Is 56px:** Secondary and tiny-looking controls too (search clear, close, swatches, steppers). Visually smaller icons sit inside a 56px hit area.
- **Plus Goes Up:** In an up-and-down stepper, `+` is on top and `-` is below the value. In a side-by-side stepper, `-` is on the left and `+` is on the right.
- **Group by Purpose:** Filters sit with filters (categories, favorites). On Explore home a round `Search stories` button on Today's Discovery opens the search page on phones; on tablets the `Pick a shelf` heading row carries three round 56px buttons beside it (Surprise me, My favorites, Search), each named for screen readers. The yellow `Cannot pick?` card with Surprise me sits between Picked for you and My favorites on phones only. The `Pick a shelf` tiles hold only shelves (two across on phones and on the tablet right side; four across on upright tablets under 900px). Phones end Explore home with My favorites and All stories as two canvas-colored rows with arrows; tablets use one All stories row because the round buttons do both jobs, so stories start on the first screen. A shelf tile, the My favorites button or row, or the All stories row opens that list as its own page, never filtering in place, and search is only on its own page (never inside a shelf or My favorites); the results count line shows above the rows on a shelf page and the search page, not on the plain home list.
- **Story Bar and Read Aloud:** Every viewport uses the dark round story bar (`--bg-header`, 76px high) with a yellow `Listen` pill (`Pause` / `Keep reading` on the same button), white `Text` opening the Aa panel above it, plus `Card` and `Longer`/`Shorter` so each job has one button and the old in-story buttons are gone. Under 900px it is fixed above `--wb-safe-bottom`, 16px from the sides, in place of the tab bar; from 900px it sits at the bottom of the scrolling right story pane, just above `--wb-safe-bottom`. Back and the heart stay in the phone top bar or on the tablet photo. No offline voice or Read Myself Only leaves no `Listen` and no hole. The same `Listen` button plays and pauses; the sentence being read gets a soft highlight with full text contrast, and the page moves only when that sentence is out of view. The bar takes `data-repaint` from `useBarTint()`, `useBarRepaint` stays as it is, and the last story card and badge card clear above it.
- **Pictures Open Things:** When a card has a photo, a title and one button, tapping the photo or title does the same as the button.
- **Every Switch Goes Both Ways:** When a kid changes how something looks or reads (longer story, filter, paper), the way back is in the same place and easy to see.
- **Say Why:** A search result, pick or suggestion shows a short reason a kid can understand, and the reason never names the story that is already open.
- **Chrome Is Quieter Than Content:** The header, rail, sound and lock buttons never use the brightest color on the screen. Bright gold is reserved for the primary button, the picked tab pill and progress rings.
- **One Mascot Per Screen:** At most one mascot per screen, only at moments that matter (empty states, celebrations, one teaching moment per story).

## 8. Tablet Layout Rules (1024x768 and Wider)
- **Stories Are Pages, Not Pop-ups:** A story opens as a full page (phone) or fills the content area beside the rail (tablet). Pop-up dialogs are only for small choices, like the parent gate or a confirm. Parents' Corner, My Trophies and every other `fullscreen` page fill the whole tablet screen with Back at the top left and the content in one centered column. No dimmed sides, because one stray touch there closed the page.
- **Use the Width on Purpose:** Every tablet layout either splits into panes (Explore list + story, notebook tools + canvas) or caps its content width. Never just stretch the phone layout.
- **No Orphans or Holes:** Grids never leave an empty cell or a single wrapped item (for example 3 quiz answers go in 1 column or 3 across, never a 2x2 with a hole; swatch rows divide evenly). This holds on phones too, and for any number of items: when a grid can grow (badges, shelves), an item alone on the last row keeps its normal size and sits in the center of the row, never stretched into a wide plank. Photo story cards are the one exception: with an odd number the first card is wide and the rest sit two across (Keep exploring on phones, Picked for you on tablets). Never add an item just to even out a row.
- **Even Gaps Come From the Parent:** Stacked parts (story parts, photo strips, panels) get their space from the parent (`display: flex` or `grid` with one `gap`), never from `a + b` margins, which break when a new block goes in between. Two blocks never touch.
- **Header Spans the Top:** The dark blue header runs the full width, above the left navigation rail.
- **Check a Real Tablet:** Also look at 1200x680 sideways and 750x1130 upright, both with a 36px status bar (the owner's tablet), and turn the screen while the page is open. All drawing tools fit sideways without scrolling. Nothing is cut, stretched or lost after a turn.
- **Header Buttons Stay Inside:** Header buttons end above the yellow line, flat, with no lip and no soft shadow, so nothing hangs over the page.
- **The Photo Wins:** In the photo viewer the whole photo is always visible above its caption. On tablets the arrows sit at the two ends of the caption, so the strip stays short. The arrows are pinned from the bottom, so they never move when a caption or credit changes length.
- **Check Three Sizes:** Every UI change is looked at on a small phone (360x740), a phone (390x844) and a tablet (1024x768) before it ships. Many Android phones are 360px wide, and a larger display size in Android settings makes them narrower still, so nothing may overlap or be cut at 345px either. Do the 360x740 check again with text size set to Extra large in Parents' Corner: labels, titles and search hints still fit, with nothing cut or overlapping. Also check 383x716, the owner's real phone in Chrome: a layout that only just fits at 390px breaks there.

## 9. Automated Design Checks
- `e2e/design-rules.spec.ts` checks sections 5 to 8 on the main Kid Mode screens for both viewports: no kid text under 14px, no kid control under 56px, one exit per full-screen view, story text no wider than 680px, no em dashes, no parent copy. Keep it passing; if a rule must change, change this document and the spec together.
- `scripts/check-css-tokens.mjs` runs in `npm run build` and fails on a raw `font-size`, hex color or px corner radius in `src/styles/` outside `tokens.css`. A value that truly has no token keeps a `/* token-ok: reason */` comment on the same line.

## 10. Progress & Encouragement Rules
- **Praise the Effort, Be Specific:** Say what the kid did (`You read 10 stories!`, `You finished the Space shelf!`), never empty praise like `Genius!` or praise for being smart.
- **Progress Only Goes Up:** Stars, badges, stories read and days explored never go down. No streaks that break, no lost progress for wrong answers, no penalties for missed days.
- **Always Show the Next Step:** Every not-yet badge shows a small, reachable goal (`3 more stories to go`). Never show padlocks, prices or buy prompts on badges.
- **No Pressure:** No countdowns, no daily goals that can be failed, no comparing with other kids or siblings, no leaderboards.
- **Reminders Live Inside the App:** Encouragement appears when the kid opens the app or finishes something. No push notifications, no messages outside the app.
- **Celebrate Once, Then Get Out of the Way:** A badge celebration is one small card that plays once, closes with one tap and never blocks reading. A new level gets its own full page: `--jewel-notebook-dark` behind everything, the mascot on a yellow ring that fills once (`--move-win`, off with reduced motion), `New level`, the level title in white and the praise line, with one yellow `Got it` button at least 64px high always in view above `--wb-safe-bottom`. It has no round X; `Got it` and Back both close it back to the same place. Badge cards come first and the level page last, and only the highest level shows. Badge cards wait while the kid is drawing or a pop-up is open; only First Drawing and First Fact Card show on the Notebook, and the level page waits while the kid is in the Notebook, Parents' Corner or any pop-up. One mascot per celebration (section 7).
- **Floating Cards Leave Room:** A badge card that floats over the page gives the page that much more room at the end (`--badge-card-space`), so the last row can always be scrolled clear of it. The new-level full page does not need this space.
- **Moving Things You Tap:** Only the things that really move do so. In the Solar System the Sun, the rings and the view stay still, and a tapped planet gets a gold ring instead of being followed. Anything a kid must catch while it moves also has a still way to pick it by name on the same screen. When tap circles can overlap (planets, map pins), the tap opens the item whose center is nearest the finger, never whichever button is on top. A short sideways tablet (1200x680 with a 36px status bar) still shows the whole stage and its Play button.
- **Respect the Grown-Up's Limits:** Rewards never encourage going past the Daily Reading Timer. The Time's Up card shows today's wins, not a reason to keep going.

## 11. Fit & Alignment Rules (Every Size)
- **Nothing Overlaps:** Text never runs under a button, badge, photo or the mascot. If it does not fit, the layout changes; the text never gets covered.
- **Best Bit in the Open:** The most surprising line on a screen is never hidden behind a tap or placed under things the kid already knows. `Weird but true!` shows open above Quick facts.
- **One Row for Tools:** On the search page the search box takes the rest of the top row beside Back; Surprise me lives in the yellow `Cannot pick?` card on phones and in the round gold button beside Pick a shelf on tablets, and a new Explore shortcut joins an existing row or card, never a row of its own.
- **Plain Zero:** `--font-body` starts with `WonderBook Zero`, a tiny font that draws 0 with no line through it. Keep it first, and never set another font by name.
- **Buttons Stay Button Size:** On tablets a button inside a message box or empty screen is at most 320px wide and centered, never a bar across the whole page. A round icon button inside a field has no border of its own, so it never draws over the field's edge.
- **Stack Before You Squeeze:** Below 400px wide, a row with text and a button stacks (text on top, full-width button below). Never shrink text or crush a photo to keep things side by side.
- **Never Cut Off Kid Text:** No `...` on kid labels, titles or buttons. Let the text wrap, or hide text that is not needed on small screens. The WonderBook name shows in full at 360px and wider, by tightening the header gaps, and hides below that. It is never clipped with dots and never runs under a button. `Find a story` also shows in full at 360px by tightening the search padding. A row that scrolls sideways gets a soft parchment fade only on an edge that has more chips past it, and none at the end. A word never splits in the middle: give it more room, or leave the label out of a small preview.
- **One Left Edge:** Inside a view, every block of text (title, story, facts, quiz, links) starts at the same left edge. Only photos may be wider than the text column. Tiles, cards and rows in one column also share their left and right edges: the column has the side room, and a row inside it adds none of its own.
- **Touch First:** Hover styles only go inside `@media (hover: hover) and (pointer: fine)`. On touch screens the small `:active` press (`--press`) is the feedback.
- **Clear the System Bars:** Every scrolling area and pinned bar pads itself with `--wb-safe-*` on every layout, so no card, button or text ever sits under the Android status bar, taskbar or gesture bar. When a tap makes a next step appear (such as the quiz Next button), scroll it into view above the bottom bar.
- **The Picked One Is in View:** In a row that scrolls sideways, the picked tab is always fully on screen, also after coming back from another tab. Moving it into view never moves the page. Rows with chips never use scroll snap, since it pulls an item back under the edge. Check every chip, not only the first and last. A shelf tile opens its own page, so the home grid has no picked tile; that page shows the shelf name at the top. A row that swipes with cards snaps each card clear of the 28px edge fade, so no card or its words look cut.
- **Rows Fade Themselves:** Every row that scrolls sideways uses `.shelf-scroll-wrap` with `useScrollFade`. The row itself fades to clear over its last 28px (a mask), exactly at the edge where it is cut. Never lay a colored strip over a row: it shows as a pale bar on the tinted page and stops short when the row has margins. Check a new row half scrolled, in both themes, by looking at the picture.
- **Slim Chrome:** The header stays at most 64px tall plus the status bar, so the content gets the space.
- **One Home for Each Tool:** The Explore home holds only Discovery, search, shelves and stories. Small tools (like `Days Old`) live on their own page, never as a lone card on the home screen.
- **Tools Get the Room:** On a drawing or tool page, the tool fills the space left on screen. No 3-line page heading above a canvas.
- **Labels Fit on One Line:** Nav labels fit on one line in the 148px tablet rail and the phone bar. Use a short label (and keep the full name in `aria-label`). Icons in one row share the same size; the picked tab shows a filled icon on its yellow pill and the others show bold icons.
- **One Story Page:** Every way into a story (card, Today's Discovery, Picked for you, Surprise Me, search) opens the same story page with `I read it!`. Never a second, shorter reader.
- **Stories on the First Screen:** On a phone, the first screen of Explore leads with Today's Discovery: a big edge-to-edge photo under the header, a dark bottom fade, yellow eyebrow, white title and hook, gold Read story button and a white 56px heart. The rest of Explore sits on a `--surface-card` sheet with round top corners that slides 32px over the photo; the round `Search stories` button sits on the Discovery photo and opens the search page. At 390x844 Read story and the search button show above the bottom bar, and the start of the shelves shows below them. No text is cut: the photo part grows with Extra large text. On tablets from 900px the Discovery photo is one tall sticky photo on the left, 320 to 392px wide and full height below the header, with no round sheet; the right side scrolls beside it with the Pick a shelf heading and three round 56px actions (gold Surprise me, My favorites, Search), two tiles across, Picked for you two across at 220px high, then All stories. Under 900px, including an upright tablet at 750x1130, the phone layout stays, with tiles four across when there is room. At 1200x640 Read story still shows without scrolling, even with Extra large text. Search and tiles never push Discovery off the first screen on phones: the `Pick a shelf` tiles hold only shelves, and My favorites and All stories sit in two rows at the end of the home part, the results line shows only when a shelf or count has results, and story cards are at least 4:3 photo cards with the photo filling the card. For a returning kid, one Picked for you section comes after the sheet, never above Discovery: it has a 24px heading like `Pick a shelf` and 250x300 photo cards on phones that swipe sideways inside `.shelf-scroll-wrap`, grow with Extra large text, and a new kid sees no heading and no gap. Below it on phones sits the yellow `Cannot pick?` card with a dark blue `Surprise me` button and Rex peeking (also shown below the three story picks when a search finds nothing), then My favorites, then All stories, with equal gaps between all parts. Nothing else goes above Discovery: a greeting, count or tip belongs in My Trophies, never as a new card here. Tablets keep the full-width search page with two-across result rows, 4:3 photo story cards, three story cards across on shelf pages with the top at most 240px high, and the All stories row at the end of Explore home.
- **Main Tools on the First Phone Screen:** The buttons a kid needs most on a screen (Undo, New page, Save) show without scrolling at 390x844, above the bottom bar. If space is short, the picture or page gets smaller, not the buttons. The next main step shows where the kid just finished (`I read it!` at the end of the quiz), never hidden under the bar.
- **Rewards Live Together:** Everything earned by reading (level, stamps, badges) is shown in My Trophies. Another screen may use a reward, such as putting a stamp on a drawing, but never hides the collection.
- **Every Finished Story Gives Something:** Tapping `I read it!` always shows the kid what they got, right there in the story, even when no badge or level is due.
- **Show a Story Once:** The same story does not appear twice in the top part of a screen (for example Today's Discovery and Picked for you).
- **No Empty Zeros:** Hide badge counters that are `0`; the My favorites row always shows its saved count, even `0`, so the count never jumps in size.
