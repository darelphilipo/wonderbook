# T-REVIEW2: Explore, Shelves and Search

## Findings

### 1. A fast second tap acts on the screen that just appeared
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Explore phone 390x844, Day theme: shelf tiles, Show more, search topic chips, Today's Discovery Read story, and the shelf Back button. `src/components/ExploreShelf.tsx:443-543`, `src/components/ShelfPage.tsx:142-145`, `src/components/SearchPage.tsx:109-114`, `src/App.tsx:355-360`
- **Steps:**
  1. Open Explore home with a new kid and scroll so the Animals shelf tile is in view.
  2. Tap the center of the Animals tile twice fast (20ms apart, real mouse clicks at the same point).
  3. The first tap opens the Animals shelf page. The second tap hits the Blue Whale card that is now under the finger and opens its story dialog.
  4. Repeat with Show more on All stories: the first tap adds cards 25 to 48, the second tap opens the Mars Rovers story.
  5. Repeat with the first search topic chip Volcanoes: the first tap fills the query and shows 11 cards, the second tap opens a story dialog.
  6. Repeat with Today's Discovery Read story: the first tap opens the story, the second tap hits the story photo zoom button and opens the photo lightbox on top (2 dialogs).
  7. Repeat with shelf Back: the first tap returns home at scrollY 748, the second tap hits the My Body tile now under the Back button at (48, 68) and opens My Body instead of leaving the kid on home.
- **Happens:** Double tapping a shelf tile ended with shelf page Animals plus dialog "Blue Whale" (`shelf:1, dialog:1`). Double tapping Show more ended with 48 cards plus dialog "Mars Rovers". Double tapping a topic chip ended with query "Volcanoes", 11 cards and a story dialog. Double tapping Discovery Read story ended with 2 dialogs (story and photo lightbox). Double tapping Back on All stories ended on the My Body shelf (`shelfTitle:["My Body"], home:0, scrollY:0`). A single tap on the same controls works correctly.
- **Should:** A second tap that arrives while the screen is changing should not activate a control on the new screen. A kid tapping twice fast on a tile, Show more, a topic chip, Read story or Back should end on the screen that one tap opens, never with an extra story or another shelf. AGENTS.md says to act like a 7 year old and tap twice fast, and a tap during a move must not open the wrong thing.
- **Proof:**
  ```ts
  const b = (await tile.boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { delay: 20 });
  // after first tap: elementFromPoint = shelf-card__badge, closestCard = blue-whale
  // after second tap: shelf = 1, dialog = 1, dialogTitle = "Blue Whale"
  ```
  ```ts
  await page.mouse.click(backX, backY);
  await page.mouse.click(backX, backY, { delay: 20 });
  // elementFromPoint after first tap = shelf-cat shelf-tile "My Body"
  // after second tap: shelfTitle = ["My Body"], home = 0
  ```
- **Likely cause:** The view swap and list changes render new buttons and cards immediately at the same screen point, and the new controls accept the next click in the double tap. There is no short input guard after a view or list change, and Back returns home to the old scroll position where a shelf tile sits under the Back button. Show more inserts cards above the button, moving a card under the finger.

### 2. Today's Discovery stays on yesterday's story after midnight while the app stays open, even after changing tabs
- **How bad:** Wrong or confusing
- **Sure:** Proven
- **Where:** Explore home, any size, Day theme. `src/App.tsx:524-542`
- **Steps:**
  1. Install `page.clock` at Jan 1 2026 23:59:30 local time and goto `/`.
  2. Confirm Today's Discovery shows "Tardigrade (Water Bear)".
  3. Fast forward the clock 60 seconds past local midnight. Do not hide, show or focus the window (the app was left open on screen).
  4. Wait 500ms. The heading still says "Tardigrade (Water Bear)" instead of Jan 2's "A Kid's Life in Mongolia".
  5. Tap the Sound Lab tab and then the Explore tab. The heading still says "Tardigrade (Water Bear)".
  6. Dispatch a window `focus` event. Only then does the heading change to "A Kid's Life in Mongolia".
- **Happens:** `{"first":"Tardigrade (Water Bear)","expected":"A Kid's Life in Mongolia","afterLeftOpen":"Tardigrade (Water Bear)"}`. After a tab switch it was still `"Tardigrade (Water Bear)"`. After `window.dispatchEvent(new Event('focus'))` it became `"A Kid's Life in Mongolia"`. The existing test in `e2e/discovery.spec.ts` passes because it dispatches `visibilitychange` hidden then visible.
- **Should:** Today's Discovery should update after local midnight when the app is left open, and at the start of an action such as switching tabs. AGENTS.md says anything tied to today re-reads the date when the app comes back or an action starts, never only on mount, and this review task asks that it changes after midnight with the app left open.
- **Proof:**
  ```ts
  await page.clock.install({ time: new Date(2026, 0, 1, 23, 59, 30).getTime() });
  await page.goto('/');
  await expect(page.locator('[data-discovery-title]')).toHaveText(first.title);
  await page.clock.fastForward(60_000);
  await page.waitForTimeout(500);
  // still "Tardigrade (Water Bear)", expected "A Kid's Life in Mongolia"
  await page.locator('.tabbar [data-tab="sounds"]').click();
  await page.locator('.tabbar [data-tab="explore"]').click();
  // still "Tardigrade (Water Bear)"
  ```
- **Likely cause:** `discovery` state is only refreshed in a `visibilitychange` and `focus` listener. There is no timer at local midnight, and no refresh when the kid takes an action such as switching tabs while the app stays visible.

## Checked and fine
- Kid states (phone): new kid, kid with 10 seeded reads, and kid with all 198 reads opened cleanly. For 10 reads Explore showed Discovery, Pick a shelf, Picked for you with 3 cards and true "Because you read ..." lines, Cannot pick, and rows "My favorites 0", "All stories 6 of 198". For all 198 reads it showed "All stories 198 of 198", Picked for you still showed 3 real read stories (not empty), reasons named read stories, and every next action (open any story, Surprise me, shelves) is possible.
- All 8 shelves open (phone 390x844): Animals 21 cards, Space 17, History 16, Dinosaurs 15, My Body, Wild Earth, How It Works and Kids Around the World 24 cards each before Show more; each page had its title and Back returned home.
- Sort and order: All stories and shelf pages use the startup order (one shelf in turn, unread first), search results ranked title lead first, then other title matches, then rest; "WHALE" led with Blue Whale, "pengin" led with Emperor Penguin.
- Shelf Back place: on All stories after Show more (48 cards) scrollY was 4328 and tapped card top was 297; after opening a story and browser Back, scrollY was 4328 and the same card top was 297. From shelf to home, home scrollY stayed 748 and the shelf page was closed. (Single taps; fast double taps are Finding 1.)
- Shelf filters: on Animals with 3 saved stories, the My favorites toggle showed the 3 saved cards only; un-hearting one card removed it and left 2; un-hearting lions inside the story removed it from the filtered list and left 1.
- Hearts agree: tapping the Today's Discovery heart made it pressed, opening the story showed the heart pressed, un-hearting in the story made the hero heart unpressed and My favorites empty. Tapping a shelf card heart made it pressed, the story heart pressed, and My favorites contained that card. Tablet 1024x768 round My favorites button opened the empty favorites page with its message and Back returned home.
- Search (phone 390x844): one letter "a" returned a first page of 24 cards; three spaces showed the topic chips; "WHALE" and "pengin" found the right first result; "zzzzzz" showed 0 cards, the empty note, 3 try cards and the Cannot pick card; 40 letter query stayed 40 chars with no page width overflow (scrollWidth 390); Clear empty the box, kept focus and showed topics; clearing while scrollY 600 returned to 0 with topics visible at y 251; opening a result at scrollY 500 and browser Back restored scrollY 500 and query "a".
- Fast double tap on a story card itself opened one dialog; Back closed it and left the shelf page visible. Fast double tap on a heart toggled on then off back to storage `[]`. Tapping a card during the My favorites un-heart move opened one dialog and kept the shelf page.

## Not checked
- Double tap cases on tablet 1024x768, 1500x940, 950x1500 and on 360x740 with Extra large text, and in Space theme; Finding 1 was proven on phone 390x844 in Day only.
- Double tapping the top bar tab while a shelf, search or story is open, and double tapping Surprise me; not measured.
- Sorting: there is no sort control in ExploreShelf, ShelfPage or SearchPage; only startup order and search ranking were checked.

## Finished
